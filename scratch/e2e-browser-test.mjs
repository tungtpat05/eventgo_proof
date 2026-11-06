import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const userDataDir = 'C:\\Users\\nguye\\AppData\\Local\\Temp\\chrome_e2e_' + Date.now();
const PORT = 9222;
const BASE_URL = 'http://localhost:3000';

const CAMPAIGN_ID = 'a2b0dd28-231d-41ef-ba71-30c1c03f2656';
const SUPERVISOR_ID = '126bfe47-f343-4d8e-b680-9e3db0aeda9d'; // rcquadcopter111@gmail.com
const APPROVER_ID = '6e7175ff-512d-4135-b5b1-80e2c01295bb';   // vuaxumuu2@gmail.com
const MANAGER_ID = 'a3f3cad5-0eaf-452f-a006-264bb4732562';    // nguyentungtpat@gmail.com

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

  async screenshot(filePath) {
    const res = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(filePath, Buffer.from(res.data, 'base64'));
    console.log(`[Screenshot saved] -> ${filePath}`);
  }

  close() {
    if (this.ws) this.ws.close();
  }
}

async function run() {
  console.log('=== KHỞI CHẠY TEST TRÌNH DUYỆT THẬT (CHROME CDP) ===');

  // 1. Khởi động Chrome Headless
  const chromeProc = spawn(chromePath, [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--window-size=1440,900',
    'about:blank',
  ], { stdio: 'ignore' });

  // Đợi Chrome sẵn sàng
  await new Promise((r) => setTimeout(r, 2000));

  try {
    const versionRes = await fetch(`http://127.0.0.1:${PORT}/json/version`);
    const versionData = await versionRes.json();
    console.log('Chrome Debugger kết nối thành công:', versionData.Browser);

    const listRes = await fetch(`http://127.0.0.1:${PORT}/json`);
    const targets = await listRes.json();
    const pageTarget = targets.find((t) => t.type === 'page');
    if (!pageTarget) throw new Error('Không tìm thấy page target');

    const client = new CdpClient(pageTarget.webSocketDebuggerUrl);
    await client.connect();
    console.log('Đã kết nối WebSocket tới trang!');

    // Bật các domain CDP
    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Network.enable');

    // Thiết lập vị trí GPS giả lập (Hà Nội: 21.028511, 105.854444) để vượt qua chốt chặn GPS
    await client.send('Emulation.setGeolocationOverride', {
      latitude: 21.028511,
      longitude: 105.854444,
      accuracy: 10,
    });
    console.log('✓ Đã bật giả lập tọa độ GPS chuẩn (Hà Nội: 21.028511, 105.854444)');

    // --------------------------------------------------------------------------
    // BƯỚC 1: Đăng nhập bằng quyền SUPERVISOR
    // --------------------------------------------------------------------------
    console.log('\n--- BƯỚC 1: Supervisor truy cập giao diện giám sát hiện trường ---');
    await client.send('Network.setCookie', {
      name: 'dev_user_id',
      value: SUPERVISOR_ID,
      domain: 'localhost',
      path: '/',
    });

    await client.send('Page.navigate', { url: `${BASE_URL}/campaigns/supervision` });
    await new Promise((r) => setTimeout(r, 3000));

    const supTitle = await client.evaluate('document.title');
    console.log('Tiêu đề trang Giám sát:', supTitle);

    // Kiểm tra UI có bị lộ raw key nào không
    const rawKeysInDOM = await client.evaluate(`
      (() => {
        const bodyText = document.body.innerText;
        const matches = bodyText.match(/(roles\\.[A-Z]+|memberStatus\\.[A-Z]+)/g) || [];
        return matches;
      })()
    `);
    console.log('Kiểm tra rò rỉ technical keys trên trang Giám sát:', rawKeysInDOM);
    if (rawKeysInDOM.length > 0) {
      console.warn('CẢNH BÁO: Phát hiện rò rỉ raw keys:', rawKeysInDOM);
    } else {
      console.log('✓ Hoàn toàn KHÔNG phát hiện rò rỉ raw keys (roles.*, memberStatus.*)!');
    }

    // --------------------------------------------------------------------------
    // BƯỚC 2: Kiểm tra trang Phê duyệt (Approver view) trước khi test
    // --------------------------------------------------------------------------
    console.log('\n--- BƯỚC 2: Approver truy cập chi tiết phê duyệt chiến dịch ---');
    await client.send('Network.setCookie', {
      name: 'dev_user_id',
      value: APPROVER_ID,
      domain: 'localhost',
      path: '/',
    });

    await client.send('Page.navigate', { url: `${BASE_URL}/campaigns/approvals/${CAMPAIGN_ID}` });
    await new Promise((r) => setTimeout(r, 3000));

    const appTitle = await client.evaluate('document.title');
    console.log('Tiêu đề trang Phê duyệt:', appTitle);

    const approverRawKeys = await client.evaluate(`
      (() => {
        const bodyText = document.body.innerText;
        return bodyText.match(/(roles\\.[A-Z]+|memberStatus\\.[A-Z]+)/g) || [];
      })()
    `);
    console.log('Kiểm tra rò rỉ technical keys trên trang Phê duyệt:', approverRawKeys);

    // --------------------------------------------------------------------------
    // BƯỚC 3: Kiểm tra trang Chi tiết Chiến dịch (Manager Workspace)
    // --------------------------------------------------------------------------
    console.log('\n--- BƯỚC 3: Manager truy cập Campaign Workspace & Personnel Table ---');
    await client.send('Network.setCookie', {
      name: 'dev_user_id',
      value: MANAGER_ID,
      domain: 'localhost',
      path: '/',
    });

    await client.send('Page.navigate', { url: `${BASE_URL}/campaigns/${CAMPAIGN_ID}` });
    await new Promise((r) => setTimeout(r, 3000));

    const mgrTitle = await client.evaluate('document.title');
    console.log('Tiêu đề trang Quản lý chiến dịch:', mgrTitle);

    // Chuyển sang Tab "Đội ngũ nhân sự"
    const clickedTab = await client.evaluate(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const teamBtn = buttons.find(b => b.innerText.includes('Đội ngũ nhân sự') || b.innerText.includes('Personnel'));
        if (teamBtn) {
          teamBtn.click();
          return true;
        }
        return false;
      })()
    `);
    console.log('Chuyển sang Tab Đội ngũ nhân sự:', clickedTab);
    await new Promise((r) => setTimeout(r, 1500));

    const personnelRawKeys = await client.evaluate(`
      (() => {
        const bodyText = document.body.innerText;
        return bodyText.match(/(roles\\.[A-Z]+|memberStatus\\.[A-Z]+)/g) || [];
      })()
    `);
    console.log('Kiểm tra rò rỉ technical keys trên bảng nhân sự:', personnelRawKeys);

    // Lấy nội dung hiển thị của các vai trò trong bảng
    const roleLabelsInTable = await client.evaluate(`
      (() => {
        const selects = Array.from(document.querySelectorAll('select'));
        const options = selects.flatMap(s => Array.from(s.options).map(o => o.text));
        const spans = Array.from(document.querySelectorAll('td span')).map(s => s.innerText);
        return { options: options.slice(0, 6), spans: spans.slice(0, 10) };
      })()
    `);
    console.log('Các nhãn vai trò/trạng thái thực tế trong bảng nhân sự:', roleLabelsInTable);

    // Chụp ảnh màn hình kiểm chứng Manager Workspace
    const artifactDir = path.resolve(process.cwd(), 'scratch');
    if (!fs.existsSync(artifactDir)) fs.mkdirSync(artifactDir, { recursive: true });
    const screenPath = path.join(artifactDir, 'workspace-live-verification.png');
    await client.screenshot(screenPath);

    console.log('\n=== HOÀN TẤT KIỂM THỬ TRÌNH DUYỆT THẬT (PHASE 6) ===');
    client.close();
  } finally {
    chromeProc.kill();
  }
}

run().catch((err) => {
  console.error('Lỗi khi chạy browser test:', err);
  process.exit(1);
});

