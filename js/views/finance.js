// MotoCare – Tài chính nuôi xe (biểu đồ tổng chi phí), Phụ kiện & Bảo hành, Danh bạ tiệm sửa / cứu hộ
import {
  h, clear, bindIntInput, fmtMoney, fmtDate, monthKey, monthLabel, sum, toDateInput, fromDateInput, shareOrDownload, daysBetween,
} from '../utils.js';
import { icon } from '../icons.js';
import { EXPENSE_CATEGORIES, CONTACT_TYPES } from '../presets.js';
import { putOne, deleteOne, buildFinanceCsv } from '../db.js';
import { openSheet, confirmDialog, toast, attachScrollHeader, svgDonutChart, svgBarChart } from '../ui.js';

export function renderFinance(container, ctx) {
  const { vehicle, fuelLogs, maintLogs, expenses, contacts, reload } = ctx;
  let tab = ctx.state.finTab || 'overview'; // 'overview' | 'accessories' | 'contacts'
  let period = ctx.state.finPeriod || 'all'; // 'month' | 'year' | 'all'

  const draw = () => {
    clear(container);

    const topbar = h('div.topbar',
      h('div.tb-left'),
      h('div.small-title', 'Tài chính'),
      h('div.tb-right',
        h('button.icon-btn', {
          type: 'button',
          'aria-label': 'Thêm mới',
          onclick: () => {
            if (tab === 'contacts') openContactSheet();
            else if (tab === 'accessories') openExpenseSheet(null, 'accessory');
            else openExpenseSheet(null, 'wash');
          },
        }, icon('plus')),
      ),
    );

    const seg = h('div.segmented',
      h(`button${tab === 'overview' ? '.on' : ''}`, { type: 'button', onclick: () => { tab = 'overview'; ctx.state.finTab = tab; draw(); } }, 'Chi phí'),
      h(`button${tab === 'accessories' ? '.on' : ''}`, { type: 'button', onclick: () => { tab = 'accessories'; ctx.state.finTab = tab; draw(); } }, 'Phụ kiện'),
      h(`button${tab === 'contacts' ? '.on' : ''}`, { type: 'button', onclick: () => { tab = 'contacts'; ctx.state.finTab = tab; draw(); } }, 'Danh bạ'),
    );

    const content = h('div.mt-16');
    if (tab === 'overview') renderOverview(content);
    else if (tab === 'accessories') renderAccessories(content);
    else renderContacts(content);

    const screen = h('section.screen',
      topbar,
      h('h1.large-title', 'Tài chính'),
      seg,
      content,
    );
    container.appendChild(screen);
    attachScrollHeader(topbar);
  };

  function inPeriod(dateStr) {
    if (period === 'all') return true;
    const now = new Date();
    const d = new Date(dateStr);
    if (period === 'month') return monthKey(d) === monthKey(now);
    if (period === 'year') return d.getFullYear() === now.getFullYear();
    return true;
  }

  // ---------- Tab 1: Thống kê tổng chi phí nuôi xe ----------
  function renderOverview(root) {
    const fFuel = fuelLogs.filter((x) => inPeriod(x.date));
    const fMaint = maintLogs.filter((x) => inPeriod(x.date));
    const fExp = expenses.filter((x) => inPeriod(x.date));

    const fuelTotal = sum(fFuel, (x) => x.amount);
    const maintTotal = sum(fMaint, (x) => x.cost);
    const expByCat = {};
    for (const c of EXPENSE_CATEGORIES) expByCat[c.id] = 0;
    for (const e of fExp) expByCat[e.category] = (expByCat[e.category] || 0) + (e.amount || 0);

    const segments = [
      { label: 'Đổ xăng', value: fuelTotal, color: '#ff9f0a' },
      { label: 'Bảo dưỡng / Sửa chữa', value: maintTotal, color: '#30d158' },
      ...EXPENSE_CATEGORIES.map((c) => ({ label: c.label, value: expByCat[c.id] || 0, color: c.color })),
    ];
    const grandTotal = sum(segments, (s) => s.value);

    // Biểu đồ tổng chi 6 tháng gần nhất
    const now = new Date();
    const months6 = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const k = monthKey(d);
      const v = sum(fuelLogs.filter((x) => monthKey(x.date) === k), (x) => x.amount)
        + sum(maintLogs.filter((x) => monthKey(x.date) === k), (x) => x.cost)
        + sum(expenses.filter((x) => monthKey(x.date) === k), (x) => x.amount);
      months6.push({ label: monthLabel(k), value: v });
    }

    const periodChips = h('div.chips', { style: { marginBottom: '14px' } },
      h(`button.chip${period === 'month' ? '.on' : ''}`, { type: 'button', onclick: () => { period = 'month'; ctx.state.finPeriod = period; draw(); } }, 'Tháng này'),
      h(`button.chip${period === 'year' ? '.on' : ''}`, { type: 'button', onclick: () => { period = 'year'; ctx.state.finPeriod = period; draw(); } }, 'Năm nay'),
      h(`button.chip${period === 'all' ? '.on' : ''}`, { type: 'button', onclick: () => { period = 'all'; ctx.state.finPeriod = period; draw(); } }, 'Tất cả'),
    );

    const donutCard = h('div.card.pad',
      h('div.donut-wrap',
        svgDonutChart(segments),
        h('div.legend',
          ...segments.filter((s) => s.value > 0 || s.label === 'Đổ xăng' || s.label === 'Bảo dưỡng / Sửa chữa').slice(0, 6).map((s) => h('div.lg',
            h('i', { style: { background: s.color } }),
            h('span', s.label),
            h('b', fmtMoney(s.value)),
          )),
        ),
      ),
    );

    const exportBtn = h('button.btn.secondary.mt-12', {
      type: 'button',
      onclick: async () => {
        const { blob, filename } = buildFinanceCsv({ vehicle, fuelLogs, maintLogs, expenses });
        await shareOrDownload(blob, filename, 'Bảng chi phí MotoCare');
        toast('Đã xuất file Excel/CSV chi tiêu xe!', 'success');
      },
    }, icon('download'), 'Xuất bảng chi tiêu (Excel / CSV)');

    const sortedExp = [...fExp].sort((a, b) => new Date(b.date) - new Date(a.date));

    root.append(
      periodChips,
      donutCard,
      h('div.section',
        h('div.section-head', h('h3', 'Tổng chi phí 6 tháng gần đây')),
        h('div.card.pad', svgBarChart(months6)),
      ),
      exportBtn,
      h('div.section',
        h('div.section-head',
          h('h2', 'Chi phí khác (rửa xe, gửi xe...)'),
          h('button.text-btn', { type: 'button', onclick: () => openExpenseSheet(null, 'wash') }, '+ Thêm'),
        ),
        sortedExp.length
          ? h('div.list',
              ...sortedExp.map((e) => {
                const cat = EXPENSE_CATEGORIES.find((c) => c.id === e.category) || EXPENSE_CATEGORIES[4];
                return h('button.row.with-icon.tap', { type: 'button', onclick: () => openExpenseSheet(e) },
                  h('div.row-icon', { style: { background: cat.color } }, icon(cat.icon)),
                  h('div.row-main',
                    h('div.row-title', e.title || cat.label),
                    h('div.row-sub', [fmtDate(e.date), cat.label, e.note].filter(Boolean).join(' · ')),
                  ),
                  h('div.row-value.num', fmtMoney(e.amount)),
                  icon('chevRight', 'chev'),
                );
              }),
            )
          : h('div.card.empty',
              icon('tag'),
              h('b', grandTotal > 0 ? 'Chưa có chi phí ngoài khác' : 'Chưa có dữ liệu chi tiêu'),
              h('p', 'Bạn có thể ghi thêm tiền rửa xe, gửi xe tháng, mua nón bảo hiểm, khóa chống trộm...'),
            ),
      ),
    );
  }

  // ---------- Tab 2: Quản lý Phụ kiện & Hạn bảo hành ----------
  function renderAccessories(root) {
    const accs = expenses.filter((e) => e.category === 'accessory').sort((a, b) => new Date(b.date) - new Date(a.date));
    const totalAcc = sum(accs, (x) => x.amount);

    root.append(
      h('div.stat.mb-12', { style: { marginBottom: '14px' } },
        h('div.s-label', icon('wrench'), 'Tổng tiền phụ kiện / đồ gắn thêm'),
        h('div.s-val.num', fmtMoney(totalAcc)),
        h('div.s-sub', `${accs.length} món đã lắp cho ${vehicle.name}`),
      ),
    );

    if (!accs.length) {
      root.appendChild(h('div.card.empty',
        icon('wrench'),
        h('b', 'Chưa ghi nhận phụ kiện nào'),
        h('p', 'Lưu lại các món đã mua cho xe (khóa chữ U, baga, lốp, đèn trợ sáng, nón bảo hiểm...) kèm hạn bảo hành để dễ tra cứu.'),
        h('button.btn', { type: 'button', style: { maxWidth: '210px', margin: '0 auto' }, onclick: () => openExpenseSheet(null, 'accessory') }, icon('plus'), 'Thêm phụ kiện'),
      ));
      return;
    }

    root.appendChild(h('div.list',
      ...accs.map((a) => {
        let pill = null;
        if (a.warrantyUntil) {
          const left = daysBetween(new Date(), a.warrantyUntil);
          pill = left >= 0
            ? h('span.pill.st-ok', `BH đến ${fmtDate(a.warrantyUntil)}`)
            : h('span.pill.st-off', 'Hết BH');
        }
        return h('button.row.with-icon.tap', { type: 'button', onclick: () => openExpenseSheet(a) },
          h('div.row-icon.c-pink', icon('tag')),
          h('div.row-main',
            h('div.row-title', a.title),
            h('div.row-sub', [fmtDate(a.date), a.note].filter(Boolean).join(' · ')),
          ),
          h('div', { style: { textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' } },
            h('div.row-value.num', fmtMoney(a.amount)),
            pill,
          ),
          icon('chevRight', 'chev'),
        );
      }),
    ));
  }

  // ---------- Tab 3: Danh bạ tiệm sửa xe / rửa xe / cứu hộ quen ----------
  function renderContacts(root) {
    if (!contacts.length) {
      root.appendChild(h('div.card.empty',
        icon('phone'),
        h('b', 'Chưa có danh bạ tiệm quen'),
        h('p', 'Lưu sẵn số điện thoại HEAD Honda, tiệm sửa xe ruột, tiệm rửa xe hoặc số cứu hộ xe máy Hà Nội để bấm gọi ngay khi cần.'),
        h('button.btn', { type: 'button', style: { maxWidth: '210px', margin: '0 auto' }, onclick: () => openContactSheet() }, icon('plus'), 'Thêm số liên hệ'),
      ));
      return;
    }

    root.appendChild(h('div.list',
      ...contacts.map((c) => {
        const meta = CONTACT_TYPES.find((t) => t.id === c.type) || CONTACT_TYPES[0];
        return h('div.row.with-icon',
          h(`div.row-icon.${meta.color}`, icon('phone')),
          h('button.row-main', { type: 'button', style: { textAlign: 'left' }, onclick: () => openContactSheet(c) },
            h('div.row-title', c.name),
            h('div.row-sub', [meta.label, c.phone, c.address].filter(Boolean).join(' · ')),
          ),
          c.phone ? h('a.icon-btn', { href: `tel:${c.phone.replace(/\s+/g, '')}`, 'aria-label': `Gọi ${c.name}`, style: { background: 'var(--green-soft)', color: 'var(--green)' } }, icon('phone')) : null,
        );
      }),
    ));
  }

  // ---------- Sheet: Thêm / Sửa chi phí khác & phụ kiện ----------
  function openExpenseSheet(existing = null, defaultCat = 'wash') {
    const state = {
      category: existing?.category || defaultCat,
      title: existing?.title || '',
      amount: existing?.amount || NaN,
      date: toDateInput(existing?.date ? new Date(existing.date) : new Date()),
      warrantyUntil: existing?.warrantyUntil ? toDateInput(new Date(existing.warrantyUntil)) : '',
      note: existing?.note || '',
    };

    const titleInput = h('input', { type: 'text', placeholder: 'VD: Rửa xe bọt tuyết / Khóa đĩa', value: state.title, oninput: (e) => { state.title = e.target.value; } });
    const amountInput = h('input', { type: 'text', placeholder: '30.000', value: Number.isFinite(state.amount) ? String(Math.round(state.amount)) : '' });
    const getAmt = bindIntInput(amountInput);

    const { close } = openSheet({
      title: existing ? 'Sửa khoản chi' : (defaultCat === 'accessory' ? 'Thêm phụ kiện / đồ gắn xe' : 'Thêm khoản chi phí'),
      right: h('button.text-btn.bold', {
        type: 'button',
        onclick: async () => {
          const amt = getAmt();
          if (!Number.isFinite(amt) || amt < 0) { toast('Nhập số tiền hợp lệ', 'warn'); return; }
          const cat = EXPENSE_CATEGORIES.find((c) => c.id === state.category);
          await putOne('expenses', {
            ...(existing || { vehicleId: vehicle.id }),
            category: state.category,
            title: state.title.trim() || cat?.label || 'Chi phí khác',
            amount: amt,
            date: fromDateInput(state.date) || new Date().toISOString(),
            warrantyUntil: state.warrantyUntil ? fromDateInput(state.warrantyUntil) : null,
            note: state.note.trim(),
          });
          close();
          toast('Đã lưu khoản chi', 'success');
          reload();
        },
      }, 'Lưu'),
      body: () => h('div',
        h('div.form-group',
          h('div.field',
            h('label', 'Loại chi phí'),
            h('select', { value: state.category, onchange: (e) => { state.category = e.target.value; } },
              ...EXPENSE_CATEGORIES.map((c) => h('option', { value: c.id }, c.label)),
            ),
          ),
          h('div.field', h('label', 'Tên khoản chi'), titleInput),
          h('div.field', h('label', 'Số tiền *'), amountInput, h('span.suffix', 'đ')),
          h('div.field', h('label', 'Ngày chi'), h('input', { type: 'date', value: state.date, onchange: (e) => { state.date = e.target.value; } })),
          h('div.field', h('label', 'Hạn bảo hành'), h('input', { type: 'date', value: state.warrantyUntil, onchange: (e) => { state.warrantyUntil = e.target.value; } })),
          h('div.field', h('label', 'Ghi chú'), h('input', { type: 'text', placeholder: 'Cửa hàng, thông tin thêm...', value: state.note, oninput: (e) => { state.note = e.target.value; } })),
        ),
        existing ? h('button.btn.danger', {
          type: 'button',
          onclick: async () => {
            const ok = await confirmDialog({ title: 'Xóa khoản chi này?', confirmText: 'Xóa', destructive: true });
            if (!ok) return;
            await deleteOne('expenses', existing.id);
            close();
            toast('Đã xóa khoản chi', 'success');
            reload();
          },
        }, icon('trash'), 'Xóa khoản chi') : null,
      ),
    });
  }

  // ---------- Sheet: Thêm / Sửa danh bạ tiệm quen ----------
  function openContactSheet(existing = null) {
    const state = {
      name: existing?.name || '',
      type: existing?.type || 'repair',
      phone: existing?.phone || '',
      address: existing?.address || '',
      note: existing?.note || '',
    };

    const { close } = openSheet({
      title: existing ? 'Sửa liên hệ' : 'Thêm tiệm quen / cứu hộ',
      right: h('button.text-btn.bold', {
        type: 'button',
        onclick: async () => {
          if (!state.name.trim()) { toast('Nhập tên tiệm hoặc cứu hộ', 'warn'); return; }
          await putOne('contacts', {
            ...(existing || {}),
            name: state.name.trim(),
            type: state.type,
            phone: state.phone.trim(),
            address: state.address.trim(),
            note: state.note.trim(),
          });
          close();
          toast('Đã lưu danh bạ', 'success');
          reload();
        },
      }, 'Lưu'),
      body: () => h('div',
        h('div.form-group',
          h('div.field', h('label', 'Tên tiệm *'), h('input', { type: 'text', placeholder: 'VD: HEAD Honda / Cứu hộ 24/7', value: state.name, oninput: (e) => { state.name = e.target.value; } })),
          h('div.field',
            h('label', 'Nhóm'),
            h('select', { value: state.type, onchange: (e) => { state.type = e.target.value; } },
              ...CONTACT_TYPES.map((t) => h('option', { value: t.id }, t.label)),
            ),
          ),
          h('div.field', h('label', 'Số điện thoại'), h('input', { type: 'tel', placeholder: '09...', value: state.phone, oninput: (e) => { state.phone = e.target.value; } })),
          h('div.field', h('label', 'Địa chỉ'), h('input', { type: 'text', placeholder: 'Quận, phố...', value: state.address, oninput: (e) => { state.address = e.target.value; } })),
          h('div.field', h('label', 'Ghi chú'), h('input', { type: 'text', placeholder: 'Giờ mở cửa, thợ quen...', value: state.note, oninput: (e) => { state.note = e.target.value; } })),
        ),
        existing ? h('button.btn.danger', {
          type: 'button',
          onclick: async () => {
            await deleteOne('contacts', existing.id);
            close();
            toast('Đã xóa liên hệ', 'success');
            reload();
          },
        }, icon('trash'), 'Xóa liên hệ') : null,
      ),
    });
  }

  draw();
}
