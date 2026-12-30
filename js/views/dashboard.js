// MotoCare – Màn hình chính (Dashboard): Thẻ xe & ODO, Giá xăng Hà Nội, Cảnh báo bảo dưỡng, Thống kê nhanh
import { h, clear, fmtKm, fmtMoney, fmtNum, fmtDate, monthKey, sum, isIOS, isStandalone, bindIntInput } from '../utils.js';
import { icon, bikeSvg } from '../icons.js';
import { BIKE_TYPES } from '../presets.js';
import { getBlobUrl, putOne, getMeta, setMeta } from '../db.js';
import { loadFuelPrices } from '../fuel-prices.js';
import { evalMaintenance } from '../maint-calc.js';
import { openSheet, toast, attachScrollHeader } from '../ui.js';
import { openOdoScanner } from '../ocr.js';
import { getNotifyPermission, requestNotifyPermission, checkAndNotifyMaintenance } from '../notify.js';

export async function renderDashboard(container, ctx) {
  const { vehicle, vehicles, fuelLogs, maintItems, maintLogs, expenses, fuelPrices, navigate, reload, openQuickFuel } = ctx;
  clear(container);

  const curMonth = monthKey(new Date());
  const monthFuel = sum(fuelLogs.filter((f) => monthKey(f.date) === curMonth), (f) => f.amount);
  const monthMaint = sum(maintLogs.filter((m) => monthKey(m.date) === curMonth), (m) => m.cost)
    + sum(expenses.filter((e) => monthKey(e.date) === curMonth), (e) => e.amount);
  const monthFuelLogs = fuelLogs.filter((f) => monthKey(f.date) === curMonth && Number.isFinite(+f.odo)).sort((a, b) => a.odo - b.odo);
  const monthKm = monthFuelLogs.length >= 2
    ? monthFuelLogs[monthFuelLogs.length - 1].odo - monthFuelLogs[0].odo
    : Math.max(0, (vehicle.currentOdo || 0) - (vehicle.initialOdo || 0));

  const evaluated = maintItems
    .filter((m) => m.enabled)
    .map((m) => ({ item: m, ev: evalMaintenance(m, vehicle.currentOdo || 0) }))
    .sort((a, b) =>
      b.ev.severity - a.ev.severity
      || b.ev.pct - a.ev.pct
      || (a.ev.kmLeft ?? 999999) - (b.ev.kmLeft ?? 999999)
      || (a.ev.daysLeft ?? 999999) - (b.ev.daysLeft ?? 999999));

  const topAlerts = evaluated.slice(0, 4);
  const photoUrl = vehicle.photoBlobId ? await getBlobUrl(vehicle.photoBlobId) : null;
  const typeLabel = BIKE_TYPES.find((t) => t.id === vehicle.type)?.label || 'Xe máy';
  const region = vehicle.region || 1;

  // Cập nhật ODO nhanh (gõ tay hoặc quét camera)
  const openUpdateOdo = (autoScan = false) => {
    const odoInput = h('input', {
      type: 'text',
      value: String(vehicle.currentOdo || 0),
      placeholder: 'Nhập số công-tơ-mét hiện tại',
    });
    const getOdo = bindIntInput(odoInput);

    const doScan = async () => {
      const scanned = await openOdoScanner({ currentOdo: vehicle.currentOdo || 0 });
      if (scanned) {
        odoInput.value = String(scanned);
        odoInput.dispatchEvent(new Event('input'));
      }
    };

    const { close } = openSheet({
      title: 'Cập nhật số ODO',
      right: h('button.text-btn.bold', {
        type: 'button',
        onclick: async () => {
          const val = getOdo();
          if (!Number.isFinite(val) || val < 0) { toast('Số km không hợp lệ', 'warn'); return; }
          if (val < (vehicle.currentOdo || 0)) {
            toast('Lưu ý: Số ODO mới nhỏ hơn số cũ', 'warn');
          }
          const updated = await putOne('vehicles', { ...vehicle, currentOdo: val });
          close();
          toast(`Đã cập nhật ODO: ${fmtKm(val)}`, 'success');
          await checkAndNotifyMaintenance(updated, maintItems, { force: true });
          reload();
        },
      }, 'Lưu'),
      body: () => h('div',
        h('div.form-group',
          h('div.field.big',
            h('label', 'ODO'),
            odoInput,
            h('span.suffix', 'km'),
          ),
        ),
        h('div.btn-row',
          h('button.btn.secondary', { type: 'button', onclick: doScan }, icon('camera'), 'Quét đồng hồ ODO'),
        ),
        h('p.hint.mt-12', 'Mẹo cho iPhone 15 Pro Max: Bạn cũng có thể chạm giữ vào ô số phía trên → chọn "Quét văn bản" của Apple để đọc cực nhanh.'),
      ),
    });

    if (autoScan) setTimeout(doScan, 220);
  };

  // Thẻ bảng giá xăng Hà Nội (Vùng 1)
  const renderPriceGrid = (data) => {
    const prods = (data?.products || []).slice(0, 3);
    const regionLabel = region === 2 ? 'Vùng 2' : 'Hà Nội · Vùng 1';
    const refreshBtn = h('button.text-btn', {
      type: 'button',
      style: { fontSize: '13px', padding: '0 0 0 8px' },
      onclick: async () => {
        refreshBtn.disabled = true;
        const { data: fresh, fromNetwork } = await loadFuelPrices({ forceRefresh: true });
        refreshBtn.disabled = false;
        toast(fromNetwork ? 'Đã cập nhật bảng giá xăng mới nhất' : 'Đang dùng bảng giá lưu đệm (Offline)', fromNetwork ? 'success' : 'warn');
        if (fresh) {
          ctx.setFuelPrices(fresh);
          const next = renderPriceGrid(fresh);
          card.replaceWith(next);
        }
      },
    }, icon('refresh', ''));

    const card = h('div.card.price-card',
      h('div.price-head',
        h('div.ph-title', icon('fuel'), `Giá xăng ${regionLabel}`),
        h('div.ph-meta', { style: { display: 'flex', alignItems: 'center' } },
          h('span', data?.effectiveText ? `Kỳ ${data.effectiveText}` : (data?.updatedAt ? fmtDate(data.updatedAt) : 'Petrolimex')),
          refreshBtn,
        ),
      ),
      h('div.price-grid',
        ...prods.map((p) => {
          const price = region === 2 && p.zone2 ? p.zone2 : p.zone1;
          const chg = p.change || 0;
          const chgClass = chg > 0 ? 'chg-up' : chg < 0 ? 'chg-down' : 'chg-flat';
          const chgText = chg > 0 ? `▲ +${fmtNum(chg)}đ` : chg < 0 ? `▼ ${fmtNum(chg)}đ` : '— Giữ nguyên';
          const isFav = p.id === (vehicle.defaultFuelId || 'e10_95iii');
          return h(`div.price-item${isFav ? '.fav' : ''}`,
            h('div.pi-name', p.short || p.name),
            h('div.pi-val.num', `${fmtNum(price)}đ`),
            h(`div.pi-chg.${chgClass}`, chgText),
          );
        }),
      ),
    );
    return card;
  };

  // Vòng tròn tiến độ SVG cho mỗi mục bảo dưỡng
  const ringIcon = (ev, icName) => {
    const r = 17;
    const C = 2 * Math.PI * r;
    const dash = ((ev.pct || 0) / 100) * C;
    return h('div.ring',
      h('div', { html: `<svg class="r" viewBox="0 0 40 40"><circle cx="20" cy="20" r="${r}" fill="none" stroke="var(--card-2)" stroke-width="3.2"/><circle cx="20" cy="20" r="${r}" fill="none" stroke="var(--st)" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="${dash.toFixed(1)} ${C.toFixed(1)}"/></svg>` }),
      icon(icName || 'wrench', 'ri'),
    );
  };

  // Banner hướng dẫn cài PWA trên iOS hoặc bật thông báo (tự ẩn khi bấm đóng)
  const dismissIosTip = await getMeta('dismissIosTip', false);
  let helperBanner = null;
  if (isIOS() && !isStandalone() && !dismissIosTip) {
    helperBanner = h('div.banner.mt-12',
      h('div.b-ic', icon('share')),
      h('div',
        h('div.b-title', 'Cài MotoCare ra màn hình chính iPhone'),
        h('div.b-text', 'Trong Safari, bấm nút Chia sẻ (ô vuông mũi tên lên) → chọn "Thêm vào MH chính" để dùng toàn màn hình, chạy offline và nhận thông báo.'),
        h('div.b-actions',
          h('button.btn.small.gray', { type: 'button', onclick: async () => { await setMeta('dismissIosTip', true); helperBanner.remove(); } }, 'Đã hiểu'),
        ),
      ),
    );
  } else if (getNotifyPermission() === 'default' && isStandalone()) {
    helperBanner = h('div.banner.mt-12',
      h('div.b-ic', icon('bell')),
      h('div',
        h('div.b-title', 'Bật thông báo nhắc thay nhớt'),
        h('div.b-text', 'Cho phép MotoCare gửi thông báo trực tiếp lên iPhone khi ODO sắp đến mốc bảo dưỡng.'),
        h('div.b-actions',
          h('button.btn.small', {
            type: 'button',
            onclick: async () => {
              const p = await requestNotifyPermission();
              if (p === 'granted') {
                toast('Đã bật thông báo nhắc bảo dưỡng!', 'success');
                helperBanner.remove();
              } else {
                toast('Bạn có thể bật lại trong Cài đặt iPhone', 'warn');
              }
            },
          }, 'Bật ngay'),
        ),
      ),
    );
  }

  // Nút chuyển xe nếu có từ 2 xe trở lên
  const switchBikeBtn = vehicles.length > 1
    ? h('button.text-btn', {
        type: 'button',
        style: { fontSize: '15px' },
        onclick: () => navigate('settings'),
      }, `${vehicles.length} xe`)
    : null;

  const topbar = h('div.topbar',
    h('div.tb-left', switchBikeBtn),
    h('div.small-title', vehicle.name),
    h('div.tb-right',
      h('button.icon-btn', { type: 'button', 'aria-label': 'Cài đặt', onclick: () => navigate('settings') }, icon('settings')),
    ),
  );

  const hero = h('div.hero', { style: { '--bike-color': vehicle.color || 'var(--accent)' } },
    photoUrl ? h('img.hero-photo', { src: photoUrl, alt: vehicle.name }) : bikeSvg(vehicle.type, 'hero-bike'),
    h('div.hero-top',
      vehicle.plate ? h('span.plate', vehicle.plate) : h('span.pill', typeLabel),
      vehicle.plate ? h('span.pill', typeLabel) : null,
    ),
    h('div.bike-name', vehicle.name),
    h('div.bike-sub', [vehicle.colorName, vehicle.purchaseDate ? `Mua ${fmtDate(vehicle.purchaseDate)}` : null].filter(Boolean).join(' · ')),
    h('div.odo',
      h('div',
        h('div.odo-label', 'Công-tơ-mét (ODO)'),
        h('div.odo-value.num', fmtNum(vehicle.currentOdo || 0), h('small', 'km')),
      ),
      h('button.odo-btn', { type: 'button', onclick: () => openUpdateOdo(false) }, icon('edit'), 'Cập nhật'),
    ),
  );

  const quickBar = h('div.quick',
    h('button.primary', { type: 'button', onclick: () => openQuickFuel() }, h('div.q-ic', icon('fuel')), 'Đổ xăng'),
    h('button', { type: 'button', onclick: () => navigate('maintenance') }, h('div.q-ic', icon('wrench')), 'Bảo dưỡng'),
    h('button', { type: 'button', onclick: () => navigate('vault') }, h('div.q-ic', icon('shield')), 'Giấy tờ'),
    h('button', { type: 'button', onclick: () => openUpdateOdo(true) }, h('div.q-ic', icon('camera')), 'Quét ODO'),
  );

  const alertsSection = h('div.section',
    h('div.section-head',
      h('h2', 'Nhắc nhở bảo dưỡng'),
      h('button.text-btn', { type: 'button', onclick: () => navigate('maintenance') }, 'Tất cả'),
    ),
    topAlerts.length
      ? h('div.list.alert-list',
          ...topAlerts.map(({ item, ev }) => h(`button.row.tap.st-${ev.status}`, {
            type: 'button',
            onclick: () => navigate('maintenance'),
          },
            ringIcon(ev, item.icon),
            h('div.row-main',
              h('div.row-title', item.name),
              h('div.row-sub', ev.summary),
            ),
            h('span.pill', ev.status === 'over' ? 'Quá hạn' : ev.status === 'soon' ? 'Sắp tới' : `${ev.pct}%`),
            icon('chevRight', 'chev'),
          )),
        )
      : h('div.card.empty', icon('checkCircle'), h('b', 'Xe đang ở trạng thái tốt'), h('p', 'Chưa có hạng mục nào sắp đến hạn.')),
  );

  const statsSection = h('div.section',
    h('div.section-head',
      h('h2', 'Tháng này'),
      h('button.text-btn', { type: 'button', onclick: () => navigate('finance') }, 'Chi tiết'),
    ),
    h('div.stat-grid',
      h('div.stat',
        h('div.s-label', icon('fuel'), 'Tiền xăng'),
        h('div.s-val.num', fmtMoney(monthFuel)),
        h('div.s-sub', `${fuelLogs.filter((f) => monthKey(f.date) === curMonth).length} lần đổ`),
      ),
      h('div.stat',
        h('div.s-label', icon('wrench'), 'Bảo dưỡng & khác'),
        h('div.s-val.num', fmtMoney(monthMaint)),
        h('div.s-sub', `Tổng tháng: ${fmtMoney(monthFuel + monthMaint)}`),
      ),
      h('div.stat.wide',
        h('div.s-label', icon('gauge'), 'Quãng đường theo dõi'),
        h('div.s-val.num', fmtNum(monthKm), h('small', 'km')),
        h('div.s-sub', `Tổng cộng từ lúc mua xe: ${fmtKm(Math.max(0, (vehicle.currentOdo || 0) - (vehicle.initialOdo || 0)))}`),
      ),
    ),
  );

  const screen = h('section.screen',
    topbar,
    h('h1.large-title', 'Tổng quan'),
    hero,
    quickBar,
    helperBanner,
    h('div.section', renderPriceGrid(fuelPrices)),
    alertsSection,
    statsSection,
  );

  container.appendChild(screen);
  return attachScrollHeader(topbar);
}
