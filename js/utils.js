// MotoCare – tiện ích chung: DOM, định dạng số/tiền/ngày, id...

/** Tạo phần tử DOM gọn: h('div.card.pad', {onclick}, [children]) */
export function h(tag, props, ...children) {
  if (props == null || typeof props !== 'object' || Array.isArray(props) || props instanceof Node) {
    if (props !== undefined && props !== null) children.unshift(props);
    props = {};
  }
  const [name, ...classes] = tag.split('.');
  let elName = name || 'div';
  let id = null;
  if (elName.includes('#')) [elName, id] = elName.split('#');
  const el = document.createElement(elName || 'div');
  if (id) el.id = id;
  if (classes.length) el.className = classes.join(' ');
  let deferredValue;
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'value') { deferredValue = v; continue; }
    if (k === 'class') el.className = [el.className, v].filter(Boolean).join(' ');
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k in el && typeof v !== 'string' && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  if (deferredValue !== undefined) el.value = deferredValue;
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false || c === true) continue;
    el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** Tạo phần tử từ chuỗi SVG */
export function svg(markup) {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  return t.content.firstElementChild;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

// ---------- Số & tiền ----------
const nf0 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });

export const fmtNum = (n) => (Number.isFinite(+n) ? nf0.format(Math.round(+n)) : '–');
export const fmt1 = (n) => (Number.isFinite(+n) ? nf1.format(+n) : '–');
export const fmt2 = (n) => (Number.isFinite(+n) ? nf2.format(+n) : '–');
export const fmtMoney = (n) => (Number.isFinite(+n) ? `${nf0.format(Math.round(+n))}đ` : '–');
export function fmtMoneyShort(n) {
  n = +n || 0;
  const a = Math.abs(n);
  if (a >= 1e9) return `${fmt1(n / 1e9).replace(/,0$/, '')} tỷ`;
  if (a >= 1e6) return `${fmt1(n / 1e6).replace(/,0$/, '')}tr`;
  if (a >= 1e3) return `${nf0.format(Math.round(n / 1e3))}k`;
  return `${nf0.format(n)}đ`;
}
export const fmtKm = (n) => (Number.isFinite(+n) ? `${nf0.format(Math.round(+n))} km` : '–');

/** "50.000" / "50,000" / "50k" → 50000 */
export function parseNum(s) {
  if (typeof s === 'number') return s;
  if (s == null) return NaN;
  let t = String(s).trim().toLowerCase().replace(/\s/g, '');
  if (!t) return NaN;
  let mult = 1;
  if (/k$/.test(t)) { mult = 1000; t = t.slice(0, -1); }
  else if (/(tr|m)$/.test(t)) { mult = 1e6; t = t.replace(/(tr|m)$/, ''); }
  // Kiểu VN: dấu chấm phân tách nghìn, dấu phẩy thập phân
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d+,\d+$/.test(t)) t = t.replace(',', '.');
  else t = t.replace(/,/g, '');
  const n = Number(t);
  return Number.isFinite(n) ? n * mult : NaN;
}

/** Gắn định dạng nghìn cho input số nguyên khi gõ. */
export function bindIntInput(input, onChange) {
  input.setAttribute('inputmode', 'numeric');
  input.setAttribute('autocomplete', 'off');
  const handler = () => {
    const raw = input.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    const pos = input.selectionStart;
    const before = input.value.length;
    input.value = raw ? nf0.format(+raw) : '';
    const after = input.value.length;
    try { const p = Math.max(0, (pos ?? after) + (after - before)); input.setSelectionRange(p, p); } catch { /* ignore */ }
    onChange && onChange(raw ? +raw : NaN);
  };
  input.addEventListener('input', handler);
  if (input.value) { input.value = input.value.replace(/\D/g, '') ? nf0.format(+input.value.replace(/\D/g, '')) : ''; }
  return () => (input.value.replace(/\D/g, '') ? +input.value.replace(/\D/g, '') : NaN);
}

// ---------- Ngày giờ ----------
export const DAY = 86400000;
export const startOfDay = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / DAY);
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const addMonths = (d, n) => { const x = new Date(d); x.setMonth(x.getMonth() + n); return x; };

const pad = (n) => String(n).padStart(2, '0');
export const toDateInput = (d) => { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const toDateTimeInput = (d) => { d = new Date(d); return `${toDateInput(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const fromDateInput = (s) => { if (!s) return null; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12, 0, 0).toISOString(); };
export const fromDateTimeInput = (s) => (s ? new Date(s).toISOString() : null);

export function fmtDate(d, opts = {}) {
  if (!d) return '–';
  d = new Date(d);
  if (Number.isNaN(+d)) return '–';
  const s = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  return opts.time ? `${pad(d.getHours())}:${pad(d.getMinutes())} · ${s}` : s;
}
export const fmtTime = (d) => { d = new Date(d); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
export function fmtDateRel(d) {
  if (!d) return '–';
  const diff = daysBetween(new Date(), d);
  if (diff === 0) return `Hôm nay, ${fmtTime(d)}`;
  if (diff === -1) return `Hôm qua, ${fmtTime(d)}`;
  if (diff === 1) return 'Ngày mai';
  const x = new Date(d);
  return `${WD[x.getDay()]}, ${pad(x.getDate())}/${pad(x.getMonth() + 1)}${x.getFullYear() !== new Date().getFullYear() ? '/' + x.getFullYear() : ''}`;
}
export function fmtDays(n) {
  n = Math.round(n);
  if (Math.abs(n) >= 60) { const m = Math.round(Math.abs(n) / 30); return `${m} tháng`; }
  return `${Math.abs(n)} ngày`;
}
export const monthKey = (d) => { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
export const monthLabel = (key) => { const [y, m] = key.split('-'); return `T${+m}/${String(y).slice(2)}`; };

// ---------- Khác ----------
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
export const sum = (arr, f = (x) => x) => arr.reduce((s, x) => s + (+f(x) || 0), 0);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export function debounce(fn, ms = 250) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export function haptic(ms = 8) { try { navigator.vibrate && navigator.vibrate(ms); } catch { /* iOS không hỗ trợ */ } }
export function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename, style: { display: 'none' } });
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
}
/** Chia sẻ file qua share sheet iOS nếu được, nếu không thì tải xuống. */
export async function shareOrDownload(blob, filename, title) {
  try {
    const file = new File([blob], filename, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: title || filename });
      return 'shared';
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return 'cancelled';
  }
  downloadBlob(blob, filename);
  return 'downloaded';
}
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const ta = h('textarea', { value: text, style: { position: 'fixed', opacity: 0 } });
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { /* ignore */ }
    ta.remove(); return ok;
  }
}
