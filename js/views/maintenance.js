// MotoCare – Bảo dưỡng, Rửa xe, Nhắc nhở định kỳ, Nhật ký sửa chữa & Ghi chú lỗi vặt
import {
  h, clear, bindIntInput, fmtKm, fmtDays, fmtDate, fmtMoney, toDateInput, fromDateInput, shareOrDownload,
} from '../utils.js';
import { icon } from '../icons.js';
import { putOne, deleteOne, saveFileBlob, getBlobUrl, getBlobRecord } from '../db.js';
import { evalMaintenance, buildIcsReminder } from '../maint-calc.js';
import { openSheet, confirmDialog, toast, attachScrollHeader, openMediaViewer } from '../ui.js';
import { checkAndNotifyMaintenance } from '../notify.js';

export function renderMaintenance(container, ctx) {
  const { vehicle, maintItems, maintLogs, notes, reload } = ctx;
  let tab = ctx.state.maintTab || 'schedule'; // 'schedule' | 'history' | 'notes'
  let filter = ctx.state.maintFilter || 'active'; // 'active' | 'due' | 'off'

  const draw = () => {
    clear(container);

    const topbar = h('div.topbar',
      h('div.tb-left'),
      h('div.small-title', 'Bảo dưỡng'),
      h('div.tb-right',
        h('button.icon-btn', {
          type: 'button',
          'aria-label': 'Thêm mới',
          onclick: () => {
            if (tab === 'notes') openNoteSheet();
            else if (tab === 'history') openDoneSheet(null);
            else openItemSheet(null);
          },
        }, icon('plus')),
      ),
    );

    const seg = h('div.segmented',
      h(`button${tab === 'schedule' ? '.on' : ''}`, { type: 'button', onclick: () => { tab = 'schedule'; ctx.state.maintTab = tab; draw(); } }, 'Lịch nhắc'),
      h(`button${tab === 'history' ? '.on' : ''}`, { type: 'button', onclick: () => { tab = 'history'; ctx.state.maintTab = tab; draw(); } }, `Nhật ký (${maintLogs.length})`),
      h(`button${tab === 'notes' ? '.on' : ''}`, { type: 'button', onclick: () => { tab = 'notes'; ctx.state.maintTab = tab; draw(); } }, `Lỗi vặt (${notes.filter((n) => !n.resolved).length})`),
    );

    const content = h('div.mt-16');
    if (tab === 'schedule') renderScheduleTab(content);
    else if (tab === 'history') renderHistoryTab(content);
    else renderNotesTab(content);

    const screen = h('section.screen',
      topbar,
      h('h1.large-title', 'Bảo dưỡng'),
      seg,
      content,
    );
    container.appendChild(screen);
    attachScrollHeader(topbar);
  };

  // ---------- Tab 1: Lịch nhắc bảo dưỡng ----------
  function renderScheduleTab(root) {
    const evaluated = maintItems
      .map((item) => ({ item, ev: evalMaintenance(item, vehicle.currentOdo || 0) }))
      .sort((a, b) => b.ev.severity - a.ev.severity || b.ev.pct - a.ev.pct);

    const dueCount = evaluated.filter((x) => x.ev.status === 'over' || x.ev.status === 'soon').length;
    const offCount = evaluated.filter((x) => !x.item.enabled).length;

    const filtered = evaluated.filter(({ item, ev }) => {
      if (filter === 'due') return item.enabled && (ev.status === 'over' || ev.status === 'soon');
      if (filter === 'off') return !item.enabled;
      return item.enabled;
    });

    const filterRow = h('div.chips', { style: { marginBottom: '14px' } },
      h(`button.chip${filter === 'active' ? '.on' : ''}`, { type: 'button', onclick: () => { filter = 'active'; ctx.state.maintFilter = filter; draw(); } }, `Đang theo dõi (${evaluated.length - offCount})`),
      h(`button.chip${filter === 'due' ? '.on' : ''}`, { type: 'button', onclick: () => { filter = 'due'; ctx.state.maintFilter = filter; draw(); } }, `Sắp / Quá hạn (${dueCount})`),
      h(`button.chip${filter === 'off' ? '.on' : ''}`, { type: 'button', onclick: () => { filter = 'off'; ctx.state.maintFilter = filter; draw(); } }, `Đã tắt (${offCount})`),
    );

    root.appendChild(filterRow);

    if (!filtered.length) {
      root.appendChild(h('div.card.empty',
        icon('checkCircle'),
        h('b', filter === 'due' ? 'Không có mục nào cần gấp' : 'Danh sách trống'),
        h('p', filter === 'due' ? 'Mọi hạng mục bảo dưỡng của xe đang trong vùng an toàn.' : 'Bấm dấu + góc trên để tự thêm hạng mục nhắc nhở riêng.'),
      ));
      return;
    }

    for (const { item, ev } of filtered) {
      const cycleText = [
        item.intervalKm ? `Mỗi ${fmtKm(item.intervalKm)}` : null,
        item.intervalDays ? `Mỗi ${fmtDays(item.intervalDays)}` : null,
      ].filter(Boolean).join(' hoặc ');

      const card = h(`div.card.mt-card.st-${ev.status}`,
        h('div.mt-top',
          h('div.mt-ic', icon(item.icon || 'wrench')),
          h('div.row-main',
            h('div.mt-name', item.name),
            h('div.mt-meta', `${item.category || 'Bảo dưỡng'} · ${cycleText || 'Theo ngày hẹn'}`),
          ),
          h('span.pill', ev.status === 'over' ? 'Quá hạn' : ev.status === 'soon' ? 'Sắp tới' : ev.status === 'off' ? 'Đang tắt' : 'Ổn định'),
        ),
        item.enabled ? h('div.progress', h('i', { style: { width: `${Math.max(4, ev.pct)}%` } })) : null,
        h('div.mt-foot',
          h('span', h('b', ev.summary), ev.nextDate ? ` · Hạn ${fmtDate(ev.nextDate)}` : ''),
          item.lastDate ? h('span', `Lần trước: ${fmtDate(item.lastDate)}`) : null,
        ),
        h('div.mt-actions',
          item.enabled ? h('button.btn.small', {
            type: 'button',
            style: { flex: 1 },
            onclick: () => openDoneSheet(item),
          }, icon('check'), item.key === 'wash' ? 'Đã rửa xong' : 'Đã làm xong') : null,
          ev.nextDate && item.enabled ? h('button.btn.small.secondary', {
            type: 'button',
            title: 'Thêm vào Lịch iPhone để đổ chuông nhắc',
            onclick: async () => {
              const blob = buildIcsReminder({
                title: `[${vehicle.name}] ${item.name}`,
                description: `${item.note || ''}\nChu kỳ: ${cycleText}`.trim(),
                dueDate: ev.nextDate,
                repeatDays: item.oneTime ? null : item.intervalDays,
              });
              const slug = item.key || 'nhac_xe';
              await shareOrDownload(blob, `MotoCare_${slug}.ics`, `Nhắc lịch: ${item.name}`);
              toast('Đã tạo file Lịch (.ics) — mở bằng ứng dụng Lịch trên iPhone nhé!', 'success', 3200);
            },
          }, icon('calendar'), 'Lịch iPhone') : null,
          h('button.btn.small.gray', {
            type: 'button',
            'aria-label': 'Chỉnh sửa hạng mục',
            onclick: () => openItemSheet(item),
          }, icon('edit')),
        ),
      );
      root.appendChild(card);
    }
  }

  // ---------- Tab 2: Nhật ký bảo dưỡng & sửa chữa ----------
  function renderHistoryTab(root) {
    const sorted = [...maintLogs].sort((a, b) => new Date(b.date) - new Date(a.date));
    if (!sorted.length) {
      root.appendChild(h('div.card.empty',
        icon('wrench'),
        h('b', 'Chưa có lịch sử bảo dưỡng'),
        h('p', 'Mỗi khi bạn bấm "Đã làm xong" ở mục Lịch nhắc (hoặc bấm + ở đây), MotoCare sẽ tự lưu lại sổ y bạ của xe kèm chi phí và ảnh hóa đơn.'),
        h('button.btn', { type: 'button', style: { maxWidth: '220px', margin: '0 auto' }, onclick: () => openDoneSheet(null) }, icon('plus'), 'Ghi lần bảo dưỡng'),
      ));
      return;
    }

    root.appendChild(h('div.list',
      ...sorted.map((log) => h('button.row.with-icon.tap', {
        type: 'button',
        onclick: () => openLogDetail(log),
      },
        h('div.row-icon.c-green', icon('wrench')),
        h('div.row-main',
          h('div.row-title', log.itemName || 'Bảo dưỡng'),
          h('div.row-sub', [
            fmtDate(log.date),
            Number.isFinite(+log.odo) ? fmtKm(log.odo) : null,
            log.parts || log.shop || null,
          ].filter(Boolean).join(' · ')),
        ),
        h('div.row-value.num', log.cost ? fmtMoney(log.cost) : '0đ'),
        icon('chevRight', 'chev'),
      )),
    ));
  }

  // ---------- Tab 3: Ghi chú lỗi vặt / hiện tượng lạ ----------
  function renderNotesTab(root) {
    const sorted = [...notes].sort((a, b) => Number(!!a.resolved) - Number(!!b.resolved) || new Date(b.date) - new Date(a.date));
    if (!sorted.length) {
      root.appendChild(h('div.card.empty',
        icon('note'),
        h('b', 'Chưa có ghi chú lỗi vặt'),
        h('p', 'Xe đi nghe tiếng kêu lạ, phanh rít hay rung đầu nhưng chưa kịp ra tiệm? Note nhanh lại kèm số km để hôm bảo dưỡng báo thợ kiểm tra một thể.'),
        h('button.btn', { type: 'button', style: { maxWidth: '210px', margin: '0 auto' }, onclick: () => openNoteSheet() }, icon('plus'), 'Thêm ghi chú lỗi'),
      ));
      return;
    }

    root.appendChild(h('div.list',
      ...sorted.map((n) => h('div.row.with-icon',
        h('button.row-icon', {
          type: 'button',
          class: n.resolved ? 'c-green' : 'c-yellow',
          title: n.resolved ? 'Đánh dấu chưa sửa' : 'Đánh dấu đã xử lý',
          onclick: async () => {
            await putOne('notes', { ...n, resolved: !n.resolved });
            toast(n.resolved ? 'Đã mở lại ghi chú' : 'Đã đánh dấu xử lý xong', 'success');
            reload();
          },
        }, icon(n.resolved ? 'check' : 'alert')),
        h('button.row-main', {
          type: 'button',
          style: { textAlign: 'left' },
          onclick: () => openNoteSheet(n),
        },
          h('div.row-title', { style: n.resolved ? { textDecoration: 'line-through', opacity: 0.6 } : {} }, n.title),
          h('div.row-sub', [fmtDate(n.date), Number.isFinite(+n.odo) ? fmtKm(n.odo) : null, n.detail].filter(Boolean).join(' · ')),
        ),
        icon('chevRight', 'chev'),
      )),
    ));
  }

  // ---------- Sheet: Đánh dấu Đã làm xong (tự reset mốc + lưu nhật ký) ----------
  function openDoneSheet(item) {
    const state = {
      itemName: item?.name || '',
      date: toDateInput(new Date()),
      odo: vehicle.currentOdo || 0,
      cost: 0,
      parts: '',
      shop: '',
      note: '',
      photoFile: null,
      photoUrl: null,
    };

    const nameInput = h('input', { type: 'text', placeholder: 'VD: Thay nhớt máy', value: state.itemName, oninput: (e) => { state.itemName = e.target.value; } });
    const odoInput = h('input', { type: 'text', value: String(state.odo) });
    const getOdo = bindIntInput(odoInput, (v) => { state.odo = v; });
    const costInput = h('input', { type: 'text', placeholder: '0' });
    const getCost = bindIntInput(costInput, (v) => { state.cost = v; });

    const photoPreview = h('div.small.muted', 'Chưa đính kèm');
    const photoInput = h('input', {
      type: 'file',
      accept: 'image/*',
      class: 'hidden',
      onchange: () => {
        const f = photoInput.files?.[0];
        if (!f) return;
        state.photoFile = f;
        photoPreview.textContent = f.name;
      },
    });

    const { close } = openSheet({
      title: item ? `Hoàn thành: ${item.name}` : 'Ghi nhật ký bảo dưỡng',
      right: h('button.text-btn.bold', {
        type: 'button',
        onclick: async () => {
          const title = state.itemName.trim();
          if (!title) { toast('Nhập tên hạng mục bảo dưỡng', 'warn'); return; }
          const odo = Number.isFinite(getOdo()) ? getOdo() : (vehicle.currentOdo || 0);
          const cost = Number.isFinite(getCost()) ? getCost() : 0;
          const dateIso = fromDateInput(state.date) || new Date().toISOString();

          let photoBlobId = null;
          if (state.photoFile) photoBlobId = await saveFileBlob(state.photoFile, { maxDim: 1600, quality: 0.8 });

          await putOne('maintLogs', {
            vehicleId: vehicle.id,
            itemId: item?.id || null,
            itemName: title,
            date: dateIso,
            odo,
            cost,
            parts: state.parts.trim(),
            shop: state.shop.trim(),
            note: state.note.trim(),
            photoBlobId,
          });

          if (item) {
            await putOne('maintItems', {
              ...item,
              lastKm: odo,
              lastDate: dateIso,
              dueDateOverride: null,
              enabled: item.oneTime ? false : item.enabled,
            });
          }

          let updatedVehicle = vehicle;
          if (odo > (vehicle.currentOdo || 0)) {
            updatedVehicle = await putOne('vehicles', { ...vehicle, currentOdo: odo });
          }

          close();
          toast(item ? `Đã reset chu kỳ mới cho "${title}"` : 'Đã lưu vào sổ bảo dưỡng', 'success');
          await checkAndNotifyMaintenance(updatedVehicle, maintItems);
          reload();
        },
      }, 'Lưu'),
      body: () => h('div',
        h('div.form-group',
          !item ? h('div.field', h('label', 'Hạng mục *'), nameInput) : null,
          h('div.field', h('label', 'Ngày thực hiện'), h('input', { type: 'date', value: state.date, onchange: (e) => { state.date = e.target.value; } })),
          h('div.field', h('label', 'Số ODO lúc làm'), odoInput, h('span.suffix', 'km')),
          h('div.field', h('label', 'Chi phí'), costInput, h('span.suffix', 'đ')),
        ),
        h('div.form-label-top', 'Chi tiết phụ tùng / Hóa đơn'),
        h('div.form-group',
          h('div.field', h('label', 'Loại nhớt / phụ tùng'), h('input', { type: 'text', placeholder: 'VD: Motul 3100 Silver 0.8L', oninput: (e) => { state.parts = e.target.value; } })),
          h('div.field', h('label', 'Tiệm / HEAD'), h('input', { type: 'text', placeholder: 'VD: HEAD Honda Kường Ngân', oninput: (e) => { state.shop = e.target.value; } })),
          h('div.field', h('label', 'Ghi chú'), h('input', { type: 'text', placeholder: 'Tùy chọn', oninput: (e) => { state.note = e.target.value; } })),
          h('button.row.tap', { type: 'button', onclick: () => photoInput.click() },
            h('div.row-main', h('div.row-title', 'Chụp ảnh hóa đơn / chai nhớt'), photoPreview),
            icon('camera', 'chev'),
          ),
        ),
        photoInput,
      ),
    });
  }

  // ---------- Sheet: Thêm / Sửa hạng mục nhắc bảo dưỡng ----------
  function openItemSheet(existing) {
    const state = {
      name: existing?.name || '',
      category: existing?.category || 'Động cơ',
      icon: existing?.icon || 'wrench',
      intervalKm: existing?.intervalKm || NaN,
      intervalDays: existing?.intervalDays || NaN,
      lastKm: existing?.lastKm ?? (vehicle.currentOdo || 0),
      lastDate: toDateInput(existing?.lastDate ? new Date(existing.lastDate) : new Date()),
      dueDateOverride: existing?.dueDateOverride ? toDateInput(new Date(existing.dueDateOverride)) : '',
      enabled: existing ? !!existing.enabled : true,
      note: existing?.note || '',
    };

    const nameInput = h('input', { type: 'text', placeholder: 'VD: Thay nước làm mát', value: state.name, oninput: (e) => { state.name = e.target.value; } });
    const kmInput = h('input', { type: 'text', placeholder: 'Bỏ trống nếu chỉ nhắc ngày', value: Number.isFinite(state.intervalKm) ? String(state.intervalKm) : '' });
    const getKm = bindIntInput(kmInput);
    const daysInput = h('input', { type: 'text', placeholder: 'VD: 30, 90, 365', value: Number.isFinite(state.intervalDays) ? String(state.intervalDays) : '' });
    const getDays = bindIntInput(daysInput);
    const lastKmInput = h('input', { type: 'text', value: String(state.lastKm) });
    const getLastKm = bindIntInput(lastKmInput);

    const { close } = openSheet({
      title: existing ? 'Chỉnh sửa mốc nhắc' : 'Thêm mốc nhắc riêng',
      right: h('button.text-btn.bold', {
        type: 'button',
        onclick: async () => {
          if (!state.name.trim()) { toast('Nhập tên hạng mục nhắc nhở', 'warn'); return; }
          const ikm = getKm();
          const idays = getDays();
          if (!Number.isFinite(ikm) && !Number.isFinite(idays) && !state.dueDateOverride) {
            toast('Nhập ít nhất 1 chu kỳ (km hoặc ngày)', 'warn');
            return;
          }
          await putOne('maintItems', {
            ...(existing || { vehicleId: vehicle.id, isCustom: true, key: `custom_${Date.now()}` }),
            name: state.name.trim(),
            category: state.category,
            icon: state.icon,
            intervalKm: Number.isFinite(ikm) && ikm > 0 ? ikm : null,
            intervalDays: Number.isFinite(idays) && idays > 0 ? idays : null,
            lastKm: Number.isFinite(getLastKm()) ? getLastKm() : 0,
            lastDate: fromDateInput(state.lastDate) || new Date().toISOString(),
            dueDateOverride: state.dueDateOverride ? fromDateInput(state.dueDateOverride) : null,
            enabled: state.enabled,
            note: state.note.trim(),
          });
          close();
          toast(existing ? 'Đã cập nhật mốc nhắc' : 'Đã thêm hạng mục nhắc nhở', 'success');
          reload();
        },
      }, 'Lưu'),
      body: () => h('div',
        h('div.form-group',
          h('div.field', h('label', 'Tên hạng mục *'), nameInput),
          h('div.field',
            h('label', 'Nhóm'),
            h('select', { value: state.category, onchange: (e) => { state.category = e.target.value; } },
              ...['Động cơ', 'Truyền động', 'Chăm sóc', 'An toàn', 'Điện', 'Pháp lý', 'Khác'].map((c) => h('option', { value: c }, c)),
            ),
          ),
          h('div.field',
            h('label', 'Bật theo dõi'),
            h('div', { style: { flex: 1, display: 'flex', justifyContent: 'flex-end' } },
              h('label.switch', h('input', { type: 'checkbox', checked: state.enabled, onchange: (e) => { state.enabled = e.target.checked; } }), h('span')),
            ),
          ),
        ),
        h('div.form-label-top', 'Chu kỳ nhắc (điều kiện nào đến trước báo trước)'),
        h('div.form-group',
          h('div.field', h('label', 'Mỗi số km'), kmInput, h('span.suffix', 'km')),
          h('div.field', h('label', 'Mỗi số ngày'), daysInput, h('span.suffix', 'ngày')),
          h('div.field', h('label', 'ODO lần gần nhất'), lastKmInput, h('span.suffix', 'km')),
          h('div.field', h('label', 'Ngày lần gần nhất'), h('input', { type: 'date', value: state.lastDate, onchange: (e) => { state.lastDate = e.target.value; } })),
          h('div.field', h('label', 'Hoặc hạn cố định'), h('input', { type: 'date', value: state.dueDateOverride, onchange: (e) => { state.dueDateOverride = e.target.value; } })),
        ),
        h('div.form-group',
          h('div.field.stack', h('label', 'Ghi chú'), h('textarea', { placeholder: 'Ghi chú về loại nhớt, thông số...', value: state.note, oninput: (e) => { state.note = e.target.value; } })),
        ),
        existing ? h('button.btn.danger', {
          type: 'button',
          onclick: async () => {
            const ok = await confirmDialog({ title: 'Xóa hạng mục này?', message: `Xóa "${existing.name}" khỏi danh sách nhắc nhở.`, confirmText: 'Xóa', destructive: true });
            if (!ok) return;
            await deleteOne('maintItems', existing.id);
            close();
            toast('Đã xóa hạng mục', 'success');
            reload();
          },
        }, icon('trash'), 'Xóa hạng mục') : null,
      ),
    });
  }

  // ---------- Sheet: Xem chi tiết 1 lần bảo dưỡng ----------
  async function openLogDetail(log) {
    const photoUrl = log.photoBlobId ? await getBlobUrl(log.photoBlobId) : null;
    const blobRec = log.photoBlobId ? await getBlobRecord(log.photoBlobId) : null;
    const { close } = openSheet({
      title: log.itemName || 'Chi tiết bảo dưỡng',
      body: () => h('div',
        h('div.card.pad',
          h('div.kv', h('span', 'Ngày làm'), h('b', fmtDate(log.date))),
          h('div.kv', h('span', 'Số ODO'), h('b', fmtKm(log.odo))),
          h('div.kv', h('span', 'Chi phí'), h('b', fmtMoney(log.cost || 0))),
          log.parts ? h('div.kv', h('span', 'Nhớt / Phụ tùng'), h('b', log.parts)) : null,
          log.shop ? h('div.kv', h('span', 'Tiệm / HEAD'), h('b', log.shop)) : null,
          log.note ? h('div.kv', h('span', 'Ghi chú'), h('b', log.note)) : null,
        ),
        photoUrl ? h('div.mt-12',
          h('div.form-label-top', 'Ảnh hóa đơn / phụ tùng (chạm để phóng to)'),
          h('button', {
            type: 'button',
            style: { width: '100%', borderRadius: '14px', overflow: 'hidden' },
            onclick: () => openMediaViewer([{ url: photoUrl, mime: blobRec?.mime || 'image/jpeg', name: log.itemName }]),
          }, h('img', { src: photoUrl, alt: 'Hóa đơn', style: { width: '100%', maxHeight: '280px', objectFit: 'cover' } })),
        ) : null,
        h('button.btn.danger.mt-16', {
          type: 'button',
          onclick: async () => {
            const ok = await confirmDialog({ title: 'Xóa bản ghi này?', confirmText: 'Xóa', destructive: true });
            if (!ok) return;
            if (log.photoBlobId) await deleteOne('blobs', log.photoBlobId);
            await deleteOne('maintLogs', log.id);
            close();
            toast('Đã xóa bản ghi', 'success');
            reload();
          },
        }, icon('trash'), 'Xóa bản ghi'),
      ),
    });
  }

  // ---------- Sheet: Thêm / Sửa ghi chú lỗi vặt ----------
  function openNoteSheet(existing = null) {
    const state = {
      title: existing?.title || '',
      detail: existing?.detail || '',
      odo: existing?.odo ?? (vehicle.currentOdo || 0),
      resolved: existing ? !!existing.resolved : false,
    };
    const titleInput = h('input', { type: 'text', placeholder: 'VD: Thắng trước kêu rít nhẹ khi phanh', value: state.title, oninput: (e) => { state.title = e.target.value; } });
    const odoInput = h('input', { type: 'text', value: String(state.odo) });
    const getOdo = bindIntInput(odoInput);

    const { close } = openSheet({
      title: existing ? 'Sửa ghi chú lỗi vặt' : 'Ghi chú lỗi vặt / tiếng lạ',
      right: h('button.text-btn.bold', {
        type: 'button',
        onclick: async () => {
          if (!state.title.trim()) { toast('Nhập mô tả ngắn hiện tượng lạ', 'warn'); return; }
          await putOne('notes', {
            ...(existing || { vehicleId: vehicle.id, date: new Date().toISOString() }),
            title: state.title.trim(),
            detail: state.detail.trim(),
            odo: Number.isFinite(getOdo()) ? getOdo() : (vehicle.currentOdo || 0),
            resolved: state.resolved,
          });
          close();
          toast('Đã lưu ghi chú', 'success');
          reload();
        },
      }, 'Lưu'),
      body: () => h('div',
        h('div.form-group',
          h('div.field.stack', h('label', 'Hiện tượng / Lỗi vặt *'), titleInput),
          h('div.field', h('label', 'Số ODO lúc gặp'), odoInput, h('span.suffix', 'km')),
          h('div.field.stack', h('label', 'Mô tả chi tiết'), h('textarea', { placeholder: 'Xuất hiện khi đi tốc độ nào, trời mưa hay nắng...', value: state.detail, oninput: (e) => { state.detail = e.target.value; } })),
        ),
        existing ? h('button.btn.danger', {
          type: 'button',
          onclick: async () => {
            await deleteOne('notes', existing.id);
            close();
            toast('Đã xóa ghi chú', 'success');
            reload();
          },
        }, icon('trash'), 'Xóa ghi chú') : null,
      ),
    });
  }

  draw();
}
