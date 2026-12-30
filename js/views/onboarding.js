// MotoCare – Màn hình thiết lập lần đầu (bắt buộc nhập thông tin xe trước khi vào trang chính)
import { h, clear, bindIntInput, toDateInput, fromDateInput, fmtKm, fmtDays } from '../utils.js';
import { icon, bikeSvg } from '../icons.js';
import { BIKE_TYPES, BIKE_BRANDS, BIKE_COLORS, SAMPLE_FUTURE, buildDefaultMaintenance } from '../presets.js';
import { putOne, putMany, setMeta, saveFileBlob, hashPin } from '../db.js';
import { toast, openPinScreen } from '../ui.js';

export function renderOnboarding(container, { onComplete }) {
  let step = 1; // 1: Chào mừng & Bảo mật | 2: Thêm thông tin xe | 3: Xem lịch bảo dưỡng khởi tạo
  const draft = {
    ownerName: '',
    pin: '',
    pinScope: 'vault', // 'vault' | 'app'
    type: 'underbone',
    brand: 'Honda',
    name: '',
    color: BIKE_COLORS[3].hex,
    colorName: BIKE_COLORS[3].name,
    plate: '',
    purchaseDate: toDateInput(new Date()),
    initialOdo: 0,
    tankSize: 4.6,
    defaultFuelId: 'e10_95iii',
    region: 1,
    vin: '',
    engineNo: '',
    dealer: '',
    warrantyMonths: 36,
    photoFile: null,
    photoPreviewUrl: null,
    maintItems: null,
  };

  function draw() {
    clear(container);
    const screen = h('section.screen.no-tabbar');
    const stepsBar = h('div.ob-steps',
      ...[1, 2, 3].map((i) => h(`i${i === step ? '.on' : ''}`)),
    );

    if (step === 1) renderStep1(screen, stepsBar);
    else if (step === 2) renderStep2(screen, stepsBar);
    else renderStep3(screen, stepsBar);

    container.appendChild(screen);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function renderStep1(screen, stepsBar) {
    const ownerInput = h('input', {
      type: 'text',
      placeholder: 'VD: Trần Thái Trung',
      value: draft.ownerName,
      oninput: (e) => { draft.ownerName = e.target.value; },
    });

    const pinStatus = h('div.row-value', draft.pin ? 'Đã đặt (4 số)' : 'Chưa đặt');

    const pickPin = () => {
      let firstPin = '';
      openPinScreen({
        title: 'Đặt mã PIN (4 số)',
        subtitle: 'Dùng để bảo vệ Két giấy tờ xe trên máy',
        cancelText: 'Hủy',
        onComplete: (entered, ctrl) => {
          if (!firstPin) {
            firstPin = entered;
            ctrl.reset('Nhập lại mã PIN', 'Xác nhận lại 4 chữ số vừa đặt');
            return false;
          }
          if (entered !== firstPin) {
            firstPin = '';
            ctrl.reset('Đặt mã PIN (4 số)', 'Hai lần nhập không khớp, thử lại');
            return false;
          }
          draft.pin = entered;
          toast('Đã đặt mã PIN bảo mật', 'success');
          draw();
          return true;
        },
      });
    };

    screen.append(
      stepsBar,
      h('div.ob-hero',
        h('img', { src: './icons/icon-192.png', alt: 'MotoCare' }),
        h('h1', 'Chào mừng đến MotoCare'),
        h('p', 'Theo dõi xe máy cá nhân 0 đồng, lưu 100% trên iPhone — đổ xăng, nhắc nhớt, két giấy tờ bảo mật.'),
      ),
      h('div.card.pad.mt-16',
        h('div.ob-feature',
          h('div.of-ic', icon('fuel')),
          h('div', h('b', 'Đổ xăng siêu tốc & Giá xăng Hà Nội'), h('span', 'Tự cập nhật giá xăng Vùng 1, bấm số tiền là tự tính lít & độ hao xăng.')),
        ),
        h('div.ob-feature',
          h('div.of-ic', icon('wrench')),
          h('div', h('b', 'Nhắc thay nhớt & rửa xe thông minh'), h('span', 'Theo dõi kép theo cả số km và số ngày, đẩy lịch nhắc thẳng sang Lịch iPhone.')),
        ),
        h('div.ob-feature',
          h('div.of-ic', icon('shield')),
          h('div', h('b', 'Két giấy tờ khóa PIN cục bộ'), h('span', 'Cà vẹt, bằng lái, bảo hiểm lưu ngay trong máy bạn — không tải lên máy chủ ngoài.')),
        ),
      ),
      h('div.section',
        h('div.form-label-top', 'Tùy chọn cá nhân (không cần tài khoản Gmail)'),
        h('div.form-group',
          h('div.field', h('label', 'Tên của bạn'), ownerInput),
          h('button.row.tap', { type: 'button', onclick: pickPin },
            h('div.row-main', h('div.row-title', 'Khóa mã PIN (tùy chọn)'), h('div.row-sub', draft.pin ? 'Chạm để đổi mã PIN' : 'Bảo vệ Két giấy tờ xe')),
            pinStatus,
            icon('chevRight', 'chev'),
          ),
          draft.pin ? h('div.field',
            h('label', 'Phạm vi khóa'),
            h('select', {
              value: draft.pinScope,
              onchange: (e) => { draft.pinScope = e.target.value; },
            },
              h('option', { value: 'vault' }, 'Chỉ khóa Két giấy tờ'),
              h('option', { value: 'app' }, 'Khóa toàn bộ ứng dụng'),
            ),
          ) : null,
        ),
      ),
      h('div.sticky-cta',
        h('button.btn', { type: 'button', onclick: () => { step = 2; draw(); } }, 'Tiếp tục: Thêm chiếc xe của bạn', icon('chevRight')),
      ),
    );
  }

  function renderStep2(screen, stepsBar) {
    const typeGrid = h('div.choice-grid',
      ...BIKE_TYPES.map((t) => h(`button.choice${draft.type === t.id ? '.on' : ''}`, {
        type: 'button',
        onclick: () => {
          draft.type = t.id;
          draft.tankSize = t.defaultTank;
          draft.maintItems = null;
          draw();
        },
      }, bikeSvg(t.id), h('span', t.label), h('small', t.sub))),
    );

    const nameInput = h('input', {
      type: 'text',
      placeholder: 'VD: Honda Future 125 FI',
      value: draft.name,
      oninput: (e) => { draft.name = e.target.value; },
    });
    const plateInput = h('input', {
      type: 'text',
      placeholder: 'VD: 29B1-123.45',
      value: draft.plate,
      style: { textTransform: 'uppercase' },
      oninput: (e) => { draft.plate = e.target.value.toUpperCase(); },
    });
    const odoInput = h('input', {
      type: 'text',
      placeholder: '0 (xe mới nhận)',
      value: draft.initialOdo ? String(draft.initialOdo) : '',
    });
    const getOdo = bindIntInput(odoInput, (v) => { draft.initialOdo = Number.isFinite(v) ? v : 0; });

    const tankInput = h('input', {
      type: 'number',
      step: '0.1',
      min: '2',
      max: '30',
      value: String(draft.tankSize),
      oninput: (e) => { draft.tankSize = parseFloat(e.target.value) || 4.6; },
    });

    const photoInput = h('input', {
      type: 'file',
      accept: 'image/*',
      class: 'hidden',
      onchange: () => {
        const f = photoInput.files?.[0];
        if (!f) return;
        draft.photoFile = f;
        if (draft.photoPreviewUrl) URL.revokeObjectURL(draft.photoPreviewUrl);
        draft.photoPreviewUrl = URL.createObjectURL(f);
        draw();
      },
    });

    const fillSample = () => {
      Object.assign(draft, {
        brand: SAMPLE_FUTURE.brand,
        name: SAMPLE_FUTURE.name,
        type: SAMPLE_FUTURE.type,
        color: SAMPLE_FUTURE.color,
        colorName: SAMPLE_FUTURE.colorName,
        tankSize: SAMPLE_FUTURE.tankSize,
        defaultFuelId: SAMPLE_FUTURE.defaultFuelId,
        region: 1,
        maintItems: null,
      });
      toast('Đã điền mẫu Honda Future 125 FI', 'success');
      draw();
    };

    const goNext = () => {
      draft.initialOdo = Number.isFinite(getOdo()) ? getOdo() : 0;
      if (!draft.name.trim()) {
        toast('Bạn hãy nhập tên / dòng xe trước nhé', 'warn');
        nameInput.focus();
        return;
      }
      draft.maintItems = buildDefaultMaintenance(draft.type, draft.initialOdo, fromDateInput(draft.purchaseDate) || new Date().toISOString());
      step = 3;
      draw();
    };

    screen.append(
      h('div.topbar',
        h('div.tb-left', h('button.text-btn', { type: 'button', onclick: () => { step = 1; draw(); } }, icon('chevLeft'), 'Quay lại')),
        h('div.small-title', 'Thêm xe của bạn'),
        h('div.tb-right', h('button.text-btn', { type: 'button', onclick: fillSample }, 'Mẫu Future')),
      ),
      stepsBar,
      h('h1.large-title', 'Thêm chiếc xe của bạn'),
      h('p.subtitle', 'Nhập thông tin xe mới mua để MotoCare cài sẵn bộ mốc bảo dưỡng chuẩn.'),

      h('div.form-label-top', '1. Loại xe'),
      typeGrid,

      h('div.form-label-top', '2. Thông tin cơ bản'),
      h('div.form-group',
        h('div.field',
          h('label', 'Hãng xe'),
          h('select', { value: draft.brand, onchange: (e) => { draft.brand = e.target.value; } },
            ...BIKE_BRANDS.map((b) => h('option', { value: b }, b)),
          ),
        ),
        h('div.field', h('label', 'Tên / dòng xe *'), nameInput),
        h('div.field', h('label', 'Biển số'), plateInput),
        h('div.field',
          h('label', 'Ngày mua xe'),
          h('input', { type: 'date', value: draft.purchaseDate, onchange: (e) => { draft.purchaseDate = e.target.value; } }),
        ),
        h('div.field', h('label', 'Số ODO hiện tại'), odoInput, h('span.suffix', 'km')),
        h('div.field', h('label', 'Dung tích bình'), tankInput, h('span.suffix', 'lít')),
        h('div.field',
          h('label', 'Loại xăng dùng'),
          h('select', { value: draft.defaultFuelId, onchange: (e) => { draft.defaultFuelId = e.target.value; } },
            h('option', { value: 'e10_95iii' }, 'E10 RON 95-III (Phổ biến)'),
            h('option', { value: 'e10_95v' }, 'E10 RON 95-V'),
            h('option', { value: 'e5_92' }, 'E5 RON 92-II'),
          ),
        ),
        h('div.field',
          h('label', 'Vùng giá xăng'),
          h('select', { value: String(draft.region), onchange: (e) => { draft.region = +e.target.value; } },
            h('option', { value: '1' }, 'Vùng 1 (Hà Nội, TP.HCM...)'),
            h('option', { value: '2' }, 'Vùng 2 (Tỉnh vùng xa)'),
          ),
        ),
      ),

      h('div.form-label-top', '3. Màu sơn & Ảnh xe'),
      h('div.form-group',
        h('div.swatches',
          ...BIKE_COLORS.map((c) => h(`button.swatch${draft.color === c.hex ? '.on' : ''}`, {
            type: 'button',
            title: c.name,
            'aria-label': c.name,
            style: { background: c.hex },
            onclick: () => { draft.color = c.hex; draft.colorName = c.name; draw(); },
          })),
        ),
        h('button.row.tap', { type: 'button', onclick: () => photoInput.click() },
          h('div.row-main', h('div.row-title', draft.photoPreviewUrl ? 'Đổi ảnh đại diện xe' : 'Thêm ảnh xe (tùy chọn)'), h('div.row-sub', `Màu đã chọn: ${draft.colorName}`)),
          draft.photoPreviewUrl
            ? h('img', { src: draft.photoPreviewUrl, alt: 'Xe', style: { width: '44px', height: '32px', objectFit: 'cover', borderRadius: '6px' } })
            : icon('camera', 'chev'),
        ),
      ),
      photoInput,

      h('div.form-label-top', '4. Số khung – Số máy & Bảo hành (có thể bổ sung sau)'),
      h('div.form-group',
        h('div.field', h('label', 'Số khung (VIN)'), h('input', { type: 'text', placeholder: 'RLH...', value: draft.vin, style: { textTransform: 'uppercase' }, oninput: (e) => { draft.vin = e.target.value.toUpperCase(); } })),
        h('div.field', h('label', 'Số máy'), h('input', { type: 'text', placeholder: 'JC76E...', value: draft.engineNo, style: { textTransform: 'uppercase' }, oninput: (e) => { draft.engineNo = e.target.value.toUpperCase(); } })),
        h('div.field', h('label', 'Đại lý / HEAD'), h('input', { type: 'text', placeholder: 'VD: HEAD Honda Hà Nội', value: draft.dealer, oninput: (e) => { draft.dealer = e.target.value; } })),
        h('div.field', h('label', 'Bảo hành'), h('input', { type: 'number', min: '0', max: '120', value: String(draft.warrantyMonths), oninput: (e) => { draft.warrantyMonths = parseInt(e.target.value, 10) || 0; } }), h('span.suffix', 'tháng')),
      ),

      h('div.sticky-cta',
        h('button.btn', { type: 'button', onclick: goNext }, 'Xem lịch bảo dưỡng khởi tạo', icon('chevRight')),
      ),
    );
  }

  function renderStep3(screen, stepsBar) {
    const items = draft.maintItems || buildDefaultMaintenance(draft.type, draft.initialOdo);
    draft.maintItems = items;
    const typeLabel = BIKE_TYPES.find((x) => x.id === draft.type)?.label || 'Xe máy';

    const finish = async (btn) => {
      btn.disabled = true;
      btn.textContent = 'Đang tạo hồ sơ xe...';
      try {
        let photoBlobId = null;
        if (draft.photoFile) photoBlobId = await saveFileBlob(draft.photoFile, { maxDim: 1200, quality: 0.8 });

        const purchaseIso = fromDateInput(draft.purchaseDate) || new Date().toISOString();
        const vehicle = await putOne('vehicles', {
          name: draft.name.trim(),
          brand: draft.brand,
          type: draft.type,
          color: draft.color,
          colorName: draft.colorName,
          plate: draft.plate.trim().toUpperCase(),
          purchaseDate: purchaseIso,
          initialOdo: draft.initialOdo || 0,
          currentOdo: draft.initialOdo || 0,
          tankSize: draft.tankSize || 4.6,
          defaultFuelId: draft.defaultFuelId || 'e10_95iii',
          region: draft.region || 1,
          vin: draft.vin.trim().toUpperCase(),
          engineNo: draft.engineNo.trim().toUpperCase(),
          dealer: draft.dealer.trim(),
          warrantyMonths: draft.warrantyMonths || 0,
          photoBlobId,
          createdAt: new Date().toISOString(),
        });

        await putMany('maintItems', items.map((m) => ({ ...m, vehicleId: vehicle.id })));
        await setMeta('activeVehicleId', vehicle.id);
        await setMeta('ownerName', draft.ownerName.trim());
        await setMeta('privacyBlur', true);
        if (draft.pin) {
          await setMeta('pinHash', await hashPin(draft.pin));
          await setMeta('pinScope', draft.pinScope);
        }
        toast(`Đã tạo hồ sơ ${vehicle.name}!`, 'success');
        onComplete(vehicle);
      } catch (err) {
        btn.disabled = false;
        btn.textContent = 'Bắt đầu sử dụng MotoCare';
        toast(err.message || 'Có lỗi khi lưu hồ sơ xe', 'error');
      }
    };

    const finishBtn = h('button.btn', { type: 'button', onclick: () => finish(finishBtn) }, icon('check'), 'Bắt đầu sử dụng MotoCare');

    screen.append(
      h('div.topbar',
        h('div.tb-left', h('button.text-btn', { type: 'button', onclick: () => { step = 2; draw(); } }, icon('chevLeft'), 'Sửa xe')),
        h('div.small-title', 'Lịch bảo dưỡng'),
        h('div.tb-right'),
      ),
      stepsBar,
      h('h1.large-title', 'Lịch bảo dưỡng chuẩn'),
      h('p.subtitle', `Đã tự cài ${items.length} mốc theo chuẩn ${typeLabel} cho ${draft.name}. Bạn có thể bật/tắt tùy ý ngay hoặc chỉnh lại sau.`),

      h('div.list',
        ...items.map((m) => {
          const cycle = [m.intervalKm ? fmtKm(m.intervalKm) : null, m.intervalDays ? fmtDays(m.intervalDays) : null].filter(Boolean).join(' hoặc ');
          return h('div.row.with-icon',
            h('div.row-icon.c-orange', icon(m.icon || 'wrench')),
            h('div.row-main',
              h('div.row-title', m.name),
              h('div.row-sub', `Chu kỳ: ${cycle}${m.oneTime ? ' (1 lần đầu)' : ''}`),
            ),
            h('label.switch',
              h('input', { type: 'checkbox', checked: m.enabled, onchange: (e) => { m.enabled = e.target.checked; } }),
              h('span'),
            ),
          );
        }),
      ),
      h('div.sticky-cta', finishBtn),
    );
  }

  draw();
}
