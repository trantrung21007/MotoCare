// MotoCare – Thành phần giao diện iOS: Toast, Sheet kéo đóng, Dialog, Khóa PIN, Xem ảnh Zoom, Biểu đồ SVG
import { h, svg, $, clear, haptic, fmtMoneyShort, fmt1 } from './utils.js';
import { icon } from './icons.js';

// ---------- Toast ----------
let toastTimer = null;
export function toast(message, type = 'success', duration = 2600) {
  const wrap = $('#toast-wrap');
  if (!wrap) return;
  clearTimeout(toastTimer);
  clear(wrap);
  const ic = type === 'error' ? 'alert' : type === 'warn' ? 'alert' : 'checkCircle';
  const el = h(`div.toast.${type}`, icon(ic), h('span', message));
  wrap.appendChild(el);
  toastTimer = setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 320);
  }, duration);
}

// ---------- Sheet (iOS bottom sheet with drag-to-dismiss) ----------
export function openSheet({ title = '', left = null, right = null, body, full = false, onClose } = {}) {
  const root = $('#overlay-root') || document.body;
  const backdrop = h('div.sheet-backdrop');
  const sheet = h(`div.sheet${full ? '.full' : ''}`, { role: 'dialog', 'aria-modal': 'true' });

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    backdrop.classList.remove('open');
    sheet.classList.remove('open');
    setTimeout(() => {
      backdrop.remove();
      sheet.remove();
      onClose && onClose();
    }, 360);
  };

  backdrop.addEventListener('click', close);

  const leftEl = left === false ? h('div.sh-left') : h('div.sh-left', left || h('button.text-btn', { type: 'button', onclick: close }, 'Đóng'));
  const titleEl = h('div.sh-title', title);
  const rightEl = h('div.sh-right', right);
  const grabber = h('div.sheet-grabber');
  const head = h('div.sheet-head', leftEl, titleEl, rightEl);
  const bodyEl = h('div.sheet-body', typeof body === 'function' ? body({ close, sheet, titleEl }) : body);

  // Drag down on header to dismiss
  let startY = 0;
  let dy = 0;
  const onPointerDown = (e) => {
    if (e.target.closest('button, input, select')) return;
    startY = e.clientY;
    dy = 0;
    sheet.style.transition = 'none';
    const onMove = (ev) => {
      dy = Math.max(0, ev.clientY - startY);
      sheet.style.transform = `translateY(${dy}px)`;
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      sheet.style.transition = '';
      if (dy > 95) close();
      else sheet.style.transform = '';
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };
  head.addEventListener('pointerdown', onPointerDown);

  sheet.append(grabber, head, bodyEl);
  root.append(backdrop, sheet);
  requestAnimationFrame(() => {
    backdrop.classList.add('open');
    sheet.classList.add('open');
  });

  return { close, sheet, bodyEl };
}

// ---------- Dialog ----------
export function confirmDialog({ title, message = '', confirmText = 'Xác nhận', cancelText = 'Hủy', destructive = false } = {}) {
  return new Promise((resolve) => {
    const root = $('#overlay-root') || document.body;
    const close = (val) => { wrap.remove(); resolve(val); };
    const wrap = h('div.dialog-wrap', { onclick: (e) => { if (e.target === wrap) close(false); } },
      h('div.dialog', { role: 'alertdialog' },
        h('div.d-body', h('h4', title), message && h('p', message)),
        h('div.d-actions',
          cancelText && h('button', { type: 'button', onclick: () => close(false) }, cancelText),
          h(`button.bold${destructive ? '.destructive' : ''}`, { type: 'button', onclick: () => close(true) }, confirmText),
        ),
      ),
    );
    root.appendChild(wrap);
  });
}

export function promptDialog({ title, message = '', placeholder = '', type = 'text', defaultValue = '', confirmText = 'Tiếp tục', cancelText = 'Hủy' } = {}) {
  return new Promise((resolve) => {
    const root = $('#overlay-root') || document.body;
    const input = h('input', { type, placeholder, value: defaultValue, autocomplete: 'off' });
    const close = (val) => { wrap.remove(); resolve(val); };
    const submit = () => close(input.value);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    const wrap = h('div.dialog-wrap', { onclick: (e) => { if (e.target === wrap) close(null); } },
      h('div.dialog', { role: 'dialog' },
        h('div.d-body', h('h4', title), message && h('p', message), input),
        h('div.d-actions',
          h('button', { type: 'button', onclick: () => close(null) }, cancelText),
          h('button.bold', { type: 'button', onclick: submit }, confirmText),
        ),
      ),
    );
    root.appendChild(wrap);
    setTimeout(() => input.focus(), 80);
  });
}

// ---------- Màn hình khóa Mã PIN kiểu iOS ----------
const KEY_LETTERS = { 1: '', 2: 'ABC', 3: 'DEF', 4: 'GHI', 5: 'JKL', 6: 'MNO', 7: 'PQRS', 8: 'TUV', 9: 'WXYZ', 0: '' };

export function openPinScreen({
  title = 'Nhập mã PIN',
  subtitle = 'Bảo vệ dữ liệu cá nhân của bạn',
  length = 4,
  cancelText = null,
  onComplete,
  onCancel,
}) {
  const root = $('#overlay-root') || document.body;
  let code = '';
  let busy = false;

  const titleEl = h('div.lk-title', title);
  const subEl = h('div.lk-sub', subtitle);
  const dots = Array.from({ length }, () => h('i'));
  const dotsWrap = h('div.pin-dots', ...dots);

  const updateDots = () => dots.forEach((d, i) => d.classList.toggle('on', i < code.length));
  const shakeError = (msg) => {
    haptic(30);
    subEl.textContent = msg || 'Mã PIN không đúng, thử lại';
    subEl.classList.add('err');
    dotsWrap.classList.remove('shake');
    void dotsWrap.offsetWidth;
    dotsWrap.classList.add('shake');
    code = '';
    updateDots();
    busy = false;
  };
  const reset = (newTitle, newSub) => {
    code = '';
    busy = false;
    if (newTitle) titleEl.textContent = newTitle;
    if (newSub !== undefined) { subEl.textContent = newSub; subEl.classList.remove('err'); }
    updateDots();
  };
  const close = () => {
    window.removeEventListener('keydown', onKey);
    lockEl.remove();
  };

  const pushDigit = async (d) => {
    if (busy || code.length >= length) return;
    haptic(6);
    code += d;
    subEl.classList.remove('err');
    updateDots();
    if (code.length === length) {
      busy = true;
      const entered = code;
      setTimeout(async () => {
        const res = await onComplete(entered, { shakeError, reset, close });
        if (res === true) close();
        else if (typeof res === 'string') shakeError(res);
      }, 110);
    }
  };
  const popDigit = () => {
    if (busy || !code.length) return;
    code = code.slice(0, -1);
    updateDots();
  };

  const onKey = (e) => {
    if (/^\d$/.test(e.key)) pushDigit(e.key);
    else if (e.key === 'Backspace') popDigit();
    else if (e.key === 'Escape' && cancelText) { close(); onCancel && onCancel(); }
  };
  window.addEventListener('keydown', onKey);

  const keyBtn = (n) => h('button', { type: 'button', onclick: () => pushDigit(String(n)) },
    String(n),
    KEY_LETTERS[n] ? h('small', KEY_LETTERS[n]) : null,
  );

  const keypad = h('div.keypad',
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(keyBtn),
    cancelText
      ? h('button.ghost', { type: 'button', onclick: () => { close(); onCancel && onCancel(); } }, cancelText)
      : h('div'),
    keyBtn(0),
    h('button.ghost', { type: 'button', 'aria-label': 'Xóa', onclick: popDigit }, icon('backspace')),
  );

  const lockEl = h('div.lock',
    h('div.lk-icon', h('img', { src: './icons/icon-192.png', alt: 'MotoCare' })),
    titleEl,
    subEl,
    dotsWrap,
    keypad,
  );
  root.appendChild(lockEl);
  return { close, reset, shakeError };
}

// ---------- Trình xem ảnh phóng to / PDF toàn màn hình ----------
export function openMediaViewer(items, startIndex = 0) {
  if (!items || !items.length) return;
  const root = $('#overlay-root') || document.body;
  let idx = startIndex;
  let scale = 1;
  let tx = 0;
  let ty = 0;

  const titleEl = h('span', { style: { fontSize: '15px', fontWeight: 600 } });
  const stage = h('div.viewer-stage');
  const dotsEl = h('div.dots');
  const hintEl = h('div.viewer-bottom', dotsEl);

  const close = () => {
    window.removeEventListener('keydown', onKey);
    viewer.remove();
  };

  const renderSlide = () => {
    clear(stage);
    scale = 1; tx = 0; ty = 0;
    const item = items[idx];
    titleEl.textContent = item.name || `${idx + 1} / ${items.length}`;
    if (item.mime === 'application/pdf') {
      stage.appendChild(h('iframe', { src: item.url, title: item.name || 'PDF' }));
    } else {
      const img = h('img', { src: item.url, alt: item.name || 'Ảnh giấy tờ' });
      const apply = () => { img.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`; };
      let lastTap = 0;
      let drag = null;
      img.addEventListener('click', () => {
        const now = Date.now();
        if (now - lastTap < 280) {
          scale = scale > 1 ? 1 : 2.4;
          if (scale === 1) { tx = 0; ty = 0; }
          apply();
        }
        lastTap = now;
      });
      img.addEventListener('pointerdown', (e) => {
        if (scale <= 1) return;
        drag = { x: e.clientX - tx, y: e.clientY - ty };
        img.setPointerCapture(e.pointerId);
      });
      img.addEventListener('pointermove', (e) => {
        if (!drag) return;
        tx = e.clientX - drag.x;
        ty = e.clientY - drag.y;
        apply();
      });
      img.addEventListener('pointerup', () => { drag = null; });
      stage.appendChild(img);
    }
    clear(dotsEl);
    if (items.length > 1) {
      items.forEach((_, i) => dotsEl.appendChild(h(`i${i === idx ? '.on' : ''}`)));
    } else {
      dotsEl.appendChild(h('span', 'Chạm đúp vào ảnh để phóng to / thu nhỏ'));
    }
  };

  const nav = (dir) => {
    idx = (idx + dir + items.length) % items.length;
    renderSlide();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight' && items.length > 1) nav(1);
    else if (e.key === 'ArrowLeft' && items.length > 1) nav(-1);
  };
  window.addEventListener('keydown', onKey);

  const viewer = h('div.viewer',
    h('div.viewer-top',
      h('button.text-btn', { type: 'button', onclick: close }, 'Đóng'),
      titleEl,
      items.length > 1
        ? h('div', { style: { display: 'flex', gap: '4px' } },
            h('button.text-btn', { type: 'button', onclick: () => nav(-1), 'aria-label': 'Trước' }, icon('chevLeft')),
            h('button.text-btn', { type: 'button', onclick: () => nav(1), 'aria-label': 'Sau' }, icon('chevRight')),
          )
        : h('span', { style: { width: '48px' } }),
    ),
    stage,
    hintEl,
  );
  renderSlide();
  root.appendChild(viewer);
}

// ---------- Hiệu ứng header mờ kiểu iOS khi cuộn ----------
export function attachScrollHeader(topbarEl) {
  if (!topbarEl) return () => {};
  const onScroll = () => topbarEl.classList.toggle('scrolled', window.scrollY > 28);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  return () => window.removeEventListener('scroll', onScroll);
}

// ---------- Biểu đồ SVG gọn nhẹ (0 thư viện ngoài) ----------
export function svgBarChart(data, { height = 148, highlightLast = true } = {}) {
  const W = 320;
  const H = height;
  const padT = 22;
  const padB = 22;
  const max = Math.max(...data.map((d) => d.value), 1);
  const n = data.length || 1;
  const slot = W / n;
  const barW = Math.min(30, Math.max(12, slot * 0.56));
  const chartH = H - padT - padB;

  const bars = data.map((d, i) => {
    const bh = d.value > 0 ? Math.max(4, (d.value / max) * chartH) : 2;
    const x = i * slot + (slot - barW) / 2;
    const y = padT + chartH - bh;
    const isCur = highlightLast && i === n - 1 && d.value > 0;
    return `
      <rect class="bar${isCur ? ' cur' : ''}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="5"/>
      ${d.value > 0 ? `<text class="val" x="${(x + barW / 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle">${fmtMoneyShort(d.value)}</text>` : ''}
      <text x="${(x + barW / 2).toFixed(1)}" y="${H - 5}" text-anchor="middle">${d.label}</text>
    `;
  }).join('');

  return svg(`<svg class="chart" viewBox="0 0 ${W} ${H}">
    <line class="grid-line" x1="0" y1="${padT}" x2="${W}" y2="${padT}"/>
    <line class="grid-line" x1="0" y1="${padT + chartH / 2}" x2="${W}" y2="${padT + chartH / 2}"/>
    ${bars}
  </svg>`);
}

export function svgLineChart(points, { height = 136, unit = '' } = {}) {
  const W = 320;
  const H = height;
  const padX = 18;
  const padT = 22;
  const padB = 22;
  const vals = points.map((p) => p.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const chartW = W - padX * 2;
  const chartH = H - padT - padB;

  const coords = points.map((p, i) => ({
    ...p,
    x: points.length === 1 ? W / 2 : padX + (i / (points.length - 1)) * chartW,
    y: padT + chartH - ((p.value - min) / span) * (chartH * 0.78) - chartH * 0.11,
  }));

  const pathD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaD = `${pathD} L${coords[coords.length - 1].x.toFixed(1)},${padT + chartH} L${coords[0].x.toFixed(1)},${padT + chartH} Z`;
  const dots = coords.map((c, i) => `
    <circle class="dot" cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3.6"/>
    ${(i === 0 || i === coords.length - 1 || coords.length <= 6) ? `<text class="val" x="${c.x.toFixed(1)}" y="${(c.y - 8).toFixed(1)}" text-anchor="middle">${fmt1(c.value)}${unit}</text>` : ''}
    ${(i === 0 || i === coords.length - 1 || i === Math.floor(coords.length / 2)) ? `<text x="${c.x.toFixed(1)}" y="${H - 5}" text-anchor="middle">${c.label}</text>` : ''}
  `).join('');

  return svg(`<svg class="chart" viewBox="0 0 ${W} ${H}">
    <defs><linearGradient id="gradA" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--accent)" stop-opacity="0.28"/><stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
    <line class="grid-line" x1="${padX}" y1="${padT}" x2="${W - padX}" y2="${padT}"/>
    <line class="grid-line" x1="${padX}" y1="${padT + chartH}" x2="${W - padX}" y2="${padT + chartH}"/>
    ${coords.length > 1 ? `<path class="area" d="${areaD}"/><path class="line" d="${pathD}"/>` : ''}
    ${dots}
  </svg>`);
}

export function svgDonutChart(segments) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const r = 46;
  const C = 2 * Math.PI * r;
  let offset = 0;
  const arcs = total > 0
    ? segments.filter((s) => s.value > 0).map((s) => {
        const len = (s.value / total) * C;
        const arc = `<circle cx="65" cy="65" r="${r}" fill="none" stroke="${s.color}" stroke-width="16" stroke-dasharray="${Math.max(1, len - 2).toFixed(1)} ${C.toFixed(1)}" stroke-dashoffset="${(-offset).toFixed(1)}" transform="rotate(-90 65 65)"/>`;
        offset += len;
        return arc;
      }).join('')
    : `<circle cx="65" cy="65" r="${r}" fill="none" stroke="var(--card-2)" stroke-width="16"/>`;

  return svg(`<svg viewBox="0 0 130 130">
    ${arcs}
    <text x="65" y="61" text-anchor="middle" fill="var(--text-2)" font-size="10">Tổng chi</text>
    <text x="65" y="77" text-anchor="middle" fill="var(--text)" font-size="14" font-weight="700" font-variant-numeric="tabular-nums">${fmtMoneyShort(total)}</text>
  </svg>`);
}
