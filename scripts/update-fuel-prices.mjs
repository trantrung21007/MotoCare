#!/usr/bin/env node
/**
 * MotoCare – cập nhật giá xăng bán lẻ Petrolimex (Vùng 1 & Vùng 2).
 *
 * Chạy bởi GitHub Actions (miễn phí). Thứ tự nguồn:
 *   1. petrolimex.com.vn (trang chính thức, render bằng Chrome headless có sẵn trên runner)
 *   2. webgia.com (HTML tĩnh, lấy lại bảng giá Petrolimex)
 *   3. giaxanghomnay.com (HTML tĩnh)
 * Nếu tất cả nguồn lỗi → giữ nguyên file cũ (app vẫn chạy bằng dữ liệu cũ / dữ liệu dự phòng).
 *
 * Chỉ ghi file khi giá thay đổi (tránh commit rác).
 * Dùng: node scripts/update-fuel-prices.mjs [--force] [--dry]
 */
import { readFile, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, '..', 'data', 'fuel-prices.json');
const FORCE = process.argv.includes('--force');
const DRY = process.argv.includes('--dry');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

/** Sản phẩm xăng quan tâm (xe máy). id cố định để app tham chiếu. */
const PRODUCTS = [
  { id: 'e10_95v', name: 'Xăng E10 RON 95-V', short: 'E10 RON 95-V', match: [/E10\s*RON\s*95\s*-\s*V\b/i, /E10\s*RON\s*95\s*m[ứu]c\s*5/i] },
  { id: 'e10_95iii', name: 'Xăng E10 RON 95-III', short: 'E10 RON 95-III', match: [/E10\s*RON\s*95\s*-\s*III\b/i, /E10\s*RON\s*95\s*m[ứu]c\s*3/i] },
  { id: 'ron95_v', name: 'Xăng RON 95-V', short: 'RON 95-V', match: [/(?<!E10\s*)(?<!E5\s*)X[ăa]ng\s+RON\s*95\s*-\s*V\b/i] },
  { id: 'ron95_iii', name: 'Xăng RON 95-III', short: 'RON 95-III', match: [/(?<!E10\s*)(?<!E5\s*)X[ăa]ng\s+RON\s*95\s*-\s*III\b/i] },
  { id: 'e5_92', name: 'Xăng E5 RON 92-II', short: 'E5 RON 92-II', match: [/E5\s*RON\s*92\s*-\s*II\b/i, /E5\s*RON\s*92\s*m[ứu]c\s*2/i] },
];

const decode = (s) => s
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
  .replace(/\s+/g, ' ');

const toNum = (s) => {
  const n = Number(String(s).replace(/[.,\s]/g, ''));
  return Number.isFinite(n) ? n : NaN;
};
const plausible = (n) => n >= 8000 && n <= 60000;

/** Tìm "<tên sản phẩm> <giá vùng 1> <giá vùng 2>" trong chuỗi text. */
function extract(text, { skipChange = false } = {}) {
  const found = [];
  for (const p of PRODUCTS) {
    for (const re of p.match) {
      const m = re.exec(text);
      if (!m) continue;
      const after = text.slice(m.index + m[0].length, m.index + m[0].length + 120);
      // các số dạng 20.930 / 20,930 (bỏ qua số thay đổi kiểu +590 / -120 / 0)
      const nums = [...after.matchAll(/(^|\s)([+-]?\d{1,3}(?:[.,]\d{3})+|[+-]?\d+)(?=\s|$)/g)].map((x) => x[2]);
      const prices = nums.filter((x) => !/^[+-]/.test(x)).map(toNum).filter(plausible);
      if (prices.length >= 1) {
        found.push({ id: p.id, name: p.name, short: p.short, zone1: prices[0], zone2: prices[1] && prices[1] >= prices[0] ? prices[1] : null });
        break;
      }
    }
  }
  return found;
}

function run(cmd, args, timeout = 90000) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout, maxBuffer: 20 * 1024 * 1024 }, (err, stdout) => (err ? reject(err) : resolve(stdout)));
  });
}

async function fetchText(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 30000);
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'vi,en;q=0.8' }, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally { clearTimeout(t); }
}

function findChrome() {
  const c = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  return c.find((p) => p && existsSync(p));
}

const SOURCES = [
  {
    name: 'Petrolimex',
    url: 'https://www.petrolimex.com.vn/',
    async get() {
      const chrome = findChrome();
      if (!chrome) throw new Error('Không có Chrome');
      const html = await run(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
        `--user-agent=${UA}`, '--virtual-time-budget=20000', '--dump-dom', this.url]);
      const text = decode(html);
      const i = text.indexOf('Giá bán lẻ xăng dầu Sản phẩm');
      const scope = i >= 0 ? text.slice(i, i + 1500) : text;
      const eff = /c[ậa]p nh[ậa]t l[úu]c\s*(\d{1,2}:\d{2})\s*-\s*(\d{1,2}\/\d{1,2}\/\d{4})/i.exec(scope);
      return { products: extract(scope), effectiveText: eff ? `${eff[1]} ${eff[2]}` : null };
    },
  },
  {
    name: 'webgia.com',
    url: 'https://webgia.com/gia-xang-dau/petrolimex/',
    async get() {
      const text = decode(await fetchText(this.url));
      const i = text.indexOf('Sản phẩm Vùng 1 Vùng 2');
      return { products: extract(i >= 0 ? text.slice(i, i + 1200) : text), effectiveText: null };
    },
  },
  {
    name: 'giaxanghomnay.com',
    url: 'https://giaxanghomnay.com/',
    async get() {
      const text = decode(await fetchText(this.url));
      const i = text.indexOf('Giá vùng 1 Giá vùng 2');
      return { products: extract(i >= 0 ? text.slice(i, i + 1200) : text), effectiveText: null };
    },
  },
];

function sameProducts(a = [], b = []) {
  if (a.length !== b.length) return false;
  const m = new Map(a.map((p) => [p.id, p]));
  return b.every((p) => m.has(p.id) && m.get(p.id).zone1 === p.zone1 && m.get(p.id).zone2 === p.zone2);
}

async function main() {
  let old = null;
  try { old = JSON.parse(await readFile(OUT, 'utf8')); } catch { /* chưa có file */ }

  let result = null; let used = null; const errors = [];
  const skip = (process.env.SKIP_SOURCES || '').split(',').map((x) => x.trim()).filter(Boolean);
  for (const s of SOURCES.filter((x) => !skip.includes(x.name))) {
    try {
      const r = await s.get();
      const core = r.products.filter((p) => ['e10_95iii', 'e5_92', 'e10_95v', 'ron95_iii'].includes(p.id));
      if (core.length >= 2) { result = r; used = s; break; }
      errors.push(`${s.name}: chỉ đọc được ${r.products.length} sản phẩm`);
    } catch (e) { errors.push(`${s.name}: ${e.message}`); }
  }

  if (!result) {
    console.error('❌ Không lấy được giá từ nguồn nào:\n - ' + errors.join('\n - '));
    console.error('→ Giữ nguyên dữ liệu cũ, app vẫn hoạt động bình thường.');
    process.exit(0); // không làm fail workflow
  }
  if (errors.length) console.warn('⚠️  ' + errors.join(' | '));

  const now = new Date().toISOString();
  const prevMap = new Map((old?.products || []).map((p) => [p.id, p]));
  const changed = !sameProducts(old?.products, result.products);

  if (!changed && !FORCE) {
    console.log(`✓ Giá không đổi (${used.name}). Không ghi file.`);
    return;
  }

  const products = result.products.map((p) => {
    const prev = prevMap.get(p.id);
    const prevZone1 = changed ? (prev?.zone1 ?? null) : (prev?.prevZone1 ?? null);
    return { ...p, prevZone1, change: prevZone1 ? p.zone1 - prevZone1 : 0 };
  });

  const history = Array.isArray(old?.history) ? [...old.history] : [];
  if (changed) {
    history.unshift({ date: now, prices: Object.fromEntries(products.map((p) => [p.id, p.zone1])) });
  }

  const out = {
    schema: 1,
    region: 'Vùng 1 (Hà Nội, TP.HCM...)',
    unit: 'VND/lít',
    source: used.name,
    sourceUrl: used.url,
    effectiveText: result.effectiveText || old?.effectiveText || null,
    updatedAt: changed ? now : (old?.updatedAt || now),
    checkedAt: now,
    products,
    history: history.slice(0, 60),
  };

  console.log(`✓ ${changed ? 'GIÁ MỚI' : 'Ghi lại (force)'} từ ${used.name}:`);
  for (const p of products) console.log(`   ${p.name.padEnd(22)} V1 ${p.zone1}  V2 ${p.zone2 ?? '-'}  (${p.change >= 0 ? '+' : ''}${p.change})`);
  if (!DRY) await writeFile(OUT, JSON.stringify(out, null, 2) + '\n');
}

main().catch((e) => { console.error(e); process.exit(0); });
