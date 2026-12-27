// Fenek, a desert fox that is all ears. Drawn here as inline SVG; moods differ only in eyes, mouth, arms and motion.
import { h } from './dom.js';

const EYES = {
  open: '<g class="m-eyes" fill="#3b2a1a"><circle cx="46" cy="66" r="4.6"/><circle cx="74" cy="66" r="4.6"/><g fill="#fff"><circle cx="47.6" cy="64.4" r="1.5"/><circle cx="75.6" cy="64.4" r="1.5"/></g></g>',
  smile: '<g fill="none" stroke="#3b2a1a" stroke-width="3.2" stroke-linecap="round"><path d="M41 67q5-6.5 10 0"/><path d="M69 67q5-6.5 10 0"/></g>',
};
const MOUTH = {
  small: '<path d="M55 82q5 4.5 10 0" fill="none" stroke="#3b2a1a" stroke-width="2.6" stroke-linecap="round"/>',
  big: '<path d="M52 80.5h16q-1 9.5-8 9.5t-8-9.5z" fill="#8a3324"/><path d="M56 87.6q4-3 8 0-1.7 2.4-4 2.4t-4-2.4z" fill="#f58f86"/>',
};
const PAWS = {
  down: '<g fill="#f3a63b"><ellipse cx="46" cy="113" rx="7" ry="5"/><ellipse cx="74" cy="113" rx="7" ry="5"/></g>',
  up: '<g stroke="#f3a63b" stroke-width="9" stroke-linecap="round"><path d="M39 100L25 86"/><path d="M81 100L95 86"/></g>',
  cheek: '<g stroke="#f3a63b" stroke-width="9" stroke-linecap="round"><path d="M39 104L28 93"/><path d="M80 105L84 90"/></g>',
};
const MOODS = { hear: ['open', 'small', 'down'], hi: ['open', 'small', 'up'], happy: ['smile', 'big', 'down'], kind: ['open', 'small', 'cheek'], party: ['smile', 'big', 'up'] };

/** mood: 'hear' (ears move while a number plays, see app.css) | 'hi' | 'happy' | 'kind' (after a mistake) | 'party'. Decoration only: hidden from screen readers. */
export function mascot(mood, cls = '') {
  const [eyes, mouth, paws] = MOODS[mood];
  return h('span', { class: `mascot ${mood} ${cls}`, 'aria-hidden': 'true', html: `<svg viewBox="0 0 120 120">
<g class="m-ear l"><path d="M43 52C22 44 8 24 9 5c20 3 38 18 45 40z" fill="#f3a63b"/><path d="M41 46C27 39 17 26 16 13c13 4 25 15 31 29z" fill="#ffd9c7"/></g>
<g class="m-ear r"><path d="M77 52c21-8 35-28 34-47-20 3-38 18-45 40z" fill="#f3a63b"/><path d="M79 46c14-7 24-20 25-33-13 4-25 15-31 29z" fill="#ffd9c7"/></g>
<path d="M38 118c-3-20 6-30 22-30s25 10 22 30z" fill="#f3a63b"/><path d="M48 118c-1-13 4-20 12-20s13 7 12 20z" fill="#fff3dd"/>
${paws === 'cheek' ? '' : PAWS[paws]}
<path d="M60 37c21 0 33 12 33 28 0 15-15 28-33 28S27 80 27 65c0-16 12-28 33-28z" fill="#f3a63b"/>
<path d="M28 68c9-3 20 0 26 6 4-3 8-3 12 0 6-6 17-9 26-6-2 14-15 25-32 25S30 82 28 68z" fill="#fff3dd"/>
<g fill="#f9b7a0" opacity=".85"><ellipse cx="37" cy="76" rx="4.6" ry="3"/><ellipse cx="83" cy="76" rx="4.6" ry="3"/></g>
${paws === 'cheek' ? PAWS.cheek : ''}${EYES[eyes]}<path d="M55.5 73.5h9q-1 5-4.5 5t-4.5-5z" fill="#3b2a1a"/>${MOUTH[mouth]}</svg>` });
}

const COLORS = ['#ffc83d', '#f3a63b', '#4fb286', '#5aa9e6', '#f58f86'];
/** Falls once and removes itself. Nothing for people who asked for less motion. */
export function confetti(n = 44, spread = 450) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelector('.confetti')?.remove();
  const r = (a, b) => a + Math.random() * (b - a);
  const box = h('div', { class: 'confetti', 'aria-hidden': 'true' }, Array.from({ length: n }, (_, i) => h('i', {
    style: { left: `${r(2, 98)}%`, background: COLORS[i % COLORS.length], '--x': `${r(-60, 60)}px`, '--r': `${r(240, 900)}deg`, 'animation-delay': `${r(0, spread)}ms`, 'animation-duration': `${r(1500, 2500)}ms` },
  })));
  document.body.append(box);
  setTimeout(() => box.remove(), spread + 2750);
}
