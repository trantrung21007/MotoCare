// MotoCare – Cài đặt: Quản lý xe, Giao diện Dark/Light, Mã PIN, Thông báo, Sao lưu & Khôi phục 1 file
import { h, clear, bindIntInput, toDateInput, fromDateInput, shareOrDownload, fmtKm } from '../utils.js';
import { icon, bikeSvg } from '../icons.js';
import { BIKE_TYPES, BIKE_BRANDS, BIKE_COLORS, buildDefaultMaintenance } from '../presets.js';
import {
  getMeta, setMeta, putOne, putMany, deleteOne, saveFileBlob, hashPin, verifyPin,
  exportBackup, inspectBackupFile, restoreBackup, getStorageStats, clearAllData,
} from '../db.js';
import { openSheet, openPinScreen, confirmDialog, promptDialog, toast, attachScrollHeader } from '../ui.js';
import { getNotifyPermission, requestNotifyPermission, sendLocalNotification } from '../notify.js';

export async function renderSettings(container, ctx) {
  const { vehicle, vehicles, theme, setTheme, reload, navigate } = ctx;
  clear(container);

  const pinHash = await getMeta('pinHash');
  const pinScope = await getMeta('pinScope', 'vault');
  const privacyBlur = await getMeta('privacyBlur', true);
  const storage = await getStorageStats();
  const notifPerm = getNotifyPermission();

  const fmtSize = (bytes) => {
    if (!bytes) return '0 KB';
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  };

  // ---------- Sửa / Thêm xe ----------
  function openVehicleSheet(existing) {
    const state = existing ? {
      ...existing,
      purchaseDate: existing.purchaseDate ? toDateInput(new Date(existing.purchaseDate)) : toDateInput(new Date()),
      photoFile: null,
    } : {
      name: '',
      brand: 'Honda',
      type: 'underbone',
      color: BIKE_COLORS[3].hex,
      colorName: BIKE_COLORS[3].name,
      plate: '',
      purchaseDate: toDateInput(new Date()),
      initialOdo: 0,
      currentOdo: 0,
      tankSize: 4.6,
      defaultFuelId: 'e10_95iii',
      region: 1,
      vin: '',
      engineNo: '',
      dealer: '',
      warrantyMonths: 36,
      photoFile: null,
    };

    const odoInput = h('input', { type: 'text', value: String(state.currentOdo || 0) });
    const getOdo = bindIntInput(odoInput);
    const photoStatus = h('div.row-sub', existing?.photoBlobId ? 'Đã có ảnh (chạm để đổi)' : 'Chưa có ảnh');
    const photoInput = h('input', {
      type: 'file',
      accept: 'image/*',
      class: 'hidden',
      onchange: () => {
        const f = photoInput.files?.[0];
        if (f) { state.photoFile = f; photoStatus.textContent = f.name; }
      },
    });

    const { close } = openSheet({
      title: existing ? 'Chỉnh sửa thông tin xe' : 'Thêm xe mới',
      right: h('button.text-btn.bold', {
        type: 'button',
        onclick: async () => {
          if (!state.name.trim()) { toast('Nhập tên / dòng xe', 'warn'); return; }
          let photoBlobId = existing?.photoBlobId || null;
          if (state.photoFile) photoBlobId = await saveFileBlob(state.photoFile, { maxDim: 1200, quality: 0.8 });
          const odo = Number.isFinite(getOdo()) ? getOdo() : 0;
          const purchaseIso = fromDateInput(state.purchaseDate) || new Date().toISOString();

          const saved = await putOne('vehicles', {
            ...(existing || {}),
            name: state.name.trim(),
            brand: state.brand,
            type: state.type,
            color: state.color,
            colorName: state.colorName,
            plate: state.plate.trim().toUpperCase(),
            purchaseDate: purchaseIso,
            initialOdo: existing ? (existing.initialOdo ?? odo) : odo,
            currentOdo: odo,
            tankSize: parseFloat(state.tankSize) || 4.6,
            defaultFuelId: state.defaultFuelId || 'e10_95iii',
            region: +state.region || 1,
            vin: state.vin.trim().toUpperCase(),
            engineNo: state.engineNo.trim().toUpperCase(),
            dealer: state.dealer.trim(),
            warrantyMonths: parseInt(state.warrantyMonths, 10) || 0,
            photoBlobId,
          });

          if (!existing) {
            const defaults = buildDefaultMaintenance(saved.type, odo, purchaseIso);
            await putMany('maintItems', defaults.map((m) => ({ ...m, vehicleId: saved.id })));
            await setMeta('activeVehicleId', saved.id);
          }

          close();
          toast(existing ? 'Đã cập nhật thông tin xe' : `Đã thêm ${saved.name}`, 'success');
          reload();
        },
      }, 'Lưu'),
      body: () => {
        const swatchRow = h('div.swatches');
        const drawSwatches = () => {
          clear(swatchRow);
          BIKE_COLORS.forEach((c) => {
            swatchRow.appendChild(h(`button.swatch${state.color === c.hex ? '.on' : ''}`, {
              type: 'button',
              title: c.name,
              style: { background: c.hex },
              onclick: () => { state.color = c.hex; state.colorName = c.name; drawSwatches(); },
            }));
          });
        };
        drawSwatches();

        return h('div',
          h('div.form-group',
            h('div.field',
              h('label', 'Loại xe'),
              h('select', { value: state.type, onchange: (e) => { state.type = e.target.value; } },
                ...BIKE_TYPES.map((t) => h('option', { value: t.id }, t.label)),
              ),
            ),
            h('div.field',
              h('label', 'Hãng xe'),
              h('select', { value: state.brand, onchange: (e) => { state.brand = e.target.value; } },
                ...BIKE_BRANDS.map((b) => h('option', { value: b }, b)),
              ),
            ),
            h('div.field', h('label', 'Tên / dòng xe *'), h('input', { type: 'text', value: state.name, oninput: (e) => { state.name = e.target.value; } })),
            h('div.field', h('label', 'Biển số'), h('input', { type: 'text', value: state.plate, style: { textTransform: 'uppercase' }, oninput: (e) => { state.plate = e.target.value.toUpperCase(); } })),
            h('div.field', h('label', 'ODO hiện tại'), odoInput, h('span.suffix', 'km')),
            h('div.field', h('label', 'Ngày mua'), h('input', { type: 'date', value: state.purchaseDate, onchange: (e) => { state.purchaseDate = e.target.value; } })),
            h('div.field', h('label', 'Dung tích bình'), h('input', { type: 'number', step: '0.1', value: String(state.tankSize), oninput: (e) => { state.tankSize = e.target.value; } }), h('span.suffix', 'L')),
            h('div.field',
              h('label', 'Vùng giá xăng'),
              h('select', { value: String(state.region || 1), onchange: (e) => { state.region = +e.target.value; } },
                h('option', { value: '1' }, 'Vùng 1 (Hà Nội, TP.HCM...)'),
                h('option', { value: '2' }, 'Vùng 2 (Tỉnh vùng xa)'),
              ),
            ),
          ),
          h('div.form-label-top', 'Màu xe & Ảnh đại diện'),
          h('div.form-group',
            swatchRow,
            h('button.row.tap', { type: 'button', onclick: () => photoInput.click() },
              h('div.row-main', h('div.row-title', 'Ảnh đại diện xe'), photoStatus),
              icon('camera', 'chev'),
            ),
          ),
          photoInput,
          h('div.form-label-top', 'Số khung – Số máy & Bảo hành'),
          h('div.form-group',
            h('div.field', h('label', 'Số khung (VIN)'), h('input', { type: 'text', value: state.vin, style: { textTransform: 'uppercase' }, oninput: (e) => { state.vin = e.target.value.toUpperCase(); } })),
            h('div.field', h('label', 'Số máy'), h('input', { type: 'text', value: state.engineNo, style: { textTransform: 'uppercase' }, oninput: (e) => { state.engineNo = e.target.value.toUpperCase(); } })),
            h('div.field', h('label', 'Đại lý / HEAD'), h('input', { type: 'text', value: state.dealer, oninput: (e) => { state.dealer = e.target.value; } })),
            h('div.field', h('label', 'Bảo hành'), h('input', { type: 'number', value: String(state.warrantyMonths || 0), oninput: (e) => { state.warrantyMonths = e.target.value; } }), h('span.suffix', 'tháng')),
          ),
          existing && vehicles.length > 1 ? h('button.btn.danger', {
            type: 'button',
            onclick: async () => {
              const ok = await confirmDialog({ title: `Xóa xe ${existing.name}?`, message: 'Xe sẽ bị xóa khỏi danh sách.', confirmText: 'Xóa', destructive: true });
              if (!ok) return;
              await deleteOne('vehicles', existing.id);
              const next = vehicles.find((v) => v.id !== existing.id);
              if (next) await setMeta('activeVehicleId', next.id);
              close();
              toast('Đã xóa xe', 'success');
              reload();
            },
          }, icon('trash'), 'Xóa xe này') : null,
        );
      },
    });
  }

  // ---------- Thiết lập / Đổi / Tắt mã PIN ----------
  function setupOrChangePin() {
    const startNew = () => {
      let first = '';
      openPinScreen({
        title: pinHash ? 'Đặt mã PIN mới (4 số)' : 'Đặt mã PIN bảo mật',
        subtitle: 'Lưu hoàn toàn cục bộ trên máy bạn',
        cancelText: 'Hủy',
        onComplete: async (entered, ctrl) => {
          if (!first) {
            first = entered;
            ctrl.reset('Nhập lại mã PIN mới', 'Xác nhận lại 4 chữ số');
            return false;
          }
          if (entered !== first) {
            first = '';
            ctrl.reset('Đặt mã PIN mới (4 số)', 'Không khớp, vui lòng nhập lại');
            return false;
          }
          await setMeta('pinHash', await hashPin(entered));
          toast('Đã lưu mã PIN mới!', 'success');
          renderSettings(container, ctx);
          return true;
        },
      });
    };

    if (!pinHash) { startNew(); return; }
    openPinScreen({
      title: 'Nhập mã PIN hiện tại',
      subtitle: 'Xác minh trước khi đổi mã PIN',
      cancelText: 'Hủy',
      onComplete: async (entered) => {
        if (!(await verifyPin(entered))) return 'Mã PIN hiện tại không đúng';
        setTimeout(startNew, 150);
        return true;
      },
    });
  }

  function removePin() {
    openPinScreen({
      title: 'Nhập PIN để tắt khóa',
      subtitle: 'Xác minh quyền chủ sở hữu',
      cancelText: 'Hủy',
      onComplete: async (entered) => {
        if (!(await verifyPin(entered))) return 'Mã PIN không đúng';
        await setMeta('pinHash', null);
        ctx.state.vaultUnlocked = true;
        toast('Đã tắt khóa mã PIN', 'success');
        renderSettings(container, ctx);
        return true;
      },
    });
  }

  // ---------- Sao lưu & Khôi phục 1 file ----------
  async function doBackup() {
    const pwd = await promptDialog({
      title: 'Sao lưu toàn bộ dữ liệu',
      message: 'Bạn có thể đặt mật khẩu để mã hóa ảnh giấy tờ xe trong file sao lưu (bỏ trống nếu không cần mật khẩu).',
      placeholder: 'Mật khẩu tùy chọn...',
      type: 'password',
      confirmText: 'Tạo file sao lưu',
    });
    if (pwd === null) return;
    toast('Đang đóng gói dữ liệu & ảnh...', 'success', 2000);
    try {
      const blob = await exportBackup(pwd);
      const filename = `MotoCare_Backup_${new Date().toISOString().slice(0, 10)}.motocare.json`;
      await shareOrDownload(blob, filename, 'Bản sao lưu MotoCare');
      await setMeta('lastBackupAt', new Date().toISOString());
      toast(pwd ? 'Đã xuất file sao lưu có mã hóa AES-256!' : 'Đã xuất file sao lưu 100% dữ liệu!', 'success', 3200);
    } catch (err) {
      toast(err.message || 'Lỗi khi sao lưu', 'error');
    }
  }

  const restoreInput = h('input', {
    type: 'file',
    accept: '.json,application/json',
    class: 'hidden',
    onchange: async () => {
      const file = restoreInput.files?.[0];
      restoreInput.value = '';
      if (!file) return;
      try {
        const parsed = await inspectBackupFile(file);
        let pwd = '';
        if (parsed.encrypted) {
          pwd = await promptDialog({
            title: 'Bản sao lưu có mật khẩu',
            message: 'Nhập mật khẩu bạn đã đặt lúc tạo file sao lưu.',
            placeholder: 'Mật khẩu giải mã',
            type: 'password',
            confirmText: 'Khôi phục',
          });
          if (pwd === null) return;
        } else {
          const ok = await confirmDialog({
            title: 'Khôi phục từ file sao lưu?',
            message: 'Dữ liệu hiện tại trên máy sẽ được thay thế bằng bản sao lưu này.',
            confirmText: 'Khôi phục ngay',
            destructive: true,
          });
          if (!ok) return;
        }
        const summary = await restoreBackup(parsed, pwd);
        toast(`Đã khôi phục ${summary.vehicles} xe, ${summary.fuelLogs} lần đổ xăng, ${summary.documents} giấy tờ!`, 'success', 3500);
        reload(true);
      } catch (err) {
        toast(err.message || 'Không thể khôi phục file này', 'error', 3500);
      }
    },
  });

  const topbar = h('div.topbar',
    h('div.tb-left', h('button.text-btn', { type: 'button', onclick: () => navigate('dashboard') }, icon('chevLeft'), 'Tổng quan')),
    h('div.small-title', 'Cài đặt'),
    h('div.tb-right'),
  );

  const screen = h('section.screen',
    topbar,
    h('h1.large-title', 'Cài đặt'),

    // Nhóm 1: Xe của bạn
    h('div.section',
      h('div.section-head', h('h3', 'Xe của bạn')),
      h('div.list',
        ...vehicles.map((v) => h('div.row.with-icon',
          h('div.row-icon', { style: { background: v.color || 'var(--accent)', padding: '3px' } }, bikeSvg(v.type)),
          h('button.row-main', {
            type: 'button',
            style: { textAlign: 'left' },
            onclick: async () => {
              if (v.id !== vehicle.id) {
                await setMeta('activeVehicleId', v.id);
                toast(`Đã chuyển sang ${v.name}`, 'success');
                reload();
              } else {
                openVehicleSheet(v);
              }
            },
          },
            h('div.row-title', v.name, v.id === vehicle.id ? h('span.pill.st-ok', { style: { marginLeft: '8px' } }, 'Đang xem') : null),
            h('div.row-sub', [v.plate, fmtKm(v.currentOdo || 0)].filter(Boolean).join(' · ')),
          ),
          h('button.text-btn', { type: 'button', style: { fontSize: '15px' }, onclick: () => openVehicleSheet(v) }, 'Sửa'),
        )),
        h('button.row.accent.tap', { type: 'button', onclick: () => openVehicleSheet(null) },
          h('div.row-main', h('div.row-title', '+ Thêm xe thứ hai')),
        ),
      ),
    ),

    // Nhóm 2: Giao diện & Hiển thị
    h('div.section',
      h('div.section-head', h('h3', 'Giao diện')),
      h('div.list',
        h('div.row.with-icon',
          h('div.row-icon.c-indigo', icon(theme === 'dark' ? 'moon' : 'sun')),
          h('div.row-main', h('div.row-title', 'Chế độ tối (Dark Mode)'), h('div.row-sub', 'Tối ưu màn hình OLED iPhone 15 Pro Max')),
          h('label.switch',
            h('input', { type: 'checkbox', checked: theme === 'dark', onchange: (e) => { setTheme(e.target.checked ? 'dark' : 'light'); renderSettings(container, ctx); } }),
            h('span'),
          ),
        ),
      ),
    ),

    // Nhóm 3: Bảo mật cục bộ
    h('div.section',
      h('div.section-head', h('h3', 'Bảo mật & Quyền riêng tư')),
      h('div.list',
        h('button.row.with-icon.tap', { type: 'button', onclick: setupOrChangePin },
          h('div.row-icon.c-green', icon('lock')),
          h('div.row-main', h('div.row-title', pinHash ? 'Đổi mã PIN (4 số)' : 'Đặt mã PIN bảo vệ'), h('div.row-sub', pinHash ? 'Đang bật khóa cục bộ' : 'Bảo vệ Két giấy tờ xe trên máy')),
          icon('chevRight', 'chev'),
        ),
        pinHash ? h('div.row.with-icon',
          h('div.row-icon.c-teal', icon('shield')),
          h('div.row-main', h('div.row-title', 'Phạm vi khóa PIN')),
          h('select', {
            value: pinScope,
            style: { background: 'transparent', border: 0, color: 'var(--accent)', fontSize: '16px', outline: 0 },
            onchange: async (e) => {
              await setMeta('pinScope', e.target.value);
              toast('Đã cập nhật phạm vi khóa PIN', 'success');
              renderSettings(container, ctx);
            },
          },
            h('option', { value: 'vault' }, 'Chỉ Két giấy tờ'),
            h('option', { value: 'app' }, 'Toàn bộ app'),
          ),
        ) : null,
        pinHash ? h('button.row.danger.tap', { type: 'button', onclick: removePin },
          h('div.row-main', h('div.row-title', 'Tắt khóa mã PIN')),
        ) : null,
        h('div.row.with-icon',
          h('div.row-icon.c-gray', icon('eyeOff')),
          h('div.row-main', h('div.row-title', 'Che mờ ảnh giấy tờ mặc định'), h('div.row-sub', 'Tránh lộ thông tin khi mở Két giấy tờ')),
          h('label.switch',
            h('input', {
              type: 'checkbox',
              checked: privacyBlur,
              onchange: async (e) => { await setMeta('privacyBlur', e.target.checked); toast('Đã lưu cài đặt che mờ', 'success'); },
            }),
            h('span'),
          ),
        ),
      ),
    ),

    // Nhóm 4: Thông báo PWA
    h('div.section',
      h('div.section-head', h('h3', 'Thông báo nhắc bảo dưỡng')),
      h('div.list',
        h('button.row.with-icon.tap', {
          type: 'button',
          onclick: async () => {
            const p = await requestNotifyPermission();
            if (p === 'granted') {
              await sendLocalNotification('MotoCare đã sẵn sàng!', `Thông báo nhắc thay nhớt & rửa xe cho ${vehicle.name} đã được bật.`);
              toast('Đã gửi thông báo thử nghiệm!', 'success');
            } else if (p === 'denied') {
              toast('Thông báo đang bị chặn — hãy mở Cài đặt iPhone > MotoCare để bật lại', 'warn', 3500);
            } else {
              toast('Trên iPhone, hãy cài app ra Màn hình chính (Safari > Chia sẻ > Thêm vào MH chính) để bật thông báo', 'warn', 4000);
            }
            renderSettings(container, ctx);
          },
        },
          h('div.row-icon.c-red', icon('bell')),
          h('div.row-main',
            h('div.row-title', notifPerm === 'granted' ? 'Gửi thử thông báo ngay' : 'Bật thông báo trên iPhone'),
            h('div.row-sub', notifPerm === 'granted' ? 'Đang bật · Báo khi ODO sắp đến mốc thay nhớt' : notifPerm === 'denied' ? 'Đang bị chặn trong cài đặt trình duyệt' : 'Yêu cầu cài ra Màn hình chính trên iOS'),
          ),
          icon('chevRight', 'chev'),
        ),
      ),
    ),

    // Nhóm 5: Sao lưu & Khôi phục
    h('div.section',
      h('div.section-head', h('h3', 'Dữ liệu cục bộ (0 đồng · 100% Offline)')),
      h('div.list',
        h('button.row.with-icon.tap', { type: 'button', onclick: doBackup },
          h('div.row-icon.c-blue', icon('download')),
          h('div.row-main', h('div.row-title', 'Sao lưu ra 1 file (có thể đặt mật khẩu)'), h('div.row-sub', 'Gồm toàn bộ lịch sử xăng, bảo dưỡng & ảnh giấy tờ')),
          icon('chevRight', 'chev'),
        ),
        h('button.row.with-icon.tap', { type: 'button', onclick: () => restoreInput.click() },
          h('div.row-icon.c-orange', icon('upload')),
          h('div.row-main', h('div.row-title', 'Khôi phục từ file sao lưu'), h('div.row-sub', 'Dùng khi đổi iPhone mới hoặc cài lại trình duyệt')),
          icon('chevRight', 'chev'),
        ),
        h('div.row.with-icon',
          h('div.row-icon.c-gray', icon('file')),
          h('div.row-main', h('div.row-title', 'Bộ nhớ ảnh & tài liệu đang dùng')),
          h('div.row-value.small', `${storage.blobCount} tệp · ${fmtSize(storage.blobBytes)}`),
        ),
        h('button.row.danger.tap', {
          type: 'button',
          onclick: async () => {
            const ok = await confirmDialog({
              title: 'Xóa toàn bộ dữ liệu?',
              message: 'Tất cả xe, lịch sử đổ xăng, bảo dưỡng và ảnh giấy tờ trên máy này sẽ bị xóa vĩnh viễn. Hãy sao lưu trước nếu cần!',
              confirmText: 'Xóa sạch',
              destructive: true,
            });
            if (!ok) return;
            await clearAllData();
            toast('Đã xóa toàn bộ dữ liệu trên máy', 'success');
            reload(true);
          },
        }, h('div.row-main', h('div.row-title', 'Xóa toàn bộ dữ liệu & thiết lập lại'))),
      ),
      restoreInput,
    ),

    h('div.footer-note', 'MotoCare PWA · 0 đồng · 100% dữ liệu lưu cục bộ trên máy bạn', h('br'), 'Giá xăng Hà Nội tự động cập nhật định kỳ qua GitHub Actions.'),
  );

  container.appendChild(screen);
  return attachScrollHeader(topbar);
}
