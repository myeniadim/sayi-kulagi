// Small DOM helpers and the inline icon set.
import { format } from '../numbers.js';

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v; // only used with the constant SVG strings below
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) if (c != null && c !== false) el.append(c);
  return el;
}

const svg = (body, extra = '', w = 2.4) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}>${body}</svg>`;
const STAR = 'M12 2.8l2.8 5.8 6.4.9-4.6 4.4 1.1 6.3L12 17.2l-5.7 3 1.1-6.3L2.8 9.5l6.4-.9z';
const ICONS = {
  speaker: svg('<path d="M4 9.5v5h3.5L13 19V5L7.5 9.5z" fill="currentColor"/><path d="M16.5 9a4.2 4.2 0 0 1 0 6"/><path d="M19 6.3a8 8 0 0 1 0 11.4"/>'),
  tortoise: svg('<path d="M4.5 15.5a6.5 6.5 0 0 1 13 0z" fill="currentColor"/><path d="M17.5 13.5c.3-1.9 1.3-2.7 2.4-2.7 1.2 0 1.9.9 1.9 2 0 1.7-1.6 2.7-4.3 2.7"/><path d="M7.5 15.5v2.5M14.5 15.5v2.5M4.5 15.5l-1.8.8"/>'),
  back: svg('<path d="M21 5H9.5L3 12l6.5 7H21z"/><path d="M12 9.5l5 5M17 9.5l-5 5"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  left: svg('<path d="M15 5l-7 7 7 7"/>'),
  down: svg('<path d="M6 9.5l6 6 6-6"/>'),
  check: svg('<path d="M5 12.5l4.7 4.7L19.5 7"/>', '', 3.2),
  cross: svg('<path d="M7 7l10 10M17 7L7 17"/>', '', 3.2),
  gear: svg('<path d="M4 7h8M18 7h2M4 17h2M12 17h8"/><circle cx="15" cy="7" r="2.6"/><circle cx="9" cy="17" r="2.6"/>'),
  share: svg('<path d="M12 15V3.5M8 7l4-3.7L16 7"/><path d="M8 10.5H5.5v10h13v-10H16"/>'),
  plus: svg('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>'),
  star: svg(`<path d="${STAR}" fill="currentColor"/>`, 'class="star on"'),
  staroff: svg(`<path d="${STAR}"/>`, 'class="star"'),
  play: svg('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>'),
};
export const icon = (name) => {
  const s = document.createElement('span');
  s.className = 'ico';
  s.innerHTML = ICONS[name];
  return s;
};

export const stars = (n, max = 3) =>
  h('span', { class: 'stars', role: 'img', 'aria-label': `${n} yıldız` },
    Array.from({ length: max }, (_, i) => icon(i < n ? 'star' : 'staroff')));

export const num = (n) => format(n);
export const announce = (text) => { document.getElementById('live').textContent = text; };

/** Primary action button (one per screen). */
export const primary = (label, onclick, props = {}) =>
  h('button', { type: 'button', ...props, class: 'btn primary ' + (props.class || ''), onclick }, label);
export const link = (label, onclick, props = {}) =>
  h('button', { type: 'button', ...props, class: 'link ' + (props.class || ''), onclick }, label);

/** Replace the current screen. */
export function show(el, name) {
  const app = document.getElementById('app');
  app.replaceChildren(el);
  document.body.dataset.screen = name;
  app.scrollTop = 0;
  window.scrollTo(0, 0);
}
