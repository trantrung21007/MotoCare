// MotoCare – Két Giấy tờ xe (Cà vẹt, Bằng lái, Bảo hiểm TNDS...) khóa PIN cục bộ & chế độ làm mờ riêng tư
import { h, clear, fmtDate, toDateInput, fromDateInput, copyText, daysBetween } from '../utils.js';
import { icon } from '../icons.js';
import { DOC_CATEGORIES } from '../presets.js';
import { putOne, deleteOne, saveFileBlob, getBlobUrl, getBlobRecord, getMeta, setMeta, verifyPin } from '../db.js';
import { openSheet, openPinScreen, openMediaViewer, confirmDialog, toast, attachScrollHeader } from '../ui.js';

export async function renderVault(container, ctx) {
  const { vehicle, documents, maintItems, reload } = ctx;
  clear(container);

  const pinHash = await getMeta('pinHash');
  const pinScope = await getMeta('pinScope', 'vault');

  // Nếu có đặt mã PIN và chưa mở khóa phiên này → hiện màn hình khóa PIN
  if (pinHash && pinScope === 'vault' && !ctx.state.vaultUnlocked) {
    const lockedScreen = h('section.screen',
      h('div.topbar', h('div.tb-left'), h('div.small-title', 'Két giấy tờ'), h('div.tb-right')),
      h('h1.large-title', 'Két giấy tờ'),
      h('div.card.empty.mt-24',
        icon('lock'),
        h('b', 'Két giấy tờ đang được khóa bằng Mã PIN'),
        h('p', 'Cà vẹt, bằng lái và bảo hiểm xe được lưu 100% cục bộ ngay trên iPhone của bạn.'),
        h('button.btn', {
          type: 'button',
          style: { maxWidth: '220px', margin: '0 auto' },
          onclick: () => openPinScreen({
            title: 'Mở Két giấy tờ',
            subtitle: 'Nhập mã PIN 4 số của bạn',
            cancelText: 'Hủy',
            onComplete: async (entered) => {
              const ok = await verifyPin(entered);
              if (!ok) return 'Mã PIN không đúng, thử lại';
              ctx.state.vaultUnlocked = true;
              renderVault(container, ctx);
              return true;
            },
          }),
        }, icon('unlock'), 'Nhập mã PIN mở khóa'),
      ),
    );
    container.appendChild(lockedScreen);
    return;
  }

  let privacyBlur = await getMeta('privacyBlur', true);
  const revealedIds = new Set();

  // Tải sẵn URL ảnh đại diện cho từng nhóm giấy tờ
  const docByCat = new Map();
  for (const d of documents) docByCat.set(d.category, d);

  const thumbMap = new Map();
  for (const d of documents) {
    if (d.blobIds && d.blobIds.length) {
      const rec = await getBlobRecord(d.blobIds[0]);
      if (rec && rec.mime !== 'application/pdf') {
        thumbMap.set(d.id, await getBlobUrl(d.blobIds[0]));
      }
    }
  }

  const doCopy = async (label, val) => {
    if (!val) { toast(`Chưa có thông tin ${label}`, 'warn'); return; }
    const ok = await copyText(val);
    toast(ok ? `Đã sao chép ${label}: ${val}` : 'Không sao chép được', ok ? 'success' : 'error');
  };

  // Mở sheet thêm / xem / sửa 1 mục giấy tờ
  async function openDocSheet(cat) {
    const existing = docByCat.get(cat.id) || null;
    const state = {
      title: existing?.title || cat.title,
      docNumber: existing?.docNumber || '',
      issueDate: existing?.issueDate ? toDateInput(new Date(existing.issueDate)) : '',
      expiryDate: existing?.expiryDate ? toDateInput(new Date(existing.expiryDate)) : '',
      note: existing?.note || '',
      blobIds: [...(existing?.blobIds || [])],
    };

    const filesStrip = h('div.file-strip');

    async function loadViewerItems() {
      const out = [];
      for (const id of state.blobIds) {
        const rec = await getBlobRecord(id);
        const url = await getBlobUrl(id);
        if (url) out.push({ id, url, mime: rec?.mime || 'image/jpeg', name: rec?.name || state.title });
      }
      return out;
    }

    async function renderFilesStrip() {
      clear(filesStrip);
      const items = await loadViewerItems();
      items.forEach((it, idx) => {
        const isPdf = it.mime === 'application/pdf';
        filesStrip.appendChild(h('div.file-thumb',
          isPdf
            ? h('button.pdf', { type: 'button', onclick: () => openMediaViewer(items, idx) }, icon('file'), 'PDF')
            : h('button', { type: 'button', style: { width: '100%', height: '100%' }, onclick: () => openMediaViewer(items, idx) },
                h('img', { src: it.url, alt: it.name }),
              ),
          h('button.rm', {
            type: 'button',
            'aria-label': 'Xóa file',
            onclick: async () => {
              state.blobIds = state.blobIds.filter((x) => x !== it.id);
              await deleteOne('blobs', it.id);
              renderFilesStrip();
            },
          }, icon('x')),
        ));
      });

      const fileInput = h('input', {
        type: 'file',
        accept: 'image/*,application/pdf',
        multiple: true,
        class: 'hidden',
        onchange: async () => {
          const files = [...(fileInput.files || [])];
          if (!files.length) return;
          toast('Đang nén & lưu ảnh vào máy...', 'success', 1500);
          for (const f of files) {
            const bid = await saveFileBlob(f, { maxDim: 1900, quality: 0.85 });
            state.blobIds.push(bid);
          }
          renderFilesStrip();
        },
      });
      filesStrip.appendChild(h('button.file-thumb.add', { type: 'button', onclick: () => fileInput.click() }, icon('plus'), 'Ảnh / PDF', fileInput));
    }

    const { close } = openSheet({
      title: cat.title,
      right: h('button.text-btn.bold', {
        type: 'button',
        onclick: async () => {
          const expiryIso = state.expiryDate ? fromDateInput(state.expiryDate) : null;
          await putOne('documents', {
            ...(existing || { vehicleId: vehicle.id, category: cat.id }),
            title: state.title.trim() || cat.title,
            docNumber: state.docNumber.trim(),
            issueDate: state.issueDate ? fromDateInput(state.issueDate) : null,
            expiryDate: expiryIso,
            note: state.note.trim(),
            blobIds: state.blobIds,
            updatedAt: new Date().toISOString(),
          });

          // Nếu là Bảo hiểm TNDS và có nhập ngày hết hạn → tự động đồng bộ sang mục Nhắc bảo hiểm!
          if (cat.id === 'insurance' && expiryIso && maintItems) {
            const insItem = maintItems.find((m) => m.key === 'insurance');
            if (insItem) {
              await putOne('maintItems', { ...insItem, dueDateOverride: expiryIso, enabled: true });
            }
          }

          close();
          toast(`Đã lưu ${cat.title} vào bộ nhớ máy`, 'success');
          reload();
        },
      }, 'Lưu'),
      body: () => {
        renderFilesStrip();
        return h('div',
          h('div.form-label-top', 'Ảnh chụp (mặt trước, sau) hoặc PDF — Chạm ảnh để phóng to'),
          h('div.form-group', filesStrip),
          h('div.form-label-top', 'Thông tin dạng chữ (để Copy nhanh)'),
          h('div.form-group',
            h('div.field', h('label', 'Số giấy tờ'), h('input', { type: 'text', placeholder: 'Số đăng ký / GPLX / HĐ...', value: state.docNumber, oninput: (e) => { state.docNumber = e.target.value; } })),
            h('div.field', h('label', 'Ngày cấp'), h('input', { type: 'date', value: state.issueDate, onchange: (e) => { state.issueDate = e.target.value; } })),
            cat.hasExpiry ? h('div.field', h('label', 'Ngày hết hạn'), h('input', { type: 'date', value: state.expiryDate, onchange: (e) => { state.expiryDate = e.target.value; } })) : null,
            h('div.field.stack', h('label', 'Ghi chú'), h('textarea', { placeholder: 'Công ty bảo hiểm, nơi cấp...', value: state.note, oninput: (e) => { state.note = e.target.value; } })),
          ),
          cat.id === 'insurance' ? h('p.hint', 'Khi nhập Ngày hết hạn bảo hiểm, MotoCare tự động đồng bộ sang mục Nhắc nhở bảo dưỡng để cảnh báo trước 20 ngày.') : null,
          existing ? h('button.btn.danger', {
            type: 'button',
            onclick: async () => {
              const ok = await confirmDialog({ title: `Xóa ${cat.title}?`, message: 'Tất cả ảnh trong mục này cũng sẽ bị xóa khỏi máy.', confirmText: 'Xóa', destructive: true });
              if (!ok) return;
              for (const bid of existing.blobIds || []) await deleteOne('blobs', bid);
              await deleteOne('documents', existing.id);
              close();
              toast('Đã xóa mục giấy tờ', 'success');
              reload();
            },
          }, icon('trash'), 'Xóa toàn bộ mục này') : null,
        );
      },
    });
  }

  // Các dòng copy nhanh thông tin quan trọng của xe & giấy tờ
  const licenseDoc = docByCat.get('license');
  const insDoc = docByCat.get('insurance');
  const quickCopyRows = [
    { label: 'Biển số xe', val: vehicle.plate },
    { label: 'Số khung (VIN)', val: vehicle.vin },
    { label: 'Số máy', val: vehicle.engineNo },
    { label: 'Số bằng lái', val: licenseDoc?.docNumber },
    { label: 'Số bảo hiểm TNDS', val: insDoc?.docNumber },
  ].filter((x) => x.val);

  const blurBtn = h('button.icon-btn', {
    type: 'button',
    'aria-label': 'Bật/tắt chế độ che mờ riêng tư',
    title: privacyBlur ? 'Đang che mờ ảnh riêng tư' : 'Đang hiện ảnh rõ',
    onclick: async () => {
      privacyBlur = !privacyBlur;
      await setMeta('privacyBlur', privacyBlur);
      toast(privacyBlur ? 'Đã bật che mờ ảnh riêng tư' : 'Đã tắt che mờ ảnh', 'success');
      renderVault(container, ctx);
    },
  }, icon(privacyBlur ? 'eyeOff' : 'eye'));

  const lockNowBtn = pinHash && pinScope === 'vault'
    ? h('button.icon-btn', {
        type: 'button',
        'aria-label': 'Khóa két ngay',
        onclick: () => {
          ctx.state.vaultUnlocked = false;
          toast('Đã khóa Két giấy tờ', 'success');
          renderVault(container, ctx);
        },
      }, icon('lock'))
    : null;

  const topbar = h('div.topbar',
    h('div.tb-left'),
    h('div.small-title', 'Két giấy tờ'),
    h('div.tb-right', blurBtn, lockNowBtn),
  );

  const grid = h('div.vault-grid',
    ...DOC_CATEGORIES.map((cat) => {
      const doc = docByCat.get(cat.id);
      const count = doc?.blobIds?.length || 0;
      const thumbUrl = doc ? thumbMap.get(doc.id) : null;
      const isBlurred = privacyBlur && !revealedIds.has(cat.id) && !!thumbUrl;

      let subText = cat.sub;
      if (doc?.expiryDate) {
        const left = daysBetween(new Date(), doc.expiryDate);
        subText = left < 0 ? `Hết hạn ${Math.abs(left)} ngày!` : `Hạn: ${fmtDate(doc.expiryDate)}`;
      } else if (doc?.docNumber) {
        subText = doc.docNumber;
      } else if (count) {
        subText = `${count} tệp đã lưu`;
      }

      return h('button.doc-tile', {
        type: 'button',
        onclick: () => openDocSheet(cat),
      },
        h(`div.doc-thumb${isBlurred ? '.blur' : ''}`,
          thumbUrl
            ? [h('img', { src: thumbUrl, alt: cat.title }), isBlurred ? h('div.lock-ov', icon('eyeOff')) : null]
            : h('div.ph', icon(cat.icon), h('span', count ? `${count} tệp PDF` : 'Chạm để tải lên')),
          count ? h('span.count', `${count}`) : null,
        ),
        h('div.doc-info',
          h('div.di-title', cat.title),
          h('div.di-sub', subText),
        ),
      );
    }),
  );

  const screen = h('section.screen',
    topbar,
    h('h1.large-title', 'Két giấy tờ'),
    h('p.subtitle', 'Lưu cục bộ 100% trên iPhone · Chạm từng thẻ để xem phóng to hoặc thêm ảnh mới.'),
    grid,
    quickCopyRows.length ? h('div.section',
      h('div.section-head', h('h3', 'Sao chép nhanh thông tin (1 chạm)')),
      h('div.list',
        ...quickCopyRows.map((r) => h('button.row.copy-row.tap', { type: 'button', onclick: () => doCopy(r.label, r.val) },
          h('div.row-main', h('div.row-title', r.label)),
          h('div.row-value', r.val),
          icon('copy', 'chev'),
        )),
      ),
    ) : null,
  );

  container.appendChild(screen);
  return attachScrollHeader(topbar);
}
