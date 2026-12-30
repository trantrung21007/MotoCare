// MotoCare – Nhật ký Đổ xăng, Quét ODO & Theo dõi hao xăng
import {
  h, clear, bindIntInput, fmtMoney, fmtNum, fmt1, fmt2, fmtKm,
  fmtDateRel, fmtTime, toDateTimeInput, fromDateTimeInput, monthKey, monthLabel, sum,
} from '../utils.js';
import { icon } from '../icons.js';
import { putOne, deleteOne } from '../db.js';
import { getFuelPriceFor } from '../fuel-prices.js';
import { calcFuelMetrics } from '../maint-calc.js';
import { openSheet, confirmDialog, toast, attachScrollHeader, svgBarChart, svgLineChart } from '../ui.js';
import { openOdoScanner } from '../ocr.js';
import { checkAndNotifyMaintenance } from '../notify.js';

/** Mở sheet ghi nhanh đổ xăng (dùng chung từ cả Dashboard và Tab Xăng) */
export function openFuelSheet({ vehicle, fuelPrices, maintItems, existing = null, onSaved }) {
  const products = fuelPrices?.products || [];
  const region = vehicle.region || 1;
  let fuelId = existing?.fuelId || vehicle.defaultFuelId || products[0]?.id || 'e10_95iii';
  const initialPrice = existing?.unitPrice || getFuelPriceFor(fuelPrices, fuelId, region).price;

  const state = {
    amount: existing?.amount || NaN,
    unitPrice: initialPrice,
    odo: existing?.odo ?? (vehicle.currentOdo || 0),
    dateStr: toDateTimeInput(existing ? new Date(existing.date) : new Date()),
    fullTank: existing ? !!existing.fullTank : true,
    station: existing?.station || '',
    note: existing?.note || '',
  };

  const amountInput = h('input.ad-val', {
    type: 'text',
    placeholder: '50.000',
    value: Number.isFinite(state.amount) ? String(Math.round(state.amount)) : '',
  });
  const getAmount = bindIntInput(amountInput, (v) => { state.amount = v; refreshCalc(); });

  const priceInput = h('input', {
    type: 'text',
    value: String(Math.round(state.unitPrice)),
  });
  const getPrice = bindIntInput(priceInput, (v) => { state.unitPrice = v; refreshCalc(); });

  const odoInput = h('input', {
    type: 'text',
    placeholder: String(vehicle.currentOdo || 0),
    value: state.odo ? String(state.odo) : '',
  });
  const getOdo = bindIntInput(odoInput, (v) => { state.odo = v; });

  const litersEl = h('div.cb-val.num', '0,00 L');
  const priceDispEl = h('div.cb-val.num', `${fmtNum(state.unitPrice)}đ`);
  const timeDispEl = h('div.cb-val.num', fmtTime(new Date(state.dateStr)));
  const subSummary = h('div.ad-sub', 'Nhập số tiền đổ xăng (app tự ghi giờ & tính số lít)');

  function refreshCalc() {
    const amt = getAmount();
    const pr = getPrice();
    const l = Number.isFinite(amt) && Number.isFinite(pr) && pr > 0 ? amt / pr : 0;
    litersEl.textContent = `${fmt2(l)} L`;
    priceDispEl.textContent = Number.isFinite(pr) ? `${fmtNum(pr)}đ` : '–';
    if (l > 0) {
      subSummary.innerHTML = '';
      subSummary.append('Ước tính ', h('b', `${fmt2(l)} lít`), ' với giá ', h('b', `${fmtNum(pr)}đ/L`));
    } else {
      subSummary.textContent = 'Nhập số tiền đổ xăng (app tự ghi giờ & tính số lít)';
    }
  }

  const fuelSelect = h('select', {
    value: fuelId,
    onchange: (e) => {
      fuelId = e.target.value;
      const { price } = getFuelPriceFor(fuelPrices, fuelId, region);
      state.unitPrice = price;
      priceInput.value = String(price);
      priceInput.dispatchEvent(new Event('input'));
      refreshCalc();
    },
  }, ...products.map((p) => h('option', { value: p.id }, p.short || p.name)));

  const dateInput = h('input', {
    type: 'datetime-local',
    value: state.dateStr,
    onchange: (e) => {
      state.dateStr = e.target.value;
      if (state.dateStr) timeDispEl.textContent = fmtTime(new Date(state.dateStr));
    },
  });

  const presets = [30000, 50000, 70000, 80000, 100000];
  const presetRow = h('div.chips', { style: { marginBottom: '12px' } },
    ...presets.map((amt) => h('button.chip', {
      type: 'button',
      onclick: () => {
        amountInput.value = String(amt);
        amountInput.dispatchEvent(new Event('input'));
        refreshCalc();
      },
    }, `${amt / 1000}k`)),
  );

  const doScanOdo = async () => {
    const scanned = await openOdoScanner({ currentOdo: vehicle.currentOdo || 0 });
    if (scanned) {
      odoInput.value = String(scanned);
      odoInput.dispatchEvent(new Event('input'));
    }
  };

  const { close } = openSheet({
    title: existing ? 'Sửa lần đổ xăng' : 'Ghi đổ xăng nhanh',
    right: h('button.text-btn.bold', {
      type: 'button',
      onclick: async () => {
        const amt = getAmount();
        const pr = getPrice();
        const odo = getOdo();
        if (!Number.isFinite(amt) || amt <= 0) { toast('Bạn hãy nhập số tiền đổ xăng nhé', 'warn'); amountInput.focus(); return; }
        if (!Number.isFinite(pr) || pr <= 0) { toast('Đơn giá xăng chưa hợp lệ', 'warn'); return; }
        const liters = amt / pr;
        const prod = products.find((p) => p.id === fuelId);
        const rec = {
          ...(existing || {}),
          vehicleId: vehicle.id,
          date: fromDateTimeInput(state.dateStr) || new Date().toISOString(),
          amount: amt,
          unitPrice: pr,
          liters,
          odo: Number.isFinite(odo) ? odo : vehicle.currentOdo || 0,
          fuelId,
          fuelName: prod?.short || prod?.name || 'Xăng RON 95',
          fullTank: state.fullTank,
          station: state.station.trim(),
          note: state.note.trim(),
        };
        await putOne('fuelLogs', rec);

        let updatedVehicle = vehicle;
        if (Number.isFinite(odo) && odo > (vehicle.currentOdo || 0)) {
          updatedVehicle = await putOne('vehicles', { ...vehicle, currentOdo: odo, defaultFuelId: fuelId });
        } else if (fuelId !== vehicle.defaultFuelId) {
          updatedVehicle = await putOne('vehicles', { ...vehicle, defaultFuelId: fuelId });
        }

        close();
        toast(existing ? 'Đã cập nhật lịch sử đổ xăng' : `Đã lưu ${fmtMoney(amt)} (${fmt2(liters)} L)`, 'success');
        if (maintItems) await checkAndNotifyMaintenance(updatedVehicle, maintItems, { force: true });
        onSaved && onSaved();
      },
    }, 'Lưu'),
    body: () => h('div',
      h('div.amount-display',
        h('div.small.muted', 'Số tiền đổ xăng (VNĐ)'),
        amountInput,
        subSummary,
      ),
      presetRow,
      h('div.calc-box',
        h('div', h('div.cb-label', 'Số lít'), litersEl),
        h('div', h('div.cb-label', 'Đơn giá/L'), priceDispEl),
        h('div', h('div.cb-label', 'Giờ đổ'), timeDispEl),
      ),

      h('div.form-label-top', 'Số công-tơ-mét (ODO)'),
      h('div.form-group',
        h('div.field',
          h('label', 'Số km hiện tại'),
          odoInput,
          h('span.suffix', 'km'),
          h('button.field-btn', { type: 'button', 'aria-label': 'Quét ODO bằng camera', title: 'Quét đồng hồ ODO', onclick: doScanOdo }, icon('camera')),
        ),
        h('div.field',
          h('label', 'Đổ đầy bình'),
          h('div', { style: { flex: 1, display: 'flex', justifyContent: 'flex-end' } },
            h('label.switch',
              h('input', { type: 'checkbox', checked: state.fullTank, onchange: (e) => { state.fullTank = e.target.checked; } }),
              h('span'),
            ),
          ),
        ),
      ),
      h('p.hint', 'Bật "Đổ đầy bình" và nhập đúng ODO giúp app tự tính chính xác mức tiêu hao (km/lít & lít/100km).'),

      h('div.form-label-top', 'Loại xăng & thời gian (tự động)'),
      h('div.form-group',
        h('div.field', h('label', 'Loại xăng'), fuelSelect),
        h('div.field', h('label', 'Đơn giá (tự lấy)'), priceInput, h('span.suffix', 'đ/L')),
        h('div.field', h('label', 'Thời gian'), dateInput),
        h('div.field', h('label', 'Cây xăng'), h('input', { type: 'text', placeholder: 'VD: Petrolimex Giải Phóng', value: state.station, oninput: (e) => { state.station = e.target.value; } })),
        h('div.field', h('label', 'Ghi chú'), h('input', { type: 'text', placeholder: 'Tùy chọn', value: state.note, oninput: (e) => { state.note = e.target.value; } })),
      ),

      existing ? h('button.btn.danger.mt-12', {
        type: 'button',
        onclick: async () => {
          const ok = await confirmDialog({ title: 'Xóa lần đổ xăng này?', message: 'Thao tác không thể hoàn tác.', confirmText: 'Xóa', destructive: true });
          if (!ok) return;
          await deleteOne('fuelLogs', existing.id);
          close();
          toast('Đã xóa bản ghi đổ xăng', 'success');
          onSaved && onSaved();
        },
      }, icon('trash'), 'Xóa bản ghi') : null,
    ),
  });

  refreshCalc();
  setTimeout(() => { if (!existing) amountInput.focus(); }, 250);
}

export function renderFuel(container, ctx) {
  const { vehicle, fuelLogs, fuelPrices, maintItems, reload } = ctx;
  clear(container);

  const sorted = [...fuelLogs].sort((a, b) => new Date(b.date) - new Date(a.date));
  const metrics = calcFuelMetrics(fuelLogs, vehicle);
  const totalSpent = sum(fuelLogs, (f) => f.amount);
  const totalLiters = sum(fuelLogs, (f) => f.liters);

  // Dữ liệu biểu đồ chi tiêu 6 tháng gần nhất
  const now = new Date();
  const months6 = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const k = monthKey(d);
    months6.push({
      key: k,
      label: monthLabel(k),
      value: sum(fuelLogs.filter((f) => monthKey(f.date) === k), (f) => f.amount),
    });
  }

  const openAdd = () => openFuelSheet({ vehicle, fuelPrices, maintItems, onSaved: reload });
  const openEdit = (log) => openFuelSheet({ vehicle, fuelPrices, maintItems, existing: log, onSaved: reload });

  const topbar = h('div.topbar',
    h('div.tb-left'),
    h('div.small-title', 'Đổ xăng'),
    h('div.tb-right',
      h('button.icon-btn', { type: 'button', 'aria-label': 'Thêm lần đổ xăng', onclick: openAdd }, icon('plus')),
    ),
  );

  // Gom lịch sử theo tháng
  const groups = new Map();
  for (const log of sorted) {
    const k = monthKey(log.date);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(log);
  }

  const historyNodes = [];
  if (!sorted.length) {
    historyNodes.push(h('div.card.empty.mt-12',
      icon('fuel'),
      h('b', 'Chưa có lần đổ xăng nào'),
      h('p', 'Bấm nút "Ghi đổ xăng" — chỉ cần nhập số tiền & ODO, app tự lấy giá xăng Hà Nội mới nhất và tính số lít.'),
      h('button.btn', { type: 'button', style: { maxWidth: '220px', margin: '0 auto' }, onclick: openAdd }, icon('plus'), 'Ghi lần đổ đầu tiên'),
    ));
  } else {
    for (const [mKey, logs] of groups.entries()) {
      const mSum = sum(logs, (x) => x.amount);
      historyNodes.push(
        h('div.log-group-title', h('span', `Tháng ${mKey.slice(5)}/${mKey.slice(0, 4)}`), h('span.num', fmtMoney(mSum))),
        h('div.list',
          ...logs.map((log) => h('button.row.with-icon.log-item.tap', { type: 'button', onclick: () => openEdit(log) },
            h('div.row-icon.c-orange', icon('fuel')),
            h('div.row-main',
              h('div.row-title',
                h('span.num', fmtMoney(log.amount)),
                log.fullTank ? h('span.tag', 'Đầy bình') : null,
              ),
              h('div.row-sub', [
                fmtDateRel(log.date),
                `${fmt2(log.liters)} L`,
                Number.isFinite(+log.odo) ? fmtKm(log.odo) : null,
              ].filter(Boolean).join(' · ')),
            ),
            h('div.row-value.small.num', `${fmtNum(log.unitPrice)}đ/L`),
            icon('chevRight', 'chev'),
          )),
        ),
      );
    }
  }

  const screen = h('section.screen',
    topbar,
    h('h1.large-title', 'Đổ xăng'),
    h('div.stat-grid',
      h('div.stat',
        h('div.s-label', icon('gauge'), 'Tiêu hao TB'),
        h('div.s-val.num', metrics.avgKmPerL ? `${fmt1(metrics.avgKmPerL)}` : '–', metrics.avgKmPerL ? h('small', 'km/L') : null),
        h('div.s-sub', metrics.avgLPer100 ? `${fmt2(metrics.avgLPer100)} L/100km` : 'Cần ≥ 2 lần đổ đầy bình'),
      ),
      h('div.stat',
        h('div.s-label', icon('tag'), 'Chi phí / km'),
        h('div.s-val.num', metrics.avgVndPerKm ? `${fmtNum(metrics.avgVndPerKm)}` : '–', metrics.avgVndPerKm ? h('small', 'đ/km') : null),
        h('div.s-sub', metrics.estRangeKm !== null ? `Còn ước tính ~${fmtKm(metrics.estRangeKm)}` : `Tổng: ${fmt1(totalLiters)} L`),
      ),
      h('div.stat.wide',
        h('div.s-label', icon('fuel'), 'Tổng tiền xăng đã ghi'),
        h('div.s-val.num', fmtMoney(totalSpent)),
        h('div.s-sub', `${sorted.length} lần đổ · ${fmt1(totalLiters)} lít`),
      ),
    ),

    metrics.segments.length >= 2 ? h('div.section',
      h('div.section-head', h('h3', 'Xu hướng tiêu hao (km/lít)')),
      h('div.card.pad',
        svgLineChart(
          metrics.segments.slice(-8).map((s) => ({ label: s.date.slice(8, 10) + '/' + s.date.slice(5, 7), value: s.kmPerL })),
          { unit: '' },
        ),
      ),
    ) : null,

    sorted.length ? h('div.section',
      h('div.section-head', h('h3', 'Tiền xăng 6 tháng gần đây')),
      h('div.card.pad', svgBarChart(months6)),
    ) : null,

    h('div.section',
      h('div.section-head', h('h2', 'Lịch sử đổ xăng')),
      ...historyNodes,
    ),
    h('button.fab', { type: 'button', 'aria-label': 'Ghi đổ xăng mới', onclick: openAdd }, icon('plus')),
  );

  container.appendChild(screen);
  return attachScrollHeader(topbar);
}
