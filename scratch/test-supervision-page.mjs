import { spawn } from 'child_process';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const userDataDir = 'C:\\Users\\nguye\\AppData\\Local\\Temp\\chrome_diag_' + Date.now();
const PORT = 9222;
const BASE_URL = 'http://localhost:3000';
const CAMPAIGN_ID = 'a2b0dd28-231d-41ef-ba71-30c1c03f2656';
const SUPERVISOR_ID = '126bfe47-f343-4d8e-b680-9e3db0aeda9d'; // rcquadcopter111@gmail.com

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.id = 1;
    this.pending = new Map();
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (err) => reject(err);
      this.ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) reject(new Error(msg.error.message));
          else resolve(msg.result);
        }
      };
    });
  }

  async send(method, params = {}) {
    const id = this.id++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    return res.result?.value;
  }

  close() {
    if (this.ws) this.ws.close();
  }
}

async function run() {
  const chromeProc = spawn(chromePath, [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    'about:blank',
  ], { stdio: 'ignore' });

  await new Promise((r) => setTimeout(r, 2000));

  try {
    const targetsRes = await fetch(`http://127.0.0.1:${PORT}/json`);
    const targets = await targetsRes.json();
    const pageTarget = targets.find((t) => t.type === 'page');
    const client = new CdpClient(pageTarget.webSocketDebuggerUrl);
    await client.connect();

    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Network.enable');

    console.log('Navigating to dev-login with redirect...');
    const loginUrl = `${BASE_URL}/api/dev-login?userId=${SUPERVISOR_ID}&redirect=/campaigns/supervision/${CAMPAIGN_ID}`;
    await client.send('Page.navigate', { url: loginUrl });
    await new Promise((r) => setTimeout(r, 4500));

    const pageInfo = await client.evaluate(`
      (() => {
        const title = document.title;
        const buttons = Array.from(document.querySelectorAll('button')).map(b => b.innerText.trim());
        const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4')).map(h => h.innerText.trim());
        return { title, buttons, headings };
      })()
    `);
    console.log('Page Info after dev-login redirect:', pageInfo);
    client.close();
  } finally {
    chromeProc.kill();
  }
}

run();
