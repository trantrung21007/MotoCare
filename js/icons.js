// MotoCare – Bộ icon SVG nét mảnh đồng bộ kiểu iOS SF Symbols
import { svg } from './utils.js';

const PATHS = {
  home: '<path d="M3 10.5L12 3l9 7.5"/><path d="M5.5 9.5V20a1 1 0 0 0 1 1h4v-5.5a1.5 1.5 0 0 1 3 0V21h4a1 1 0 0 0 1-1V9.5"/>',
  fuel: '<path d="M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16"/><path d="M2.5 21h14"/><path d="M6.5 7h6v4h-6z"/><path d="M15 9h1.5a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0v-6.5l-2.5-2.5"/><path d="M19 4l2.5 2.5"/>',
  wrench: '<path d="M14.7 6.3a4.5 4.5 0 0 0-5.8 5.8L4 17a2.1 2.1 0 1 0 3 3l4.9-4.9a4.5 4.5 0 0 0 5.8-5.8l-2.4 2.4-2.8-2.8 2.2-2.6z"/>',
  shield: '<path d="M12 3l7.5 3v5.5c0 4.8-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.7-7.5-9.5V6L12 3z"/><path d="M9.5 12.2l1.8 1.8 3.6-3.8"/>',
  chart: '<path d="M4 19h16"/><rect x="6" y="11" width="3" height="8" rx="1"/><rect x="11" y="7" width="3" height="12" rx="1"/><rect x="16" y="4" width="3" height="15" rx="1"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  camera: '<path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8z"/><circle cx="12" cy="13" r="3.5"/>',
  scan: '<path d="M4 7V5a1 1 0 0 1 1-1h2"/><path d="M20 7V5a1 1 0 0 0-1-1h-2"/><path d="M4 17v2a1 1 0 0 0 1 1h2"/><path d="M20 17v2a1 1 0 0 1-1 1h-2"/><path d="M7 12h10"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="M8.5 12.3l2.3 2.3 4.7-4.8"/>',
  alert: '<path d="M12 3L2.5 19.5h19L12 3z"/><path d="M12 9.5v4.5"/><circle cx="12" cy="16.8" r=".7" fill="currentColor"/>',
  bell: '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 8.5-3 8.5h18s-3-1.5-3-8.5"/><path d="M10 19.5a2.2 2.2 0 0 0 4 0"/>',
  calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M16 2.5v4M8 2.5v4M3 10h18"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>',
  unlock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 7.6-1.7"/>',
  eye: '<path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 10.6a2.5 2.5 0 0 0 3.4 3.4"/><path d="M6.3 6.5C4 8.2 2.5 10.6 2 12c1.4 3.4 5 6.5 10 6.5 1.8 0 3.5-.4 5-1.2"/><path d="M9.9 5.7A10.7 10.7 0 0 1 12 5.5c5 0 8.6 3.1 10 6.5-.5 1.3-1.4 2.7-2.6 3.9"/>',
  chevRight: '<path d="M9 6l6 6-6 6"/>',
  chevLeft: '<path d="M15 6l-6 6 6 6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
  moon: '<path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a6.8 6.8 0 0 0 11 11z"/>',
  download: '<path d="M12 3v12"/><path d="M7.5 11.5L12 16l4.5-4.5"/><path d="M4 19h16"/>',
  upload: '<path d="M12 15V3"/><path d="M7.5 7.5L12 3l4.5 4.5"/><path d="M4 19h16"/>',
  share: '<path d="M12 15V3"/><path d="M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
  trash: '<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13"/><path d="M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"/>',
  edit: '<path d="M15.5 4.5l4 4L8 20H4v-4L15.5 4.5z"/>',
  refresh: '<path d="M20 11a8 8 0 1 0 2 5.3"/><path d="M20 4v7h-7"/>',
  droplet: '<path d="M12 2.8C12 2.8 5.5 10 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10 12 2.8 12 2.8z"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/><path d="M18.5 16l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z"/>',
  gauge: '<path d="M4.5 16.5a8.5 8.5 0 1 1 15 0"/><path d="M12 13l4-4"/><circle cx="12" cy="13.5" r="1.5"/>',
  file: '<path d="M6 3h8l5 5v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v5h5"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18M7 15h4"/>',
  phone: '<path d="M6.6 3.6l3.2 2.4-1.6 3a12 12 0 0 0 6.8 6.8l3-1.6 2.4 3.2-1.8 2.4c-.9 1-2.5 1.3-3.9.7A17.8 17.8 0 0 1 3.5 9.3c-.6-1.4-.3-3 .7-3.9l2.4-1.8z"/>',
  note: '<path d="M5 4h14a1 1 0 0 1 1 1v10l-5 5H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M15 20v-5h5"/><path d="M8 9h8M8 13h5"/>',
  tag: '<path d="M20 12l-8 8-9-9V3h8l9 9z"/><circle cx="7.5" cy="7.5" r="1.3" fill="currentColor"/>',
  backspace: '<path d="M21 6H9l-6 6 6 6h12a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1z"/><path d="M12 10l4 4M16 10l-4 4"/>',
  trendUp: '<path d="M4 16l6-6 4 4 6-7"/><path d="M15 7h5v5"/>',
  trendDown: '<path d="M4 8l6 6 4-4 6 7"/><path d="M15 17h5v-5"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 16l-5-5-6 6-3-3-4 4"/>',
  tire: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.2"/><path d="M12 3.5v5.3M12 15.2v5.3M3.5 12h5.3M15.2 12h5.3"/>',
  bolt: '<path d="M13 2.5L5.5 13H12l-1 8.5L18.5 11H12l1-8.5z"/>',
  wind: '<path d="M3 8h11a2.5 2.5 0 1 0-2.5-2.5"/><path d="M3 12h15a2.5 2.5 0 1 1-2.5 2.5"/><path d="M3 16h8a2 2 0 1 1-2 2"/>',
  chain: '<path d="M9.5 14.5l5-5"/><path d="M7.5 16.5a3.5 3.5 0 0 1 0-5l2-2a3.5 3.5 0 0 1 5 0"/><path d="M16.5 7.5a3.5 3.5 0 0 1 0 5l-2 2a3.5 3.5 0 0 1-5 0"/>',
};

export function icon(name, cls = '') {
  const p = PATHS[name] || PATHS.alert;
  const el = svg(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`);
  if (cls) el.setAttribute('class', cls);
  return el;
}

/** Minh họa kiểu xe (xe số / xe tay ga / xe côn tay) dùng cho Onboarding & Hero */
export function bikeSvg(type = 'underbone', cls = '') {
  const shapes = {
    underbone: `<svg viewBox="0 0 120 68" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="24" cy="48" r="14"/><circle cx="24" cy="48" r="4"/>
      <circle cx="96" cy="48" r="14"/><circle cx="96" cy="48" r="4"/>
      <path d="M14 31h28l11 9h14l10-18h10"/>
      <path d="M24 48l16-14h18l10 14"/>
      <path d="M74 16l9-4 5 7"/><path d="M84 22l12 26"/>
      <path d="M40 48h28"/><path d="M82 36c6-4 14-4 20 0"/>
    </svg>`,
    scooter: `<svg viewBox="0 0 120 68" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="26" cy="50" r="12"/><circle cx="26" cy="50" r="3.5"/>
      <circle cx="94" cy="50" r="12"/><circle cx="94" cy="50" r="3.5"/>
      <path d="M14 34c10-6 26-6 38-2l4 14h24l6-24"/>
      <path d="M76 14h12l-3 10"/><path d="M86 24c7 4 12 12 13 20"/>
      <path d="M20 42h36"/><path d="M84 37h17"/>
    </svg>`,
    manual: `<svg viewBox="0 0 120 68" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="24" cy="48" r="14"/><circle cx="24" cy="48" r="4.5"/>
      <circle cx="96" cy="48" r="14"/><circle cx="96" cy="48" r="4.5"/>
      <path d="M12 28l22 4 14-8h26l8 8"/>
      <path d="M24 48l20-16h24l12 16"/>
      <path d="M70 18l11-4 4 6"/><path d="M80 20l16 28"/>
      <path d="M44 48h26"/><path d="M52 38h14"/>
    </svg>`,
  };
  const el = svg(shapes[type] || shapes.underbone);
  if (cls) el.setAttribute('class', cls);
  return el;
}
