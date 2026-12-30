// MotoCare – Tải & lưu đệm bảng giá xăng Hà Nội (Vùng 1 / Vùng 2)
import { getMeta, setMeta } from './db.js';
import { FALLBACK_FUEL_PRICES } from './presets.js';

let cached = null;

export async function loadFuelPrices({ forceRefresh = false } = {}) {
  if (!cached) {
    cached = (await getMeta('fuelPricesCache')) || FALLBACK_FUEL_PRICES;
  }
  if (!navigator.onLine && !forceRefresh) return { data: cached, fromNetwork: false };

  try {
    const url = `./data/fuel-prices.json?t=${Math.floor(Date.now() / (forceRefresh ? 1000 : 300000))}`;
    const res = await fetch(url, { cache: forceRefresh ? 'no-store' : 'default' });
    if (res.ok) {
      const json = await res.json();
      if (json && Array.isArray(json.products) && json.products.length) {
        cached = json;
        await setMeta('fuelPricesCache', json);
        return { data: json, fromNetwork: true };
      }
    }
  } catch { /* Offline hoặc lỗi mạng → dùng cache / fallback */ }

  return { data: cached || FALLBACK_FUEL_PRICES, fromNetwork: false };
}

export function getCachedFuelPrices() {
  return cached || FALLBACK_FUEL_PRICES;
}

export function getFuelPriceFor(pricesData, fuelId, region = 1) {
  const list = pricesData?.products || FALLBACK_FUEL_PRICES.products;
  const prod = list.find((p) => p.id === fuelId) || list.find((p) => p.id === 'e10_95iii') || list[0];
  if (!prod) return { product: null, price: 18630 };
  const price = region === 2 && prod.zone2 ? prod.zone2 : prod.zone1;
  return { product: prod, price };
}
