// MotoCare – IndexedDB cục bộ 100% offline, nén ảnh thông minh, mã hóa PIN & Backup/Restore
import { uid } from './utils.js';

const DB_NAME = 'motocare_db';
const DB_VER = 1;
const STORES = ['meta', 'vehicles', 'fuelLogs', 'maintItems', 'maintLogs', 'documents', 'expenses', 'notes', 'contacts', 'blobs'];

let dbPromise = null;
const urlCache = new Map();

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) {
          const keyPath = name === 'meta' ? 'key' : 'id';
          const store = db.createObjectStore(name, { keyPath });
          if (['fuelLogs', 'maintItems', 'maintLogs', 'documents', 'expenses', 'notes'].includes(name)) {
            store.createIndex('vehicleId', 'vehicleId', { unique: false });
          }
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
  });
}

function reqPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getMeta(key, fallback = null) {
  const db = await openDB();
  const row = await reqPromise(db.transaction('meta', 'readonly').objectStore('meta').get(key));
  return row ? row.value : fallback;
}

export async function setMeta(key, value) {
  const db = await openDB();
  const tx = db.transaction('meta', 'readwrite');
  tx.objectStore('meta').put({ key, value });
  await txDone(tx);
  return value;
}

export async function getAll(storeName) {
  const db = await openDB();
  return reqPromise(db.transaction(storeName, 'readonly').objectStore(storeName).getAll());
}

export async function getByVehicle(storeName, vehicleId) {
  const db = await openDB();
  const store = db.transaction(storeName, 'readonly').objectStore(storeName);
  if (store.indexNames.contains('vehicleId')) {
    return reqPromise(store.index('vehicleId').getAll(vehicleId));
  }
  const all = await reqPromise(store.getAll());
  return all.filter((x) => x.vehicleId === vehicleId);
}

export async function getOne(storeName, id) {
  const db = await openDB();
  return reqPromise(db.transaction(storeName, 'readonly').objectStore(storeName).get(id));
}

export async function putOne(storeName, obj) {
  const db = await openDB();
  const item = obj.id ? obj : { ...obj, id: uid() };
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).put(item);
  await txDone(tx);
  return item;
}

export async function putMany(storeName, items) {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  const st = tx.objectStore(storeName);
  const out = [];
  for (const obj of items) {
    const item = obj.id ? obj : { ...obj, id: uid() };
    st.put(item);
    out.push(item);
  }
  await txDone(tx);
  return out;
}

export async function deleteOne(storeName, id) {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).delete(id);
  await txDone(tx);
  if (storeName === 'blobs' && urlCache.has(id)) {
    URL.revokeObjectURL(urlCache.get(id));
    urlCache.delete(id);
  }
}

export async function clearAllData() {
  const db = await openDB();
  const tx = db.transaction(STORES, 'readwrite');
  for (const s of STORES) tx.objectStore(s).clear();
  await txDone(tx);
  for (const u of urlCache.values()) URL.revokeObjectURL(u);
  urlCache.clear();
}

// ---------- Lưu trữ ảnh / PDF an toàn trên iOS Safari (dùng ArrayBuffer) ----------
export async function compressImageFile(file, maxDim = 1800, quality = 0.82) {
  if (!file.type || !file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    const buf = await file.arrayBuffer();
    return { buffer: buf, mime: file.type || 'application/octet-stream', name: file.name || 'file', size: buf.byteLength };
  }
  try {
    const bmp = await createImageBitmap(file);
    let { width, height } = bmp;
    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bmp, 0, 0, width, height);
    bmp.close && bmp.close();
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', quality));
    if (blob) {
      const buf = await blob.arrayBuffer();
      const base = (file.name || 'photo').replace(/\.[^.]+$/, '');
      return { buffer: buf, mime: 'image/jpeg', name: `${base}.jpg`, size: buf.byteLength };
    }
  } catch { /* fallback giữ ảnh gốc */ }
  const buf = await file.arrayBuffer();
  return { buffer: buf, mime: file.type, name: file.name || 'photo', size: buf.byteLength };
}

export async function saveFileBlob(file, opts = {}) {
  const { maxDim = 1800, quality = 0.82 } = opts;
  const processed = await compressImageFile(file, maxDim, quality);
  const record = {
    id: uid(),
    mime: processed.mime,
    name: processed.name,
    size: processed.size,
    data: processed.buffer,
    createdAt: new Date().toISOString(),
  };
  await putOne('blobs', record);
  return record.id;
}

export async function getBlobRecord(blobId) {
  if (!blobId) return null;
  return getOne('blobs', blobId);
}

export async function getBlobUrl(blobId) {
  if (!blobId) return null;
  if (urlCache.has(blobId)) return urlCache.get(blobId);
  const rec = await getOne('blobs', blobId);
  if (!rec || !rec.data) return null;
  const blob = rec.data instanceof Blob ? rec.data : new Blob([rec.data], { type: rec.mime || 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  urlCache.set(blobId, url);
  return url;
}

export async function getStorageStats() {
  const blobs = await getAll('blobs');
  const blobBytes = blobs.reduce((s, b) => s + (b.size || (b.data?.byteLength || 0)), 0);
  let quota = null;
  let usage = null;
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      quota = est.quota;
      usage = est.usage;
    }
  } catch { /* ignore */ }
  return { blobCount: blobs.length, blobBytes, usage, quota };
}

// ---------- Băm Mã PIN bằng Web Crypto SHA-256 ----------
async function sha256Hex(str) {
  const buf = new TextEncoder().encode(str);
  if (crypto.subtle) {
    const hash = await crypto.subtle.digest('SHA-256', buf);
    return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback nếu chạy trên HTTP không phải localhost
  let h = 2166136261;
  for (let i = 0; i < buf.length; i++) { h ^= buf[i]; h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16);
}

export async function hashPin(pin) {
  let salt = await getMeta('pinSalt');
  if (!salt) { salt = uid(); await setMeta('pinSalt', salt); }
  return sha256Hex(`motocare:${salt}:${pin}`);
}

export async function verifyPin(pin) {
  const stored = await getMeta('pinHash');
  if (!stored) return true;
  const candidate = await hashPin(pin);
  return candidate === stored;
}

// ---------- Sao lưu & Khôi phục 1 file (hỗ trợ mã hóa AES-GCM bằng mật khẩu) ----------
function bufToB64(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(s);
}

function b64ToBuf(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

async function deriveKey(password, saltBytes) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBytes, iterations: 120000, hash: 'SHA-256' },
    raw,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function exportBackup(password = '') {
  const dump = { app: 'MotoCare', schema: 1, exportedAt: new Date().toISOString(), stores: {} };
  for (const name of STORES) {
    const rows = await getAll(name);
    if (name === 'blobs') {
      dump.stores[name] = rows.map((r) => ({
        ...r,
        data: r.data ? bufToB64(r.data instanceof ArrayBuffer ? r.data : r.data) : null,
      }));
    } else {
      dump.stores[name] = rows;
    }
  }
  const plain = JSON.stringify(dump);
  if (password && crypto.subtle) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt);
    const enc = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plain));
    const envelope = {
      app: 'MotoCare',
      encrypted: true,
      salt: bufToB64(salt.buffer),
      iv: bufToB64(iv.buffer),
      ciphertext: bufToB64(enc),
      exportedAt: dump.exportedAt,
    };
    return new Blob([JSON.stringify(envelope)], { type: 'application/json' });
  }
  return new Blob([plain], { type: 'application/json' });
}

export async function inspectBackupFile(file) {
  const text = await file.text();
  const parsed = JSON.parse(text);
  if (!parsed || parsed.app !== 'MotoCare') throw new Error('File không phải bản sao lưu của MotoCare.');
  return parsed;
}

export async function restoreBackup(parsed, password = '') {
  let dump = parsed;
  if (parsed.encrypted) {
    if (!password) throw new Error('Bản sao lưu này có đặt mật khẩu.');
    if (!crypto.subtle) throw new Error('Trình duyệt cần HTTPS để giải mã bản sao lưu.');
    try {
      const salt = new Uint8Array(b64ToBuf(parsed.salt));
      const iv = new Uint8Array(b64ToBuf(parsed.iv));
      const key = await deriveKey(password, salt);
      const dec = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, b64ToBuf(parsed.ciphertext));
      dump = JSON.parse(new TextDecoder().decode(dec));
    } catch {
      throw new Error('Sai mật khẩu giải mã hoặc file bị hỏng.');
    }
  }
  if (!dump.stores || !Array.isArray(dump.stores.vehicles)) {
    throw new Error('Cấu trúc file sao lưu không hợp lệ.');
  }
  await clearAllData();
  const db = await openDB();
  const tx = db.transaction(STORES, 'readwrite');
  for (const name of STORES) {
    const rows = dump.stores[name] || [];
    const st = tx.objectStore(name);
    for (const r of rows) {
      if (name === 'blobs') {
        st.put({ ...r, data: r.data ? b64ToBuf(r.data) : null });
      } else {
        st.put(r);
      }
    }
  }
  await txDone(tx);
  return {
    vehicles: (dump.stores.vehicles || []).length,
    fuelLogs: (dump.stores.fuelLogs || []).length,
    maintLogs: (dump.stores.maintLogs || []).length,
    documents: (dump.stores.documents || []).length,
  };
}

/** Xuất bảng chi tiêu & đổ xăng ra CSV có BOM UTF-8 (mở trực tiếp trong Excel tiếng Việt) */
export function buildFinanceCsv({ vehicle, fuelLogs, maintLogs, expenses }) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [
    ['Ngày giờ', 'Loại chi phí', 'Hạng mục', 'Số ODO (km)', 'Số tiền (VNĐ)', 'Số lít', 'Đơn giá (VNĐ/lít)', 'Ghi chú'],
  ];
  const all = [
    ...fuelLogs.map((f) => ({
      date: f.date,
      row: [
        new Date(f.date).toLocaleString('vi-VN'),
        'Đổ xăng',
        f.fuelName || 'Xăng',
        f.odo ?? '',
        Math.round(f.amount || 0),
        f.liters ? f.liters.toFixed(2) : '',
        f.unitPrice ? Math.round(f.unitPrice) : '',
        [f.fullTank ? 'Đổ đầy bình' : '', f.station, f.note].filter(Boolean).join(' · '),
      ],
    })),
    ...maintLogs.map((m) => ({
      date: m.date,
      row: [
        new Date(m.date).toLocaleString('vi-VN'),
        'Bảo dưỡng / Sửa chữa',
        m.itemName || 'Bảo dưỡng',
        m.odo ?? '',
        Math.round(m.cost || 0),
        '',
        '',
        [m.parts, m.shop, m.note].filter(Boolean).join(' · '),
      ],
    })),
    ...expenses.map((e) => ({
      date: e.date,
      row: [
        new Date(e.date).toLocaleString('vi-VN'),
        'Chi phí khác',
        e.title || e.category,
        '',
        Math.round(e.amount || 0),
        '',
        '',
        e.note || '',
      ],
    })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date));

  for (const item of all) rows.push(item.row);
  const csv = '\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\r\n');
  const slug = (vehicle?.name || 'MotoCare').replace(/[^a-zA-Z0-9]+/g, '_');
  return {
    blob: new Blob([csv], { type: 'text/csv;charset=utf-8' }),
    filename: `${slug}_chi_phi_${new Date().toISOString().slice(0, 10)}.csv`,
  };
}
