import { spawn } from 'child_process';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const userDataDir = 'C:\\Users\\nguye\\.gemini\\antigravity\\brain\\c527d226-cb66-41a6-a1aa-68fa05cb28e2\\scratch\\chrome-test-stage1';

const chromeProc = spawn(chromePath, [
  '--headless=new',
  '--remote-debugging-port=9444',
  `--user-data-dir=${userDataDir}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-gpu',
  'about:blank',
], { stdio: 'ignore' });

await new Promise((r) => setTimeout(r, 1500));

try {
  const targetsRes = await fetch('http://127.0.0.1:9444/json');
  const targets = await targetsRes.json();
  const pageTarget = targets.find((t) => t.type === 'page');

  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((resolve) => ws.onopen = resolve);

  let id = 1;
  function send(method, params = {}) {
    return new Promise((resolve) => {
      const msgId = id++;
      const handler = (event) => {
        const data = JSON.parse(event.data);
        if (data.id === msgId) {
          ws.removeEventListener('message', handler);
          resolve(data.result);
        }
      };
      ws.addEventListener('message', handler);
      ws.send(JSON.stringify({ id: msgId, method, params }));
    });
  }

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition = function(success) {
          success({
            coords: {
              latitude: 21.028511,
              longitude: 105.854444,
              accuracy: 10,
              altitude: null,
              altitudeAccuracy: null,
              heading: null,
              speed: null
            },
            timestamp: Date.now()
          });
        };
      }
    `,
  });

  // Navigate to supervisor page
  console.log('Navigating to supervisor page...');
  await send('Page.navigate', {
    url: 'http://localhost:3000/api/dev-login?userId=126bfe47-f343-4d8e-b680-9e3db0aeda9d&redirect=/campaigns/supervision/a2b0dd28-231d-41ef-ba71-30c1c03f2656',
  });
  await new Promise((r) => setTimeout(r, 4000));

  // Open modal
  const openModal = await send('Runtime.evaluate', {
    expression: `
      (() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Chụp ảnh') || b.innerText.includes('Chụp lại'));
        if (btn) {
          btn.click();
          return { clicked: true, text: btn.innerText };
        }
        return { clicked: false };
      })()
    `,
    returnByValue: true,
  });
  console.log('Open modal:', openModal.result.value);

  await new Promise((r) => setTimeout(r, 1000));

  // Upload photo
  const testUpload = await send('Runtime.evaluate', {
    expression: `
      (async () => {
        const input = document.querySelector('input[type="file"]');
        if (!input) return { err: 'no file input' };

        const canvas = document.createElement('canvas');
        canvas.width = 400; canvas.height = 300;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(0, 0, 400, 300);
        ctx.fillStyle = '#ffffff';
        ctx.fillText('Test Photo Round 1', 20, 50);

        const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.85));
        const file = new File([blob], 'test-round1.jpg', { type: 'image/jpeg' });

        const dt = new DataTransfer();
        dt.items.add(file);
        input.files = dt.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        return { success: true };
      })()
    `,
    awaitPromise: true,
    returnByValue: true,
  });
  console.log('Photo upload:', testUpload.result.value);

  await new Promise((r) => setTimeout(r, 2000));

  // Fill notes and click submit
  const submitAction = await send('Runtime.evaluate', {
    expression: `
      (() => {
        const textarea = document.querySelector('textarea');
        if (textarea) {
          textarea.value = 'Chụp ảnh đợt 1 - Hiện trường quầy booth';
          textarea.dispatchEvent(new Event('input', { bubbles: true }));
        }

        const buttons = Array.from(document.querySelectorAll('button[type="submit"]'));
        const submitBtn = buttons.find(b => b.innerText.includes('Xác nhận'));
        if (submitBtn && !submitBtn.disabled) {
          submitBtn.click();
          return { clicked: true };
        }
        return { clicked: false, disabled: submitBtn?.disabled };
      })()
    `,
    returnByValue: true,
  });
  console.log('Submit button click:', submitAction.result.value);

  // Wait for server action to finish
  await new Promise((r) => setTimeout(r, 5000));

  // Check state after submission
  const afterSubmit = await send('Runtime.evaluate', {
    expression: `
      (() => {
        const errorDiv = document.querySelector('.bg-red-50');
        const modalOpen = Boolean(document.querySelector('form'));
        const bodyText = document.body.innerText;
        return {
          modalStillOpen: modalOpen,
          errorMessage: errorDiv ? errorDiv.innerText : null,
          hasSubmittedBadge: bodyText.includes('Chờ duyệt') || bodyText.includes('SUBMITTED'),
        };
      })()
    `,
    returnByValue: true,
  });
  console.log('State after submit:', afterSubmit.result.value);

  ws.close();
} catch (e) {
  console.error('Test error:', e);
} finally {
  chromeProc.kill();
}

