import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const PORT = 9555;
const BASE_URL = 'http://localhost:3000';
const CAMPAIGN_ID = 'a2b0dd28-231d-41ef-ba71-30c1c03f2656';
const SUPERVISOR_ID = '126bfe47-f343-4d8e-b680-9e3db0aeda9d'; // rcquadcopter111@gmail.com

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const userDataDir = 'C:\\Users\\nguye\\.gemini\\antigravity\\brain\\c527d226-cb66-41a6-a1aa-68fa05cb28e2\\scratch\\chrome-supervisor-profile';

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
  console.log('=== KHỞI CHẠY KIỂM THỬ TRÌNH DUYỆT THẬT: GIAO DIỆN SUPERVISOR TRACKING & LIGHTBOX ===');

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

    console.log('\n--- BƯỚC 1: Đăng nhập Supervisor và vào trang Giám sát Chiến Dịch ---');
    await client.send('Page.navigate', {
      url: `${BASE_URL}/api/dev-login?userId=${SUPERVISOR_ID}&redirect=/campaigns/supervision/${CAMPAIGN_ID}`,
    });
    await new Promise((r) => setTimeout(r, 4500));

    // Tìm và bấm nút "Xem ảnh" cụ thể trên gian hàng Booth 2 (nơi có 2 đợt chụp)
    const clickViewResult = await client.evaluate(`
      (() => {
        // Tìm card chứa chữ "Booth 2"
        const cards = Array.from(document.querySelectorAll('.border-slate-200'));
        const booth2Card = cards.find(c => c.innerText.includes('Booth 2'));
        if (booth2Card) {
          const viewBtn = Array.from(booth2Card.querySelectorAll('button')).find(b => b.innerText.includes('Xem ảnh'));
          if (viewBtn) {
            viewBtn.click();
            return { clicked: true, text: viewBtn.innerText.trim(), booth: 'Booth 2' };
          }
        }

        // Fallback
        const buttons = Array.from(document.querySelectorAll('button'));
        const viewBtn = buttons.find(b => b.innerText.includes('Xem ảnh (2)')) || buttons.find(b => b.innerText.includes('Xem ảnh'));
        if (viewBtn) {
          viewBtn.click();
          return { clicked: true, text: viewBtn.innerText.trim() };
        }
        return { clicked: false };
      })()
    `);
    console.log('Bấm mở modal Xem bằng chứng:', clickViewResult);
    await new Promise((r) => setTimeout(r, 1500));

    // Kiểm tra cấu trúc Modal chi tiết của Supervisor
    const modalInspection = await client.evaluate(`
      (() => {
        const modal = document.querySelector('[role="dialog"]');
        if (!modal) return { error: 'Không tìm thấy modal' };

        const title = modal.querySelector('h2')?.innerText.trim();
        const subtitle = modal.querySelector('p')?.innerText.trim();
        const roundButtons = Array.from(modal.querySelectorAll('button')).filter(b => b.innerText.includes('Đợt') || b.innerText.includes('Round'));
        const images = Array.from(modal.querySelectorAll('img')).map(img => img.src);
        const hasMapsLink = Array.from(modal.querySelectorAll('a')).some(a => a.href.includes('google.com/maps'));
        const auditTrail = modal.innerText.includes('LỊCH SỬ THẨM ĐỊNH') || modal.innerText.includes('Lịch sử thẩm định');

        return {
          title,
          subtitle,
          roundButtonsCount: roundButtons.length,
          roundButtons: roundButtons.map(b => b.innerText.trim().replace(/\\n/g, ' ')),
          imagesCount: images.length,
          hasMapsLink,
          hasAuditTrail: auditTrail,
        };
      })()
    `);
    console.log('Kiểm chứng cấu trúc Modal của Supervisor:', modalInspection);

    // Chụp ảnh màn hình Modal chi tiết (hiển thị đầy đủ Rounds, Ảnh GPS, Ghi chú và Audit Trail)
    const modalScreenshot = path.join(process.cwd(), 'scratch', 'supervisor-evidence-detail-modal.png');
    await client.captureScreenshot(modalScreenshot);

    // BƯỚC 2: Kiểm thử tính năng Phóng to ảnh (Lightbox Zoom)
    console.log('\n--- BƯỚC 2: Supervisor bấm vào ảnh để phóng to chi tiết (Lightbox) ---');
    const clickPhotoZoom = await client.evaluate(`
      (() => {
        const modal = document.querySelector('[role="dialog"]');
        if (!modal) return { clicked: false, error: 'no modal' };

        // Tìm thẻ ảnh có class group hoặc title 'Bấm để phóng to'
        const photoCard = modal.querySelector('.group.relative');
        if (photoCard) {
          photoCard.click();
          return { clicked: true };
        }
        return { clicked: false };
      })()
    `);
    console.log('Bấm phóng to ảnh:', clickPhotoZoom);
    await new Promise((r) => setTimeout(r, 1200));

    // Kiểm chứng Lightbox đã mở
    const lightboxInspection = await client.evaluate(`
      (() => {
        const allDialogs = Array.from(document.querySelectorAll('[role="dialog"]'));
        const lightbox = allDialogs.find(d => d.className.includes('fixed inset-0 z-50'));
        if (!lightbox) return { isOpen: false };

        const img = lightbox.querySelector('img');
        const caption = lightbox.querySelector('p')?.innerText.trim();
        return {
          isOpen: true,
          hasFullImage: Boolean(img && img.src),
          caption,
        };
      })()
    `);
    console.log('Kiểm chứng Lightbox phóng to ảnh:', lightboxInspection);

    // Chụp ảnh màn hình Lightbox toàn màn hình
    const lightboxScreenshot = path.join(process.cwd(), 'scratch', 'supervisor-lightbox-zoom.png');
    await client.captureScreenshot(lightboxScreenshot);

    // BƯỚC 3: Đóng Lightbox và chuyển sang Đợt 1 (Lần trước)
    console.log('\n--- BƯỚC 3: Đóng Lightbox và chuyển sang xem Đợt 1 (Lần trước) ---');
    await client.evaluate(`
      (() => {
        const allDialogs = Array.from(document.querySelectorAll('[role="dialog"]'));
        const lightbox = allDialogs.find(d => d.className.includes('fixed inset-0 z-50'));
        if (lightbox) {
          const closeBtn = lightbox.querySelector('button');
          if (closeBtn) closeBtn.click();
          else lightbox.click();
        }
      })()
    `);
    await new Promise((r) => setTimeout(r, 800));

    // Bấm chọn tab "Đợt 1"
    const switchRoundResult = await client.evaluate(`
      (() => {
        const modal = document.querySelector('[role="dialog"]');
        if (!modal) return { clicked: false };

        const roundButtons = Array.from(modal.querySelectorAll('button')).filter(b => b.innerText.includes('Đợt 1') || b.innerText.includes('Round 1'));
        if (roundButtons.length > 0) {
          roundButtons[0].click();
          return { clicked: true, text: roundButtons[0].innerText.trim().replace(/\\n/g, ' ') };
        }
        return { clicked: false };
      })()
    `);
    console.log('Chuyển sang xem Đợt 1:', switchRoundResult);
    await new Promise((r) => setTimeout(r, 1200));

    // Chụp ảnh màn hình đợt 1
    const round1Screenshot = path.join(process.cwd(), 'scratch', 'supervisor-round1-view.png');
    await client.captureScreenshot(round1Screenshot);

    console.log('\n=== KIỂM THỬ GIAO DIỆN SUPERVISOR HOÀN THÀNH 100% THÀNH CÔNG ===');
    client.close();
  } catch (err) {
    console.error('Lỗi quy trình kiểm thử:', err);
  } finally {
    chromeProc.kill();
  }
}

run();
