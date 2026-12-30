// MotoCare – Thông báo đẩy cục bộ trên PWA (tối ưu chuẩn iOS Safari Standalone & Android)
import { evalMaintenance } from './maint-calc.js';

export function isNotifySupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotifyPermission() {
  return isNotifySupported() ? Notification.permission : 'unsupported';
}

export async function requestNotifyPermission() {
  if (!isNotifySupported()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function sendLocalNotification(title, body, tag = 'motocare-alert') {
  if (!isNotifySupported() || Notification.permission !== 'granted') return false;
  const opts = {
    body,
    tag,
    icon: './icons/icon-192.png',
    badge: './icons/favicon-64.png',
    renotify: true,
    data: { url: './#maintenance' },
  };
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && reg.showNotification) {
        await reg.showNotification(title, opts);
        return true;
      }
    }
  } catch { /* fallback below */ }
  try {
    new Notification(title, opts);
    return true;
  } catch {
    return false;
  }
}

/**
 * Kiểm tra các mốc bảo dưỡng của xe; nếu có mục quá hạn hoặc sắp đến hạn,
 * gửi thông báo tối đa 1 lần/ngày cho mỗi hạng mục (hoặc ép gửi khi vừa cập nhật ODO).
 */
export async function checkAndNotifyMaintenance(vehicle, maintItems, { force = false } = {}) {
  if (!vehicle || !Array.isArray(maintItems) || getNotifyPermission() !== 'granted') return 0;
  const today = new Date().toISOString().slice(0, 10);
  const due = maintItems
    .map((item) => ({ item, ev: evalMaintenance(item, vehicle.currentOdo || 0) }))
    .filter((x) => x.ev.status === 'over' || x.ev.status === 'soon')
    .sort((a, b) => b.ev.severity - a.ev.severity || b.ev.pct - a.ev.pct);

  if (!due.length) return 0;

  let sent = 0;
  const toNotify = due.filter(({ item }) => {
    const k = `mc_notif_${vehicle.id}_${item.id}`;
    if (!force && localStorage.getItem(k) === today) return false;
    localStorage.setItem(k, today);
    return true;
  });

  if (!toNotify.length) return 0;

  if (toNotify.length === 1) {
    const { item, ev } = toNotify[0];
    const prefix = ev.status === 'over' ? 'Quá hạn' : 'Sắp đến hạn';
    await sendLocalNotification(
      `${prefix}: ${item.name}`,
      `${vehicle.name} · ${ev.summary}`,
      `mc-${vehicle.id}-${item.id}`,
    );
    sent = 1;
  } else {
    const top = toNotify[0];
    await sendLocalNotification(
      `${vehicle.name}: ${toNotify.length} mục cần chú ý`,
      `${top.item.name} (${top.ev.summary}) và ${toNotify.length - 1} hạng mục khác.`,
      `mc-${vehicle.id}-summary`,
    );
    sent = toNotify.length;
  }
  return sent;
}
