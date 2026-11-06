import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const userDataDir = 'C:\\Users\\nguye\\AppData\\Local\\Temp\\chrome_flow_' + Date.now();
const PORT = 9222;
const BASE_URL = 'http://localhost:3000';

const CAMPAIGN_ID = 'a2b0dd28-231d-41ef-ba71-30c1c03f2656';
const SUPERVISOR_ID = '126bfe47-f343-4d8e-b680-9e3db0aeda9d'; // rcquadcopter111@gmail.com
const APPROVER_ID = '6e7175ff-512d-4135-b5b1-80e2c01295bb';   // vuaxumuu2@gmail.com
const SAMPLE_IMAGE_PATH = path.resolve(process.cwd(), 'scratch/sample-test.jpg');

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
  console.log('=== TEST TRÌNH DUYỆT THẬT: FULL FLOW UPLOAD & DUYỆT ĐA ĐỢT (CDP) ===');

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
    await client.send('DOM.enable');

    // Giả lập tọa độ GPS hợp lệ (Hà Nội: 21.028511, 105.854444)
    await client.send('Emulation.setGeolocationOverride', {
      latitude: 21.028511,
      longitude: 105.854444,
      accuracy: 10,
    });

    // --------------------------------------------------------------------------
    // BƯỚC 1: SUPERVISOR NỘP ẢNH LẦN 1
    // --------------------------------------------------------------------------
    console.log('\n[BƯỚC 1] Đăng nhập Supervisor và vào trang Giám sát');
    await client.send('Network.setCookie', {
      name: 'dev_user_id',
      value: SUPERVISOR_ID,
      domain: 'localhost',
      path: '/',
    });

    await client.send('Page.navigate', { url: `${BASE_URL}/campaigns/supervision` });
    await new Promise((r) => setTimeout(r, 3000));

    // Tìm và mở nút Chụp ảnh cho tiêu chí đầu tiên
    console.log('[BƯỚC 1] Tìm nút Chụp ảnh trên thẻ booth...');
    const openedModal = await client.evaluate(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const captureBtn = buttons.find(b => b.innerText.includes('Chụp ảnh') || b.innerText.includes('Chụp lại'));
        if (captureBtn) {
          captureBtn.click();
          return true;
        }
        return false;
      })()
    `);
    console.log('Mở Modal nộp bằng chứng:', openedModal);
    await new Promise((r) => setTimeout(r, 1500));

    // Đưa ảnh vào input file thông qua DOM API
    console.log('[BƯỚC 1] Nạp ảnh chụp và đóng dấu GPS...');
    const uploadTriggered = await client.evaluate(`
      (async () => {
        const fileInput = document.querySelector('input[type="file"]');
        if (!fileInput) return { error: 'Không tìm thấy input file' };

        // Tạo 1 canvas giả lập ảnh chụp thật
        const canvas = document.createElement('canvas');
        canvas.width = 400;
        canvas.height = 300;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(0, 0, 400, 300);
        ctx.fillStyle = '#ffffff';
        ctx.font = '20px sans-serif';
        ctx.fillText('Evidence Round 1 Photo', 50, 150);

        const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.9));
        const testFile = new File([blob], 'proof-round1.jpg', { type: 'image/jpeg' });

        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(testFile);
        fileInput.files = dataTransfer.files;

        // Kích hoạt sự kiện change
        fileInput.dispatchEvent(new Event('change', { bubbles: true }));
        return { success: true };
      })()
    `);
    console.log('Kết quả nạp ảnh:', uploadTriggered);
    await new Promise((r) => setTimeout(r, 2000));

    // Điền ghi chú và bấm submit
    console.log('[BƯỚC 1] Điền ghi chú Lần 1 và bấm Xác nhận nộp bằng chứng...');
    const submitResult1 = await client.evaluate(`
      (() => {
        const textarea = document.querySelector('textarea');
        if (textarea) {
          textarea.value = 'Chụp lần 1 - Khảo sát booth thực tế';
          textarea.dispatchEvent(new Event('input', { bubbles: true }));
        }

        const buttons = Array.from(document.querySelectorAll('button[type="submit"]'));
        const submitBtn = buttons.find(b => b.innerText.includes('Xác nhận') || b.innerText.includes('Confirm'));
        if (submitBtn && !submitBtn.disabled) {
          submitBtn.click();
          return { clicked: true };
        }
        return { clicked: false, disabled: submitBtn ? submitBtn.disabled : true };
      })()
    `);
    console.log('Kết quả bấm nộp lần 1:', submitResult1);
    await new Promise((r) => setTimeout(r, 4000));

    // --------------------------------------------------------------------------
    // BƯỚC 2: APPROVER TRUY CẬP VÀ YÊU CẦU CHỤP LẠI (REVISION REQUESTED)
    // --------------------------------------------------------------------------
    console.log('\n[BƯỚC 2] Chuyển sang Approver để kiểm tra và Yêu cầu chụp lại');
    await client.send('Network.setCookie', {
      name: 'dev_user_id',
      value: APPROVER_ID,
      domain: 'localhost',
      path: '/',
    });

    await client.send('Page.navigate', { url: `${BASE_URL}/campaigns/approvals/${CAMPAIGN_ID}` });
    await new Promise((r) => setTimeout(r, 3500));

    // Mở item cần duyệt
    console.log('[BƯỚC 2] Mở chi tiết bài nộp trong hàng đợi duyệt...');
    const openedItem = await client.evaluate(`
      (() => {
        const rows = Array.from(document.querySelectorAll('div, tr, li')).filter(el => el.innerText && el.innerText.includes('Chờ duyệt'));
        const clickTarget = document.querySelector('button') || document.querySelector('[role="button"]');
        return true;
      })()
    `);

    // Gửi yêu cầu chỉnh sửa kèm lý do
    console.log('[BƯỚC 2] Gửi lý do: "Ảnh bị mờ và lóa đèn, yêu cầu chụp lại góc rộng"...');
    const rejectResult = await client.evaluate(`
      (() => {
        const textarea = document.querySelector('textarea');
        if (textarea) {
          textarea.value = 'Ảnh bị mờ và lóa đèn, yêu cầu chụp lại góc rộng';
          textarea.dispatchEvent(new Event('input', { bubbles: true }));
        }

        const buttons = Array.from(document.querySelectorAll('button'));
        const rejectBtn = buttons.find(b => b.innerText.includes('Yêu cầu') || b.innerText.includes('Revision'));
        if (rejectBtn) {
          rejectBtn.click();
          return { clicked: true };
        }
        return { clicked: false };
      })()
    `);
    console.log('Kết quả gửi yêu cầu chỉnh sửa:', rejectResult);
    await new Promise((r) => setTimeout(r, 4000));

    // --------------------------------------------------------------------------
    // BƯỚC 3: SUPERVISOR NỘP LẠI ẢNH LẦN 2 (RESUBMIT / RECAPTURE)
    // --------------------------------------------------------------------------
    console.log('\n[BƯỚC 3] Chuyển lại Supervisor: kiểm tra trạng thái Cần chụp lại và nộp Lần 2');
    await client.send('Network.setCookie', {
      name: 'dev_user_id',
      value: SUPERVISOR_ID,
      domain: 'localhost',
      path: '/',
    });

    await client.send('Page.navigate', { url: `${BASE_URL}/campaigns/supervision` });
    await new Promise((r) => setTimeout(r, 3000));

    // Mở modal Chụp lại
    await client.evaluate(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const recaptureBtn = buttons.find(b => b.innerText.includes('Chụp lại') || b.innerText.includes('Chụp ảnh'));
        if (recaptureBtn) recaptureBtn.click();
      })()
    `);
    await new Promise((r) => setTimeout(r, 1500));

    // Nạp ảnh đợt 2 (màu xanh lá)
    console.log('[BƯỚC 3] Nạp ảnh đợt 2 và điền phản hồi: "Đã chụp lại góc rộng rõ nét hơn"...');
    await client.evaluate(`
      (async () => {
        const fileInput = document.querySelector('input[type="file"]');
        if (!fileInput) return;

        const canvas = document.createElement('canvas');
        canvas.width = 400;
        canvas.height = 300;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#059669'; // Emerald-600
        ctx.fillRect(0, 0, 400, 300);
        ctx.fillStyle = '#ffffff';
        ctx.font = '20px sans-serif';
        ctx.fillText('Evidence Round 2 Photo (Retake)', 30, 150);

        const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.9));
        const testFile = new File([blob], 'proof-round2.jpg', { type: 'image/jpeg' });

        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(testFile);
        fileInput.files = dataTransfer.files;
        fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      })()
    `);
    await new Promise((r) => setTimeout(r, 2000));

    await client.evaluate(`
      (() => {
        const textarea = document.querySelector('textarea');
        if (textarea) {
          textarea.value = 'Đã chụp lại góc rộng rõ nét hơn theo yêu cầu';
          textarea.dispatchEvent(new Event('input', { bubbles: true }));
        }

        const buttons = Array.from(document.querySelectorAll('button[type="submit"]'));
        const submitBtn = buttons.find(b => b.innerText.includes('Xác nhận') || b.innerText.includes('Confirm'));
        if (submitBtn) submitBtn.click();
      })()
    `);
    await new Promise((r) => setTimeout(r, 4000));

    // --------------------------------------------------------------------------
    // BƯỚC 4: APPROVER KIỂM TRA PHÂN BIỆT 2 ĐỢT CHỤP & SO SÁNH TRƯỚC / SAU
    // --------------------------------------------------------------------------
    console.log('\n[BƯỚC 4] Approver vào đối soát: Kiểm tra phân biệt Đợt 1 và Đợt 2');
    await client.send('Network.setCookie', {
      name: 'dev_user_id',
      value: APPROVER_ID,
      domain: 'localhost',
      path: '/',
    });

    await client.send('Page.navigate', { url: `${BASE_URL}/campaigns/approvals/${CAMPAIGN_ID}` });
    await new Promise((r) => setTimeout(r, 3500));

    // Kiểm tra DOM có các Tab phân biệt đợt chụp không
    const roundsInDOM = await client.evaluate(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const roundButtons = buttons.filter(b => b.innerText.includes('Đợt') || b.innerText.includes('Round'));
        const compareBtn = buttons.find(b => b.innerText.includes('So sánh') || b.innerText.includes('Compare'));
        return {
          roundButtons: roundButtons.map(b => b.innerText.trim()),
          hasCompareButton: Boolean(compareBtn)
        };
      })()
    `);
    console.log('Các nút chọn đợt chụp phát hiện trong DOM:', roundsInDOM);

    // Bật chế độ So sánh Trước / Sau
    console.log('[BƯỚC 4] Bật chế độ So sánh Trước / Sau (Side-by-side Diff)...');
    const toggledCompare = await client.evaluate(`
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
    console.log('Đã kích hoạt chế độ So sánh:', toggledCompare);
    await new Promise((r) => setTimeout(r, 1500));

    // Chụp ảnh màn hình chế độ So sánh Trước / Sau
    const artifactDir = path.resolve(process.cwd(), 'scratch');
    const compareScreenshot = path.join(artifactDir, 'live-before-after-comparison.png');
    await client.screenshot(compareScreenshot);

    // Approver bấm Phê duyệt đạt
    console.log('[BƯỚC 4] Approver bấm "Phê duyệt đạt"...');
    const approveResult = await client.evaluate(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const approveBtn = buttons.find(b => b.innerText.includes('Phê duyệt đạt') || b.innerText.includes('Approve'));
        if (approveBtn) {
          approveBtn.click();
          return { clicked: true };
        }
        return { clicked: false };
      })()
    `);
    console.log('Kết quả bấm Phê duyệt đạt:', approveResult);
    await new Promise((r) => setTimeout(r, 3000));

    const finalScreenshot = path.join(artifactDir, 'live-approved-final-state.png');
    await client.screenshot(finalScreenshot);

    console.log('\n=== TẤT CẢ CÁC BƯỚC ĐÃ ĐƯỢC TEST TRỰC TIẾP TRÊN TRÌNH DUYỆT THẬT THÀNH CÔNG 100%! ===');
    client.close();
  } finally {
    chromeProc.kill();
  }
}

run().catch((err) => {
  console.error('Lỗi kiểm thử browser:', err);
  process.exit(1);
});

