// MotoCare – Bộ điều phối chính: Router, State, Theme, Khóa PIN tự động, Service Worker Offline
import { h, $, clear } from './utils.js';
import { icon } from './icons.js';
import { getMeta, setMeta, getAll, getByVehicle, verifyPin } from './db.js';
import { loadFuelPrices, getCachedFuelPrices } from './fuel-prices.js';
import { evalMaintenance } from './maint-calc.js';
import { openPinScreen, toast } from './ui.js';
import { checkAndNotifyMaintenance } from './notify.js';

import { renderOnboarding } from './views/onboarding.js';
import { renderDashboard } from './views/dashboard.js';
import { renderFuel, openFuelSheet } from './views/fuel.js';
import { renderMaintenance } from './views/maintenance.js';
import { renderVault } from './views/vault.js';
import { renderFinance } from './views/finance.js';
import { renderSettings } from './views/settings.js';

const TABS = [
  { id: 'dashboard', label: 'Tổng quan', icon: 'home' },
  { id: 'fuel', label: 'Đổ xăng', icon: 'fuel' },
  { id: 'maintenance', label: 'Bảo dưỡng', icon: 'wrench' },
  { id: 'vault', label: 'Giấy tờ', icon: 'shield' },
  { id: 'finance', label: 'Tài chính', icon: 'chart' },
];

const appEl = $('#app');
const tabbarEl = $('#tabbar');

let currentRoute = 'dashboard';
let currentTheme = 'dark';
let fuelPrices = getCachedFuelPrices();
let cleanupScroll = null;
let appUnlocked = false;
let lastHiddenAt = 0;
const viewState = { vaultUnlocked: false };

let dataCache = {
  vehicles: [],
  vehicle: null,
  fuelLogs: [],
  maintItems: [],
  maintLogs: [],
  documents: [],
  expenses: [],
  notes: [],
  contacts: [],
};

function applyTheme(theme) {
  currentTheme = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', currentTheme);
  const meta = $('#meta-theme-color');
  if (meta) meta.setAttribute('content', currentTheme === 'light' ? '#f2f2f7' : '#000000');
  setMeta('theme', currentTheme).catch(() => {});
}

async function loadState() {
  const vehicles = await getAll('vehicles');
  let activeId = await getMeta('activeVehicleId');
  let vehicle = vehicles.find((v) => v.id === activeId) || vehicles[0] || null;
  if (vehicle && vehicle.id !== activeId) await setMeta('activeVehicleId', vehicle.id);

  if (!vehicle) {
    dataCache = { vehicles: [], vehicle: null, fuelLogs: [], maintItems: [], maintLogs: [], documents: [], expenses: [], notes: [], contacts: [] };
    return dataCache;
  }

  const [fuelLogs, maintItems, maintLogs, documents, expenses, notes, contacts] = await Promise.all([
    getByVehicle('fuelLogs', vehicle.id),
    getByVehicle('maintItems', vehicle.id),
    getByVehicle('maintLogs', vehicle.id),
    getByVehicle('documents', vehicle.id),
    getByVehicle('expenses', vehicle.id),
    getByVehicle('notes', vehicle.id),
    getAll('contacts'),
  ]);

  dataCache = { vehicles, vehicle, fuelLogs, maintItems, maintLogs, documents, expenses, notes, contacts };
  return dataCache;
}

function renderTabbar() {
  if (!dataCache.vehicle) {
    tabbarEl.classList.add('hidden');
    return;
  }
  tabbarEl.classList.remove('hidden');
  clear(tabbarEl);

  const dueCount = dataCache.maintItems
    .filter((m) => m.enabled)
    .map((m) => evalMaintenance(m, dataCache.vehicle.currentOdo || 0))
    .filter((ev) => ev.status === 'over' || ev.status === 'soon').length;

  for (const t of TABS) {
    const active = currentRoute === t.id;
    const link = h(`a${active ? '.active' : ''}`, {
      href: `#${t.id}`,
      onclick: (e) => {
        e.preventDefault();
        navigate(t.id);
      },
    },
      icon(t.icon),
      h('span', t.label),
      t.id === 'maintenance' && dueCount > 0 ? h('span.badge', String(dueCount)) : null,
    );
    tabbarEl.appendChild(link);
  }
}

function navigate(route) {
  const valid = ['dashboard', 'fuel', 'maintenance', 'vault', 'finance', 'settings'];
  currentRoute = valid.includes(route) ? route : 'dashboard';
  if (window.location.hash !== `#${currentRoute}`) {
    history.replaceState(null, '', `#${currentRoute}`);
  }
  renderCurrent();
}

async function renderCurrent() {
  if (cleanupScroll) { cleanupScroll(); cleanupScroll = null; }

  // Bắt buộc thiết lập xe lần đầu trước khi vào Màn hình chính
  if (!dataCache.vehicle) {
    tabbarEl.classList.add('hidden');
    renderOnboarding(appEl, {
      onComplete: async () => {
        appUnlocked = true;
        viewState.vaultUnlocked = true;
        await reload(false);
        navigate('dashboard');
      },
    });
    return;
  }

  // Nếu người dùng chọn khóa toàn bộ app bằng mã PIN
  const pinHash = await getMeta('pinHash');
  const pinScope = await getMeta('pinScope', 'vault');
  if (pinHash && pinScope === 'app' && !appUnlocked) {
    tabbarEl.classList.add('hidden');
    clear(appEl);
    openPinScreen({
      title: 'Mở khóa MotoCare',
      subtitle: 'Nhập mã PIN 4 số của bạn',
      onComplete: async (entered) => {
        const ok = await verifyPin(entered);
        if (!ok) return 'Mã PIN không đúng, thử lại';
        appUnlocked = true;
        viewState.vaultUnlocked = true;
        renderCurrent();
        return true;
      },
    });
    return;
  }

  renderTabbar();

  const ctx = {
    ...dataCache,
    fuelPrices,
    setFuelPrices: (p) => { fuelPrices = p; },
    theme: currentTheme,
    setTheme: applyTheme,
    state: viewState,
    navigate,
    reload,
    openQuickFuel: () => openFuelSheet({
      vehicle: dataCache.vehicle,
      fuelPrices,
      maintItems: dataCache.maintItems,
      onSaved: () => reload(false),
    }),
  };

  let res = null;
  if (currentRoute === 'dashboard') res = await renderDashboard(appEl, ctx);
  else if (currentRoute === 'fuel') res = renderFuel(appEl, ctx);
  else if (currentRoute === 'maintenance') res = renderMaintenance(appEl, ctx);
  else if (currentRoute === 'vault') res = await renderVault(appEl, ctx);
  else if (currentRoute === 'finance') res = await renderFinance(appEl, ctx);
  else if (currentRoute === 'settings') res = await renderSettings(appEl, ctx);

  if (typeof res === 'function') cleanupScroll = res;
  window.scrollTo({ top: 0, behavior: 'instant' });
}

async function reload(resetRoute = false) {
  await loadState();
  if (resetRoute) currentRoute = 'dashboard';
  await renderCurrent();
}

// Tự động khóa lại Két giấy tờ / App khi ẩn ứng dụng quá 2 phút
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    lastHiddenAt = Date.now();
  } else if (lastHiddenAt && Date.now() - lastHiddenAt > 120000) {
    viewState.vaultUnlocked = false;
    appUnlocked = false;
    if (currentRoute === 'vault') renderCurrent();
  }
});

// Điều hướng bằng hash
window.addEventListener('hashchange', () => {
  const hRoute = (window.location.hash || '').replace(/^#/, '');
  if (hRoute && hRoute !== currentRoute) {
    currentRoute = hRoute;
    renderCurrent();
  }
});

// Đăng ký Service Worker cho PWA 100% offline
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const doReg = async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            toast('MotoCare vừa có bản cập nhật mới — tải lại trang để áp dụng', 'success', 4000);
          }
        });
      });
    } catch { /* ignore on non-HTTPS dev */ }
  };
  if (document.readyState === 'complete') doReg();
  else window.addEventListener('load', doReg, { once: true });
}

async function boot() {
  const savedTheme = await getMeta('theme', 'dark');
  applyTheme(savedTheme);

  const hashRoute = (window.location.hash || '').replace(/^#/, '');
  if (['dashboard', 'fuel', 'maintenance', 'vault', 'finance', 'settings'].includes(hashRoute)) {
    currentRoute = hashRoute;
  }

  await loadState();
  await renderCurrent();
  registerServiceWorker();

  // Tải giá xăng mới nhất từ mạng ở chế độ nền (không chặn màn hình khởi động)
  loadFuelPrices().then(({ data, fromNetwork }) => {
    fuelPrices = data;
    if (fromNetwork && dataCache.vehicle && currentRoute === 'dashboard') {
      renderCurrent();
    }
  });

  // Kiểm tra nhắc nhở bảo dưỡng khi mở app
  if (dataCache.vehicle && dataCache.maintItems.length) {
    checkAndNotifyMaintenance(dataCache.vehicle, dataCache.maintItems);
  }
}

boot();
