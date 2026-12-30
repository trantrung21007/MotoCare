// MotoCare – Tính toán trạng thái bảo dưỡng (Km + Ngày), mức tiêu hao xăng & xuất lịch iPhone (.ics)
import { addDays, daysBetween, fmtDate, fmtDays, fmtKm, startOfDay } from './utils.js';

/**
 * Đánh giá trạng thái một hạng mục bảo dưỡng theo đồng thời 2 điều kiện:
 * - Số km còn lại (nếu có intervalKm)
 * - Số ngày còn lại (theo dueDateOverride hoặc lastDate + intervalDays)
 * Điều kiện nào tới gần hơn sẽ quyết định cảnh báo.
 */
export function evalMaintenance(item, currentOdo = 0, now = new Date()) {
  if (!item.enabled) {
    return { status: 'off', severity: 0, pct: 0, kmLeft: null, daysLeft: null, nextKm: null, nextDate: null, summary: 'Đang tạm tắt' };
  }

  let kmLeft = null;
  let nextKm = null;
  let pctKm = 0;
  let stKm = 'ok';

  if (item.intervalKm && item.intervalKm > 0) {
    const baseKm = Number.isFinite(+item.lastKm) ? +item.lastKm : 0;
    nextKm = baseKm + item.intervalKm;
    kmLeft = nextKm - currentOdo;
    pctKm = Math.max(0, Math.min(100, ((currentOdo - baseKm) / item.intervalKm) * 100));
    const warnKm = item.warnKm ?? Math.max(100, Math.round(item.intervalKm * 0.12));
    if (kmLeft <= 0) stKm = 'over';
    else if (kmLeft <= warnKm) stKm = 'soon';
  }

  let daysLeft = null;
  let nextDate = null;
  let pctDays = 0;
  let stDays = 'ok';

  if (item.dueDateOverride) {
    nextDate = new Date(item.dueDateOverride);
    daysLeft = daysBetween(now, nextDate);
    const totalDays = item.intervalDays || 365;
    pctDays = Math.max(0, Math.min(100, ((totalDays - daysLeft) / totalDays) * 100));
    const warnDays = item.warnDays ?? 15;
    if (daysLeft <= 0) stDays = 'over';
    else if (daysLeft <= warnDays) stDays = 'soon';
  } else if (item.intervalDays && item.intervalDays > 0) {
    const baseDate = item.lastDate ? new Date(item.lastDate) : now;
    nextDate = addDays(baseDate, item.intervalDays);
    daysLeft = daysBetween(now, nextDate);
    pctDays = Math.max(0, Math.min(100, ((item.intervalDays - daysLeft) / item.intervalDays) * 100));
    const warnDays = item.warnDays ?? Math.max(3, Math.round(item.intervalDays * 0.12));
    if (daysLeft <= 0) stDays = 'over';
    else if (daysLeft <= warnDays) stDays = 'soon';
  }

  const rank = { ok: 1, soon: 2, over: 3 };
  const status = rank[stKm] >= rank[stDays] ? stKm : stDays;
  const pct = Math.max(pctKm, pctDays);

  let summary = '';
  if (status === 'over') {
    const parts = [];
    if (kmLeft !== null && kmLeft <= 0) parts.push(`Quá ${fmtKm(Math.abs(kmLeft))}`);
    if (daysLeft !== null && daysLeft <= 0) parts.push(daysLeft === 0 ? 'Đến hạn hôm nay' : `Quá ${fmtDays(Math.abs(daysLeft))}`);
    summary = parts.join(' · ') || 'Đã đến hạn';
  } else {
    const parts = [];
    if (kmLeft !== null) parts.push(`Còn ${fmtKm(kmLeft)}`);
    if (daysLeft !== null) parts.push(`Còn ${fmtDays(daysLeft)}`);
    summary = parts.join(' hoặc ') || 'Ổn định';
  }

  return {
    status,
    severity: rank[status],
    pct: Math.round(pct),
    kmLeft,
    daysLeft,
    nextKm,
    nextDate,
    summary,
  };
}

/**
 * Tính mức tiêu hao nhiên liệu (km/lít, lít/100km, VNĐ/km) dựa trên các lần đổ đầy bình.
 * Nếu có các lần đổ lẻ ở giữa 2 lần đổ đầy bình, hệ thống cộng dồn số lít & tiền để tính chuẩn xác!
 */
export function calcFuelMetrics(fuelLogs, vehicle) {
  const sorted = [...fuelLogs].sort((a, b) => (a.odo || 0) - (b.odo || 0) || new Date(a.date) - new Date(b.date));
  const segments = [];
  let anchor = null;
  let accLiters = 0;
  let accAmount = 0;

  for (const log of sorted) {
    if (!Number.isFinite(+log.odo) || !Number.isFinite(+log.liters) || log.liters <= 0) continue;
    if (!anchor) {
      if (log.fullTank) anchor = log;
      continue;
    }
    accLiters += log.liters;
    accAmount += log.amount || 0;
    if (log.fullTank) {
      const dist = log.odo - anchor.odo;
      if (dist > 5 && accLiters > 0) {
        const kmPerL = dist / accLiters;
        const lPer100 = (accLiters / dist) * 100;
        const vndPerKm = accAmount / dist;
        if (kmPerL >= 8 && kmPerL <= 130) {
          segments.push({
            date: log.date,
            odo: log.odo,
            dist,
            liters: accLiters,
            amount: accAmount,
            kmPerL,
            lPer100,
            vndPerKm,
          });
        }
      }
      anchor = log;
      accLiters = 0;
      accAmount = 0;
    }
  }

  const totalDist = segments.reduce((s, x) => s + x.dist, 0);
  const totalSegLiters = segments.reduce((s, x) => s + x.liters, 0);
  const totalSegAmount = segments.reduce((s, x) => s + x.amount, 0);
  const avgKmPerL = totalDist > 0 ? totalDist / totalSegLiters : null;
  const avgLPer100 = avgKmPerL ? 100 / avgKmPerL : null;
  const avgVndPerKm = totalDist > 0 ? totalSegAmount / totalDist : null;

  // Ước lượng quãng đường còn lại từ lần đổ gần nhất
  let estRangeKm = null;
  const lastLog = sorted[sorted.length - 1];
  if (avgKmPerL && vehicle?.tankSize && lastLog && Number.isFinite(+vehicle.currentOdo)) {
    const startFuelL = lastLog.fullTank ? vehicle.tankSize : Math.min(vehicle.tankSize, lastLog.liters || 0);
    const drivenSince = Math.max(0, vehicle.currentOdo - (lastLog.odo || vehicle.currentOdo));
    const estTotal = startFuelL * avgKmPerL;
    estRangeKm = Math.max(0, Math.round(estTotal - drivenSince));
  }

  return { segments, avgKmPerL, avgLPer100, avgVndPerKm, estRangeKm };
}

/**
 * Tạo file lịch chuẩn iCalendar (.ics) để bấm 1 chạm thêm thẳng vào Apple Calendar trên iPhone.
 * Khi đến ngày giờ đó, iOS tự rung & báo màn hình khóa 100% không cần server.
 */
export function buildIcsReminder({ title, description = '', dueDate, repeatDays = null }) {
  const target = startOfDay(dueDate || addDays(new Date(), 30));
  const pad = (n) => String(n).padStart(2, '0');
  const dt = (d, hh = 9) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(hh)}0000`;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  const rrule = repeatDays && repeatDays >= 7 && repeatDays <= 365
    ? (repeatDays === 30 ? 'RRULE:FREQ=MONTHLY' : repeatDays === 365 ? 'RRULE:FREQ=YEARLY' : `RRULE:FREQ=DAILY;INTERVAL=${repeatDays}`)
    : null;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MotoCare//VN//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:motocare-${Date.now()}@local`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${dt(target, 9)}`,
    `DTEND:${dt(target, 10)}`,
    `SUMMARY:${esc(title)}`,
    `DESCRIPTION:${esc(description || `Nhắc lịch chăm sóc xe từ MotoCare (Hạn: ${fmtDate(target)})`)}`,
    ...(rrule ? [rrule] : []),
    'BEGIN:VALARM',
    'TRIGGER:-PT30M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(title)}`,
    'END:VALARM',
    'BEGIN:VALARM',
    'TRIGGER:-P1D',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(`Ngày mai: ${title}`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
}
