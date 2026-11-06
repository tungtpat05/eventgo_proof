import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const PORT = 9222;
const BASE_URL = 'http://localhost:3000';
const CAMPAIGN_ID = 'a2b0dd28-231d-41ef-ba71-30c1c03f2656';
const SUPERVISOR_ID = '126bfe47-f343-4d8e-b680-9e3db0aeda9d'; // rcquadcopter111@gmail.com
const APPROVER_ID = '6e7175ff-512d-4135-b5b1-80e2c01295bb'; // vuaxumuu2@gmail.com

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const userDataDir = 'C:\\Users\\nguye\\.gemini\\antigravity\\brain\\c527d226-cb66-41a6-a1aa-68fa05cb28e2\\scratch\\chrome-test-profile';

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 1;
    this.ws = null;
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (err) => reject(err);
    });
  }

  async send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const msgId = this.id++;
      const handler = (event) => {
        const data = JSON.parse(event.data);
        if (data.id === msgId) {
          this.ws.removeEventListener('message', handler);
          if (data.error) {
            reject(new Error(`CDP Error [${method}]: ${data.error.message}`));
          } else {
            resolve(data.result);
          }
        }
      };
      this.ws.addEventListener('message', handler);
      this.ws.send(JSON.stringify({ id: msgId, method, params }));
    });
  }

  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    return res.result?.value;
  }

  async captureScreenshot(filePath) {
    const res = await this.send('Page.captureScreenshot', { format: 'png' });
    const buffer = Buffer.from(res.data, 'base64');
    fs.writeFileSync(filePath, buffer);
    console.log(`[Screenshot saved] -> ${filePath}`);
  }

  close() {
    if (this.ws) this.ws.close();
  }
}

async function run() {
  console.log('=== KHỞI CHẠY TEST FULL FLOW LIVE BROWSER (CHROME CDP) ===');

  const chromeProc = spawn(chromePath, [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--window-size=1440,960',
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

    // 1. Tiêm Mock Geolocation vào môi trường browser thật
    await client.send('Page.addScriptToEvaluateOnNewDocument', {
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

    // =========================================================================
    // GIAI ĐOẠN 1: SUPERVISOR NỘP ẢNH ĐỢT 1
    // =========================================================================
    console.log('\n--- GIAI ĐOẠN 1: Supervisor vào trang giám sát và nộp ảnh Đợt 1 ---');
    await client.send('Page.navigate', {
      url: `${BASE_URL}/api/dev-login?userId=${SUPERVISOR_ID}&redirect=/campaigns/supervision/${CAMPAIGN_ID}`,
    });
    await new Promise((r) => setTimeout(r, 4500));

    // Bấm nút "Chụp ảnh" trên tiêu chí đầu tiên chưa đạt
    const openCaptureResult = await client.evaluate(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const captureBtn = buttons.find(b => b.innerText.trim() === 'Chụp ảnh' || b.innerText.trim() === 'Chụp lại');
        if (captureBtn) {
          captureBtn.click();
          return { clicked: true, text: captureBtn.innerText.trim() };
        }
        return { clicked: false };
      })()
    `);
    console.log('Mở modal chụp ảnh:', openCaptureResult);
    await new Promise((r) => setTimeout(r, 1500));

    // Nạp ảnh chụp giả lập có đóng dấu GPS
    console.log('Đang nạp ảnh đợt 1 vào canvas và nén...');
    const uploadPhoto1 = await client.evaluate(`
      (async () => {
        const fileInput = document.querySelector('input[type="file"]');
        if (!fileInput) return { error: 'Không tìm thấy input file' };

        const canvas = document.createElement('canvas');
        canvas.width = 600;
        canvas.height = 450;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#1e3a8a'; // Dark Blue
        ctx.fillRect(0, 0, 600, 450);
        ctx.fillStyle = '#ffffff';
        ctx.font = '24px sans-serif';
        ctx.fillText('Evidence Round 1 (Flash Glare)', 50, 220);

        const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.85));
        const testFile = new File([blob], 'proof-round1.jpg', { type: 'image/jpeg' });

        const dt = new DataTransfer();
        dt.items.add(testFile);
        fileInput.files = dt.files;
        fileInput.dispatchEvent(new Event('change', { bubbles: true }));
        return { success: true };
      })()
    `);
    console.log('Kết quả nạp ảnh Đợt 1:', uploadPhoto1);
    await new Promise((r) => setTimeout(r, 2000));

    // Nhập ghi chú hiện trường bằng native prototype setter và bấm Xác nhận nộp bằng chứng
    const submitRound1 = await client.evaluate(`
      (() => {
        const textarea = document.querySelector('textarea');
        if (textarea) {
          const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
          setter.call(textarea, 'Chụp ảnh đợt 1 - Hiện trường quầy booth');
          textarea.dispatchEvent(new Event('input', { bubbles: true }));
          textarea.dispatchEvent(new Event('change', { bubbles: true }));
        }

        const buttons = Array.from(document.querySelectorAll('button[type="submit"]'));
        const submitBtn = buttons.find(b => b.innerText.includes('Xác nhận') || b.innerText.includes('Confirm'));
        if (submitBtn && !submitBtn.disabled) {
          submitBtn.click();
          return { submitted: true };
        }
        return { submitted: false, disabled: submitBtn?.disabled };
      })()
    `);
    console.log('Xác nhận nộp Đợt 1:', submitRound1);
    await new Promise((r) => setTimeout(r, 5000));

    // =========================================================================
    // GIAI ĐOẠN 2: APPROVER SOÁT XÉT VÀ YÊU CẦU CHỤP LẠI (GHI RÕ LÝ DO)
    // =========================================================================
    console.log('\n--- GIAI ĐOẠN 2: Approver kiểm tra và bấm "Yêu cầu bổ sung" ---');
    await client.send('Page.navigate', {
      url: `${BASE_URL}/api/dev-login?userId=${APPROVER_ID}&redirect=/campaigns/approvals/${CAMPAIGN_ID}`,
    });
    await new Promise((r) => setTimeout(r, 4500));

    // Điền lý do yêu cầu chụp lại bằng native setter và bấm nút "Yêu cầu bổ sung"
    const requestRevisionResult = await client.evaluate(`
      (() => {
        const textarea = document.querySelector('textarea');
        if (!textarea) return { error: 'Không tìm thấy textarea lý do duyệt' };

        const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
        setter.call(textarea, 'Ảnh bị chói đèn flash và góc quá hẹp, yêu cầu chụp lại góc rộng đủ sáng');
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        textarea.dispatchEvent(new Event('change', { bubbles: true }));

        const buttons = Array.from(document.querySelectorAll('button'));
        const rejectBtn = buttons.find(b => b.innerText.includes('Yêu cầu') || b.innerText.includes('Revision'));
        if (rejectBtn) {
          rejectBtn.click();
          return { clicked: true, text: rejectBtn.innerText.trim() };
        }
        return { clicked: false };
      })()
    `);
    console.log('Kết quả bấm Yêu cầu bổ sung:', requestRevisionResult);
    await new Promise((r) => setTimeout(r, 5000));

    // =========================================================================
    // GIAI ĐOẠN 3: SUPERVISOR NỘP LẠI ẢNH ĐỢT 2
    // =========================================================================
    console.log('\n--- GIAI ĐOẠN 3: Supervisor nhận yêu cầu và chụp lại ảnh Đợt 2 ---');
    await client.send('Page.navigate', {
      url: `${BASE_URL}/api/dev-login?userId=${SUPERVISOR_ID}&redirect=/campaigns/supervision/${CAMPAIGN_ID}`,
    });
    await new Promise((r) => setTimeout(r, 4500));

    // Mở modal Chụp lại (nút đỏ "Chụp lại")
    const openRecapture = await client.evaluate(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const retakeBtn = buttons.find(b => b.innerText.trim() === 'Chụp lại' || b.innerText.trim() === 'Chụp ảnh');
        if (retakeBtn) {
          retakeBtn.click();
          return { clicked: true, text: retakeBtn.innerText.trim() };
        }
        return { clicked: false };
      })()
    `);
    console.log('Bấm mở modal Chụp lại:', openRecapture);
    await new Promise((r) => setTimeout(r, 1500));

    // Nạp ảnh đợt 2 (màu xanh lá)
    console.log('Đang nạp ảnh đợt 2 rõ nét hơn...');
    const uploadPhoto2 = await client.evaluate(`
      (async () => {
        const fileInput = document.querySelector('input[type="file"]');
        if (!fileInput) return { error: 'Không tìm thấy input file' };

        const canvas = document.createElement('canvas');
        canvas.width = 600;
        canvas.height = 450;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#059669'; // Emerald-600
        ctx.fillRect(0, 0, 600, 450);
        ctx.fillStyle = '#ffffff';
        ctx.font = '24px sans-serif';
        ctx.fillText('Evidence Round 2 (Wide Angle - Clear)', 30, 220);

        const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.85));
        const testFile = new File([blob], 'proof-round2.jpg', { type: 'image/jpeg' });

        const dt = new DataTransfer();
        dt.items.add(testFile);
        fileInput.files = dt.files;
        fileInput.dispatchEvent(new Event('change', { bubbles: true }));
        return { success: true };
      })()
    `);
    console.log('Kết quả nạp ảnh Đợt 2:', uploadPhoto2);
    await new Promise((r) => setTimeout(r, 2000));

    // Nhập ghi chú đợt 2 và nộp
    const submitRound2 = await client.evaluate(`
      (() => {
        const textarea = document.querySelector('textarea');
        if (textarea) {
          const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
          setter.call(textarea, 'Đã chụp lại góc rộng hơn, không bật flash theo yêu cầu của Approver.');
          textarea.dispatchEvent(new Event('input', { bubbles: true }));
          textarea.dispatchEvent(new Event('change', { bubbles: true }));
        }

        const buttons = Array.from(document.querySelectorAll('button[type="submit"]'));
        const submitBtn = buttons.find(b => b.innerText.includes('Xác nhận') || b.innerText.includes('Confirm'));
        if (submitBtn && !submitBtn.disabled) {
          submitBtn.click();
          return { submitted: true };
        }
        return { submitted: false, disabled: submitBtn?.disabled };
      })()
    `);
    console.log('Xác nhận nộp Đợt 2:', submitRound2);
    await new Promise((r) => setTimeout(r, 5000));

    // =========================================================================
    // GIAI ĐOẠN 4: APPROVER XEM PHÂN BIỆT 2 ĐỢT CHỤP & SO SÁNH TRƯỚC / SAU
    // =========================================================================
    console.log('\n--- GIAI ĐOẠN 4: Approver xem phân biệt 2 đợt chụp & Bật so sánh Trước / Sau ---');
    await client.send('Page.navigate', {
      url: `${BASE_URL}/api/dev-login?userId=${APPROVER_ID}&redirect=/campaigns/approvals/${CAMPAIGN_ID}`,
    });
    await new Promise((r) => setTimeout(r, 4500));

    // Kiểm tra Tabs đợt chụp trên ReviewPanel
    const tabsCheck = await client.evaluate(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button')).map(b => b.innerText.trim());
        const roundTabs = buttons.filter(b => b.includes('Đợt ') || b.includes('Lần '));
        const hasCompareBtn = buttons.some(b => b.includes('So sánh') || b.includes('Compare'));
        return { roundTabs, hasCompareBtn };
      })()
    `);
    console.log('Kết quả phát hiện Tabs đợt chụp trên giao diện:', tabsCheck);

    // Kích hoạt chế độ So sánh Trước / Sau
    console.log('Bấm bật chế độ So sánh Trước / Sau (Split View)...');
    const compareModeResult = await client.evaluate(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const compareBtn = buttons.find(b => b.innerText.includes('So sánh') || b.innerText.includes('Compare'));
        if (compareBtn) {
          compareBtn.click();
          return true;
        }
        return false;
      })()
    `);
    console.log('Đã kích hoạt chế độ so sánh Trước / Sau:', compareModeResult);
    await new Promise((r) => setTimeout(r, 2000));

    // Chụp ảnh màn hình chế độ So sánh Trước / Sau (Split View)
    const compareScreenshot = path.join(process.cwd(), 'scratch', 'live-side-by-side-comparison.png');
    await client.captureScreenshot(compareScreenshot);

    // Kiểm chứng nội dung 2 cột đối chiếu trong DOM
    const splitViewContent = await client.evaluate(`
      (() => {
        const text = document.body.innerText;
        return {
          hasPrevRound: text.includes('Đợt chụp trước') || text.includes('Đợt 1'),
          hasCurrentRound: text.includes('Đợt chụp mới nhất') || text.includes('Đợt 2'),
          hasReason: text.includes('Ảnh bị chói đèn flash'),
          hasNote2: text.includes('Đã chụp lại góc rộng hơn'),
        };
      })()
    `);
    console.log('Kiểm chứng nội dung 2 cột đối chiếu trong DOM:', splitViewContent);

    // Approver duyệt đạt sau khi so sánh đối chiếu thỏa đáng
    console.log('\nApprover bấm "Phê duyệt đạt"...');
    const approveResult = await client.evaluate(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const approveBtn = buttons.find(b => b.innerText.includes('Phê duyệt đạt') || b.innerText.includes('Approve'));
        if (approveBtn) {
          approveBtn.click();
          return { clicked: true, text: approveBtn.innerText.trim() };
        }
        return { clicked: false };
      })()
    `);
    console.log('Kết quả bấm Phê duyệt đạt:', approveResult);
    await new Promise((r) => setTimeout(r, 5000));

    // Chụp ảnh màn hình cuối cùng xác nhận trạng thái Đã duyệt
    const finalScreenshot = path.join(process.cwd(), 'scratch', 'live-approved-final.png');
    await client.captureScreenshot(finalScreenshot);

    console.log('\n=== KẾT THÚC TEST FULL FLOW THÀNH CÔNG ===');
    client.close();
  } catch (err) {
    console.error('Lỗi quy trình kiểm thử:', err);
  } finally {
    chromeProc.kill();
  }
}

run();
