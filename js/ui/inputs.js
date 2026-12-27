// Answer inputs. Each returns { answer, pad, ready(), value(), key(k) -> bool, nudge?() } and calls onchange().
import { h, icon, num, announce } from './dom.js';
import { format } from '../numbers.js';

/** Fires on pointerdown so that quick, overlapping taps of a child are never lost; keyboard users still get click. */
function tap(el, fn) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault(); // keeps focus off the key, so a physical Enter still means "check"
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') return;
    fn();
  });
  el.addEventListener('click', (e) => { if (e.detail === 0 && el.getAttribute('aria-disabled') !== 'true') fn(); });
  return el;
}
const key = (label, fn, props = {}) => tap(h('button', { type: 'button', ...props, class: 'key ' + (props.class || '') }, label), fn);

function digits(onDigit, onBack, left) {
  const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => key(String(d), () => onDigit(String(d)), { 'data-key': d }));
  return h('div', { class: 'digits' }, keys, left || h('span'),
    key('0', () => onDigit('0'), { 'data-key': 0 }),
    key(icon('back'), onBack, { class: 'soft', 'aria-label': 'Sil', 'data-key': 'back' }));
}

function wobble(el) {
  el.classList.remove('wobble');
  void el.offsetWidth;
  el.classList.add('wobble');
}

export function choiceInput(q, onchange, { voice } = {}) {
  let picked = null;
  const buttons = q.options.map((n) => h('button', {
    type: 'button', class: 'choice', 'aria-pressed': 'false', 'data-n': n,
    onclick: () => {
      picked = n;
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(q.options[i] === n)));
      onchange();
    },
  }, num(n), q.guide?.pair ? h('small', { lang: 'en' }, q.guide.pair[n].replace(/^and /, voice === 'us' ? '' : 'and ').replace(/-/g, '\u2011')) : null));
  const long = Math.max(...q.options) >= 1e6;
  return {
    answer: null,
    pad: h('div', { class: `choices${long ? ' long' : ''}${q.options.length === 2 ? ' two' : ''}`, role: 'group', 'aria-label': 'Seçenekler' }, buttons),
    ready: () => picked !== null,
    value: () => picked,
    /** Lights up the option that is being said. */
    mark: (n) => buttons.forEach((b, i) => b.classList.toggle('saying', q.options[i] === n)),
    key(k) {
      const i = Number(k) - 1;
      if (!buttons[i]) return false;
      buttons[i].click();
      return true;
    },
  };
}

/** Letters or whole words to put in order. The tapped tile stays in its place, greyed out, so nothing jumps around. */
export function orderInput(q, onchange) {
  const words = q.type === 'build', items = words ? q.chips : q.letters;
  const ghost = q.guide?.ghost; // the answer in faint letters, he writes over it
  const used = [];
  const out = h('div', { class: `typed order${words ? ' words' : ''}`, role: 'textbox', 'aria-readonly': 'true', 'aria-label': 'Yazdığın', lang: 'en' });
  const add = (i) => { if (!used.includes(i)) { used.push(i); paint(); } };
  const back = () => { used.pop(); paint(); };
  const tiles = items.map((t, i) => key(t, () => add(i), { class: 'tilekey', 'data-tile': t, lang: 'en' }));
  const del = key(icon('back'), back, { class: 'soft del', 'aria-label': 'Sil', 'data-key': 'back' });
  function paint() {
    const picked = used.map((i) => items[i]);
    out.replaceChildren(h('span', {}, words ? picked.map((w) => [h('span', { class: 'w' }, w), ' ']) : picked.join('')), h('i', { class: 'caret' }),
      ghost ? h('span', { class: 'ghost', 'aria-hidden': 'true' }, words ? ghost.slice(used.length).map((w) => [h('span', { class: 'w' }, w), ' ']) : ghost.slice(used.length)) : '');
    out.dataset.value = picked.join(words ? ' ' : '');
    tiles.forEach((el, i) => el.setAttribute('aria-disabled', String(used.includes(i))));
    onchange();
  }
  paint();
  return {
    answer: h('div', { class: 'writing' }, h('p', { class: 'asknum' }, num(q.n)), h('div', { class: 'orderrow' }, out, del)),
    pad: h('div', { class: words ? 'chips' : 'letters', role: 'group', 'aria-label': words ? 'Kelimeler' : 'Harfler' }, tiles),
    ready: () => used.length > 0,
    value: () => (words ? used.map((i) => items[i]) : used.map((i) => items[i]).join('')),
    key(k) {
      if (k === 'Backspace') { back(); return true; }
      const i = words ? -1 : items.findIndex((t, j) => t === k.toLowerCase() && !used.includes(j));
      if (i < 0) return false;
      add(i);
      return true;
    },
  };
}

const MAX_DIGITS = 13;
export function typeInput(q, onchange, { sep: withSep = false } = {}) {
  let text = '';
  const out = h('div', { class: 'typed', role: 'textbox', 'aria-readonly': 'true', 'aria-label': 'Yazdığın sayı' });
  const paint = () => {
    out.replaceChildren(...[...text].map((c) => h('span', { class: c === ',' ? 'sep' : 'd' }, c)), h('i', { class: 'caret' }));
    out.dataset.value = text;
    out.classList.toggle('small', text.length > 10);
    onchange();
  };
  const digit = (d) => {
    if (text.replace(/,/g, '').length >= MAX_DIGITS) return wobble(out);
    text += d;
    paint();
  };
  const back = () => { text = text.slice(0, -1); paint(); };
  const sep = () => { if (text && !text.endsWith(',')) { text += ','; paint(); } };
  const pad = h('div', { class: 'pad' }, digits(digit, back,
    withSep ? key(',', sep, { class: 'soft', 'aria-label': 'Ayraç, istersen kullan', 'data-key': 'sep' }) : null));
  paint();
  return {
    answer: out, pad,
    ready: () => /\d/.test(text),
    value: () => text.replace(/\D/g, ''),
    key(k) {
      if (/^\d$/.test(k)) digit(k);
      else if (k === 'Backspace') back();
      else if (/^[,. ]$/.test(k) && withSep) sep();
      else return false;
      return true;
    },
  };
}

export const SCALE_KEYS = ['billion', 'million', 'thousand'];
export const SCALE_TR = ['milyar', 'milyon', 'bin'];
export const BOX_HINT = 'Bu kutuda 3 rakam olmalı.';

/** The row of three labelled slots and the open box. */
export function boxRow(onselect) {
  const cells = [0, 1, 2, 3].map((i) => {
    const val = h('span', { class: 'val' });
    const el = h(onselect ? 'button' : 'div', { type: onselect ? 'button' : null, class: i === 3 ? 'box open' : 'box', 'data-slot': i },
      val, h('span', { class: 'cap' }, i === 3 ? '' : SCALE_TR[i]));
    if (onselect) tap(el, () => onselect(i));
    return { el, val };
  });
  return {
    el: h('div', { class: 'boxes' }, cells.map((c) => c.el)),
    cells,
    paint(slots, selected) {
      const first = slots.findIndex((s, i) => i < 3 && s !== '');
      const lastClosed = Math.max(...[0, 1, 2].map((i) => (slots[i] !== '' ? i : -1)));
      cells.forEach(({ el, val }, i) => {
        val.textContent = slots[i];
        el.classList.toggle('sel', i === selected);
        el.classList.toggle('filled', i < 3 && slots[i] !== '');
        // A box he jumped over stays visibly empty.
        el.classList.toggle('skipped', i < 3 && slots[i] === '' && first >= 0 && i > first && i < lastClosed);
        if (onselect) el.setAttribute('aria-label', `${i === 3 ? 'Açık kutu' : SCALE_TR[i] + ' kutusu'}: ${slots[i] || 'boş'}`);
      });
    },
  };
}

/** Guided: every box is given but one. He only writes that one, so there are no scale keys yet. */
function oneBoxInput(q, onchange, hint) {
  const at = q.guide.fill, parts = format(q.n, ' ').split(' ');
  const slots = [...Array(4 - parts.length).fill(''), ...parts];
  slots[at] = '';
  let again = false; // after a nudge the next digit starts over
  const row = boxRow(null);
  row.cells.forEach(({ el }, i) => el.classList.toggle('given', i !== at));
  row.cells[at].val.dataset.ghost = q.guide.ghost ? q.guide.ghost.padEnd(3, '_') : '';
  const paint = () => { row.paint(slots, at); row.cells[at].el.classList.toggle('empty', !slots[at]); onchange(); };
  const digit = (d) => {
    hint('');
    if (again) { slots[at] = ''; again = false; }
    if (slots[at].length >= 3) { hint('Bir kutuya en fazla 3 rakam sığar.'); return wobble(row.cells[at].el); }
    slots[at] += d;
    paint();
  };
  const back = () => { hint(''); again = false; slots[at] = slots[at].slice(0, -1); paint(); };
  paint();
  return {
    answer: row.el, pad: h('div', { class: 'pad' }, digits(digit, back)),
    ready: () => slots[at] !== '',
    value: () => [...slots],
    nudge() { // too short: say why, he writes it again
      if (slots[at].length === 3) return false;
      again = true;
      hint(q.guide.fix);
      wobble(row.cells[at].el);
      return true;
    },
    key(k) {
      if (/^\d$/.test(k)) digit(k);
      else if (k === 'Backspace') back();
      else return false;
      return true;
    },
  };
}

export function boxesInput(q, onchange, hint, { coach = false } = {}) {
  if (q.guide?.fill !== undefined) return oneBoxInput(q, onchange, hint);
  const slots = ['', '', '', '']; // milyar, milyon, bin, open box (what is left there = ones)
  let sel = 3;
  let fresh = false; // a box opened for editing: the first digit replaces the old content
  let nudged = false;
  let touched = false;
  const row = boxRow((i) => { sel = i; fresh = i !== 3; hint(''); paint(); });

  const lastClosed = () => Math.max(...[0, 1, 2].map((i) => (slots[i] !== '' ? i : -1)));
  const digit = (d) => {
    hint('');
    if (fresh) { slots[sel] = ''; fresh = false; }
    if (slots[sel].length >= 3) {
      hint('Bir kutuya en fazla 3 rakam sığar.');
      return wobble(row.cells[sel].el);
    }
    slots[sel] += d;
    if (sel !== 3 && slots[sel].length === 3) sel = 3; // repaired: back to the open box
    paint();
  };
  const back = () => {
    hint('');
    fresh = false;
    if (sel === 3 && slots[3] === '') { // undo the last scale key
      const i = lastClosed();
      if (i >= 0) { slots[3] = slots[i]; slots[i] = ''; }
    } else if (slots[sel] === '') sel = 3;
    else slots[sel] = slots[sel].slice(0, -1);
    paint();
  };
  const scale = (i) => {
    hint('');
    if (slots[sel] === '') { sel = i; fresh = true; return paint(); } // nothing written yet: open that box
    if (sel !== i) { const v = slots[i]; slots[i] = slots[sel]; slots[sel] = sel === 3 ? '' : v; }
    sel = 3; fresh = false;
    paint();
    announce(`${slots[i]} ${SCALE_TR[i]}`);
    const el = row.cells[i].el;
    el.classList.remove('drop'); void el.offsetWidth; el.classList.add('drop');
  };
  const scaleKeys = SCALE_KEYS.map((w, i) => key(w, () => scale(i), { class: 'scale', 'data-key': w }));
  const pad = h('div', { class: 'pad with-scales' }, digits(digit, back), h('div', { class: 'scales' }, scaleKeys));

  function paint() {
    row.paint(slots, sel);
    const closed = lastClosed();
    // While he writes on, only lower scales can follow. While he edits a box, every key can move it.
    scaleKeys.forEach((k, i) => k.setAttribute('aria-disabled', String(sel === 3 && i <= closed)));
    // First lesson with boxes: say the next step and light up the scale keys when it is their turn.
    if (coach && sel === 3 && touched) {
      const open = slots[3] !== '';
      pad.classList.toggle('turn', open && closed < 0);
      if (open && closed < 0) hint('Şimdi duyduğun büyük kelimeye bas.');
      else if (!open && closed >= 0) hint('Kutu kapandı. Kalan kutulara 000 yaz.');
    }
    onchange();
  }
  paint();
  touched = true;
  return {
    answer: row.el, pad,
    ready: () => slots.some((s) => s !== ''),
    value: () => [...slots],
    /** Practice only, once: point at the first box that is too short. Returns true when it stopped the submit. */
    nudge() {
      if (nudged) return false;
      const first = slots.findIndex((s) => s !== '');
      const bad = slots.findIndex((s, i) => i > first && s.length < 3);
      if (bad < 0) return false;
      nudged = true;
      sel = bad; fresh = true;
      paint();
      hint(BOX_HINT);
      wobble(row.cells[bad].el);
      return true;
    },
    key(k) {
      const s = { b: 0, m: 1, t: 2 }[k.toLowerCase()];
      if (/^\d$/.test(k)) digit(k);
      else if (k === 'Backspace') back();
      else if (s !== undefined) { if (scaleKeys[s].getAttribute('aria-disabled') !== 'true') scale(s); }
      else return false;
      return true;
    },
  };
}
