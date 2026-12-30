// MotoCare – Quét số ODO đồng hồ xe máy 100% offline bằng Tesseract.js cục bộ (0 đồng)
import { h, $, clear, bindIntInput, fmtKm } from './utils.js';
import { icon } from './icons.js';
import { toast } from './ui.js';

let tesseractScriptPromise = null;
const workerPool = {};

function loadTesseractScript() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (tesseractScriptPromise) return tesseractScriptPromise;
  tesseractScriptPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = './vendor/tesseract/tesseract.min.js';
    s.async = true;
    s.onload = () => (window.Tesseract ? resolve(window.Tesseract) : reject(new Error('Không khởi tạo được Tesseract')));
    s.onerror = () => reject(new Error('Không tải được bộ nhận diện OCR cục bộ'));
    document.head.appendChild(s);
  });
  return tesseractScriptPromise;
}

async function getWorker(lang = 'ssd') {
  if (workerPool[lang]) return workerPool[lang];
  const Tesseract = await loadTesseractScript();
  const base = new URL('./', window.location.href).href;
  const worker = await Tesseract.createWorker(lang, 1, {
    workerPath: `${base}vendor/tesseract/worker.min.js`,
    corePath: `${base}vendor/tesseract/core`,
    langPath: `${base}vendor/tesseract/lang`,
    gzip: true,
    logger: () => {},
  });
  await worker.setParameters({
    tessedit_char_whitelist: '0123456789',
    tessedit_pageseg_mode: '7', // Single text line
  });
  workerPool[lang] = worker;
  return worker;
}

/** Tiền xử lý ảnh vùng ODO: phóng to, chuyển xám, giãn tương phản, nhị phân Otsu */
function preprocessCrop(sourceCanvas, invert = false) {
  const scale = sourceCanvas.width < 420 ? 2 : 1;
  const w = Math.round(sourceCanvas.width * scale);
  const hgt = Math.round(sourceCanvas.height * scale);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = hgt;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(sourceCanvas, 0, 0, w, hgt);

  const img = ctx.getImageData(0, 0, w, hgt);
  const d = img.data;
  const gray = new Uint8Array(w * hgt);
  let min = 255;
  let max = 0;

  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
    gray[p] = g;
    if (g < min) min = g;
    if (g > max) max = g;
  }

  // Contrast stretch + Otsu threshold
  const hist = new Uint32Array(256);
  const span = Math.max(1, max - min);
  for (let p = 0; p < gray.length; p++) {
    const v = Math.min(255, Math.max(0, Math.round(((gray[p] - min) / span) * 255)));
    gray[p] = v;
    hist[v]++;
  }
  const total = gray.length;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) sumAll += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let maxVar = 0;
  let thresh = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const v = wB * wF * (mB - mF) * (mB - mF);
    if (v > maxVar) { maxVar = v; thresh = t; }
  }

  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    let bw = gray[p] > thresh ? 255 : 0;
    if (invert) bw = 255 - bw;
    d[i] = d[i + 1] = d[i + 2] = bw;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

/** Chạy OCR trên vùng ảnh đã cắt, trả về danh sách ứng viên số ODO sắp theo độ phù hợp */
export async function recognizeOdoCanvas(cropCanvas, currentOdo = 0, onStatus = () => {}) {
  const rawSet = new Map();
  const addCandidate = (text, conf, boost = 0) => {
    const cleaned = String(text || '').replace(/\s+/g, '');
    const matches = cleaned.match(/\d{2,6}/g) || [];
    for (const m of matches) {
      const val = parseInt(m, 10);
      if (!Number.isFinite(val) || val <= 0 || val > 500000) continue;
      // Ưu tiên số >= ODO hiện tại và nằm trong khoảng hợp lý (chênh < 50.000 km)
      let score = (conf || 50) + boost;
      if (currentOdo > 0) {
        if (val >= currentOdo && val - currentOdo <= 20000) score += 45;
        else if (val >= currentOdo && val - currentOdo <= 80000) score += 20;
        else if (val < currentOdo) score -= 25;
      }
      if (m.length >= 3 && m.length <= 6) score += 10;
      const prev = rawSet.get(val);
      if (!prev || score > prev.score) rawSet.set(val, { value: val, score, raw: m });
    }
  };

  onStatus('Đang đọc màn hình số (LCD 7 đoạn)...');
  const normCanvas = preprocessCrop(cropCanvas, false);
  const invCanvas = preprocessCrop(cropCanvas, true);

  try {
    const wSsd = await getWorker('ssd');
    const r1 = await wSsd.recognize(normCanvas);
    addCandidate(r1.data.text, r1.data.confidence, 12);
    const r2 = await wSsd.recognize(invCanvas);
    addCandidate(r2.data.text, r2.data.confidence, 12);
  } catch { /* fallback sang eng */ }

  onStatus('Đang đối chiếu với bộ số tiêu chuẩn...');
  try {
    const wEng = await getWorker('eng');
    const r3 = await wEng.recognize(normCanvas);
    addCandidate(r3.data.text, r3.data.confidence, 6);
    const r4 = await wEng.recognize(invCanvas);
    addCandidate(r4.data.text, r4.data.confidence, 6);
    const r5 = await wEng.recognize(cropCanvas);
    addCandidate(r5.data.text, r5.data.confidence, 4);
  } catch { /* ignore */ }

  return [...rawSet.values()].sort((a, b) => b.score - a.score).slice(0, 4);
}

/**
 * Mở giao diện Camera quét ODO toàn màn hình.
 * Trả về Promise<number | null> (số km đã xác nhận).
 */
export function openOdoScanner({ currentOdo = 0 } = {}) {
  return new Promise((resolve) => {
    const root = $('#overlay-root') || document.body;
    let stream = null;
    let done = false;

    const finish = (val) => {
      if (done) return;
      done = true;
      stopStream();
      camEl.remove();
      resolve(val);
    };

    const stopStream = () => {
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
    };

    const video = h('video', { autoplay: true, playsinline: true, muted: true });
    video.setAttribute('playsinline', '');
    const stage = h('div.cam-stage',
      video,
      h('div.cam-tip', 'Đưa dòng số ODO (km) nằm gọn vào giữa khung'),
      h('div.cam-guide'),
    );

    const fileInput = h('input', {
      type: 'file',
      accept: 'image/*',
      capture: 'environment',
      class: 'hidden',
      onchange: async () => {
        const f = fileInput.files?.[0];
        if (!f) return;
        await handleImageFile(f);
      },
    });

    const bottomBar = h('div.cam-bottom',
      h('button.cam-side', { type: 'button', onclick: () => fileInput.click() },
        icon('image'),
        h('span', 'Ảnh / Máy'),
      ),
      h('button.shutter', { type: 'button', 'aria-label': 'Chụp ODO', onclick: captureFromVideo }),
      h('button.cam-side', { type: 'button', onclick: () => finish(null) },
        h('span', 'Hủy'),
      ),
    );

    const resultPanel = h('div.ocr-result.hidden');

    const camEl = h('div.cam',
      h('div.cam-top',
        h('button.text-btn', { type: 'button', onclick: () => finish(null) }, 'Đóng'),
        h('span', { style: { fontSize: '15px', fontWeight: 600, alignSelf: 'center' } }, 'Quét đồng hồ ODO'),
        h('button.text-btn', { type: 'button', onclick: () => fileInput.click() }, 'Chọn ảnh'),
      ),
      stage,
      bottomBar,
      resultPanel,
      fileInput,
    );

    root.appendChild(camEl);

    // Khởi động camera sau
    async function startCamera() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        stage.innerHTML = '';
        stage.appendChild(h('div.empty', { style: { color: '#fff' } },
          icon('camera'),
          h('b', 'Chọn ảnh đồng hồ ODO'),
          h('p', 'Trình duyệt chưa hỗ trợ luồng camera trực tiếp. Bấm nút bên dưới để chụp bằng camera iPhone hoặc chọn ảnh có sẵn.'),
          h('button.btn', { type: 'button', style: { maxWidth: '240px', margin: '0 auto' }, onclick: () => fileInput.click() }, icon('camera'), 'Chụp / Chọn ảnh ODO'),
        ));
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        video.srcObject = stream;
        await video.play();
      } catch {
        stage.innerHTML = '';
        stage.appendChild(h('div.empty', { style: { color: '#fff' } },
          icon('camera'),
          h('b', 'Chưa mở được camera trực tiếp'),
          h('p', 'Bạn vẫn có thể bấm nút dưới đây để chụp ảnh bằng camera iPhone hoặc chọn ảnh đồng hồ xe từ Thư viện.'),
          h('button.btn', { type: 'button', style: { maxWidth: '240px', margin: '0 auto' }, onclick: () => fileInput.click() }, icon('camera'), 'Chụp / Chọn ảnh'),
        ));
      }
    }

    async function captureFromVideo() {
      if (!video.videoWidth || !video.videoHeight) {
        fileInput.click();
        return;
      }
      // Cắt đúng vùng khung hướng dẫn (left 8%..92%, top 40%..56%) tương ứng với object-fit: cover
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const rect = video.getBoundingClientRect();
      const videoRatio = vw / vh;
      const viewRatio = rect.width / Math.max(1, rect.height);

      let drawW = vw;
      let drawH = vh;
      let offX = 0;
      let offY = 0;
      if (videoRatio > viewRatio) {
        drawW = vh * viewRatio;
        offX = (vw - drawW) / 2;
      } else {
        drawH = vw / viewRatio;
        offY = (vh - drawH) / 2;
      }

      const sx = Math.round(offX + drawW * 0.08);
      const sy = Math.round(offY + drawH * 0.40);
      const sw = Math.round(drawW * 0.84);
      const sh = Math.round(drawH * 0.16);

      const crop = document.createElement('canvas');
      crop.width = Math.max(160, Math.min(900, sw));
      crop.height = Math.max(60, Math.round(crop.width * (sh / Math.max(1, sw))));
      crop.getContext('2d').drawImage(video, sx, sy, sw, sh, 0, 0, crop.width, crop.height);
      stopStream();
      await runOcrOnCrop(crop);
    }

    async function handleImageFile(file) {
      stopStream();
      try {
        const bmp = await createImageBitmap(file);
        // Nếu ảnh đã có tỷ lệ ngang hẹp (ảnh cắt sẵn ODO), giữ nguyên; ngược lại lấy dải giữa
        const crop = document.createElement('canvas');
        const ratio = bmp.width / Math.max(1, bmp.height);
        let sx = 0; let sy = 0; let sw = bmp.width; let sh = bmp.height;
        if (ratio < 2.2) {
          sx = Math.round(bmp.width * 0.08);
          sw = Math.round(bmp.width * 0.84);
          sy = Math.round(bmp.height * 0.34);
          sh = Math.round(bmp.height * 0.32);
        }
        crop.width = Math.min(900, Math.max(200, sw));
        crop.height = Math.max(60, Math.round(crop.width * (sh / Math.max(1, sw))));
        crop.getContext('2d').drawImage(bmp, sx, sy, sw, sh, 0, 0, crop.width, crop.height);
        bmp.close && bmp.close();
        await runOcrOnCrop(crop);
      } catch {
        toast('Không đọc được ảnh này', 'error');
        startCamera();
      }
    }

    async function runOcrOnCrop(cropCanvas) {
      bottomBar.classList.add('hidden');
      clear(stage);
      const preview = h('div', { style: { width: '100%', padding: '0 16px' } },
        h('div.ocr-crop', cropCanvas),
      );
      stage.appendChild(preview);

      resultPanel.classList.remove('hidden');
      clear(resultPanel);
      const statusText = h('span', 'Đang khởi động bộ đọc số offline...');
      const statusRow = h('div.ocr-status', h('div.spinner'), statusText);
      const candsRow = h('div.ocr-cands');

      const odoInput = h('input', {
        type: 'text',
        placeholder: currentOdo ? String(currentOdo) : 'Nhập số km',
        style: { textAlign: 'left', fontSize: '26px', fontWeight: 700, padding: '8px 0' },
      });
      const getVal = bindIntInput(odoInput);

      const confirmBtn = h('button.btn', {
        type: 'button',
        onclick: () => {
          const v = getVal();
          if (!Number.isFinite(v) || v <= 0) { toast('Hãy nhập số ODO hợp lệ', 'warn'); return; }
          finish(v);
        },
      }, icon('check'), 'Dùng số ODO này');

      const retryBtn = h('button.btn.gray', {
        type: 'button',
        onclick: () => {
          resultPanel.classList.add('hidden');
          bottomBar.classList.remove('hidden');
          clear(stage);
          stage.append(video, h('div.cam-tip', 'Đưa dòng số ODO (km) nằm gọn vào giữa khung'), h('div.cam-guide'));
          startCamera();
        },
      }, 'Chụp lại');

      resultPanel.append(
        statusRow,
        candsRow,
        h('div.form-group', { style: { marginBottom: '10px' } },
          h('div.field.stack',
            h('label', `Xác nhận số ODO (hiện tại: ${fmtKm(currentOdo)})`),
            odoInput,
          ),
        ),
        h('div.btn-row', retryBtn, confirmBtn),
      );

      try {
        const candidates = await recognizeOdoCanvas(cropCanvas, currentOdo, (msg) => { statusText.textContent = msg; });
        statusRow.remove();
        if (candidates.length) {
          odoInput.value = String(candidates[0].value);
          odoInput.dispatchEvent(new Event('input'));
          candidates.forEach((c, idx) => {
            candsRow.appendChild(h(`button.chip${idx === 0 ? '.on' : ''}`, {
              type: 'button',
              onclick: (e) => {
                candsRow.querySelectorAll('.chip').forEach((x) => x.classList.remove('on'));
                e.currentTarget.classList.add('on');
                odoInput.value = String(c.value);
                odoInput.dispatchEvent(new Event('input'));
              },
            }, `${fmtKm(c.value)}`));
          });
        } else {
          candsRow.appendChild(h('div.small.muted', 'Chưa nhận diện rõ số do ánh sáng/góc chụp. Bạn có thể gõ nhanh ở ô dưới hoặc chụp lại gần hơn.'));
        }
      } catch {
        statusRow.remove();
        candsRow.appendChild(h('div.small.muted', 'Không đọc tự động được ảnh này — bạn có thể nhập nhanh số ODO bên dưới.'));
      }
    }

    startCamera();
  });
}
