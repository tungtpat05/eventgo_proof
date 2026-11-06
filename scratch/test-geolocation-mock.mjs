import { spawn } from 'child_process';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const userDataDir = 'C:\\Users\\nguye\\.gemini\\antigravity\\brain\\c527d226-cb66-41a6-a1aa-68fa05cb28e2\\scratch\\chrome-test-geo';

const chromeProc = spawn(chromePath, [
  '--headless=new',
  '--remote-debugging-port=9333',
  `--user-data-dir=${userDataDir}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-gpu',
  'about:blank',
], { stdio: 'ignore' });

await new Promise((r) => setTimeout(r, 1500));

try {
  const targetsRes = await fetch('http://127.0.0.1:9333/json');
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
        navigator.geolocation.getCurrentPosition = function(success, error, options) {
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

  await send('Page.navigate', { url: 'http://localhost:3000/api/dev-login?userId=126bfe47-f343-4d8e-b680-9e3db0aeda9d&redirect=/campaigns/supervision/a2b0dd28-231d-41ef-ba71-30c1c03f2656' });
  await new Promise((r) => setTimeout(r, 3500));

  const check = await send('Runtime.evaluate', {
    expression: `
      new Promise((res) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => res({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
          (err) => res({ error: err.message })
        );
      })
    `,
    awaitPromise: true,
    returnByValue: true,
  });

  console.log('GPS Mock check:', check.result.value);

  // Thử bấm Chụp ảnh và kiểm tra dialog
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

  // Thử nạp ảnh vào input
  const testUpload = await send('Runtime.evaluate', {
    expression: `
      (async () => {
        const input = document.querySelector('input[type="file"]');
        if (!input) return { err: 'no file input' };

        const canvas = document.createElement('canvas');
        canvas.width = 400; canvas.height = 300;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = 'red';
        ctx.fillRect(0, 0, 400, 300);
        const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg'));
        const file = new File([blob], 'test.jpg', { type: 'image/jpeg' });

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
  console.log('Test upload:', testUpload.result.value);

  await new Promise((r) => setTimeout(r, 2000));

  // Kiểm tra nút submit và lỗi GPS (nếu có)
  const submitCheck = await send('Runtime.evaluate', {
    expression: `
      (() => {
        const submitBtn = document.querySelector('button[type="submit"]');
        const errorDiv = document.querySelector('.bg-red-50');
        const photoCards = document.querySelectorAll('.group.relative');
        return {
          submitBtnFound: Boolean(submitBtn),
          disabled: submitBtn ? submitBtn.disabled : null,
          submitBtnText: submitBtn ? submitBtn.innerText : null,
          errorText: errorDiv ? errorDiv.innerText : null,
          photosCount: photoCards.length,
        };
      })()
    `,
    returnByValue: true,
  });
  console.log('Submit button state:', submitCheck.result.value);

  ws.close();
} catch (e) {
  console.error('Error:', e);
} finally {
  chromeProc.kill();
}

