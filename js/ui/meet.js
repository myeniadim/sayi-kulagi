// First meeting with new words: a number is said, its tile lights up, he touches it. Nothing to read, nothing to skip.
import { h, announce } from './dom.js';
import { play, stop, preload, messageFor } from '../audio.js';
import { topBar } from './question.js';
import { mascot } from './mascot.js';

/** o: { items: [{ clip, big, word, tr? }], total, voice, next(), exit() } */
export function meetScreen(o) {
  const hint = h('p', { class: 'hint', role: 'status' }, 'Dinle ve yanan kutuya dokun');
  let at = -1, heard = false, touched = false;
  const tiles = o.items.map((item, i) => {
    const el = h('button', { type: 'button', class: 'tile', 'data-clip': item.clip, onclick: () => {
      if (i !== at) return; // only the one that is lit
      touched = true;
      el.classList.add('done');
      if (heard) go(); else if (blocked) say();
    } },
    h('span', { class: 'big' }, item.big),
    h('span', { class: 'word', lang: 'en' }, item.word),
    item.tr ? h('span', { class: 'tr' }, item.tr) : null);
    preload(item.clip, o.voice);
    return el;
  });
  let blocked = false;
  /** The word is always heard to the end; a quick finger only waits for it. */
  async function say() {
    const mine = at;
    blocked = false;
    tiles[mine].classList.add('on');
    const r = await play(o.items[mine].clip, o.voice);
    if (mine !== at || !el.isConnected || r === 'stopped') return;
    if (r === 'blocked' || r === 'hidden') { blocked = true; touched = false; tiles[mine].classList.remove('done'); hint.textContent = 'Başlamak için yanan kutuya dokun'; return; }
    hint.textContent = messageFor(r) || 'Dinle ve yanan kutuya dokun';
    heard = true;
    if (touched) go();
  }
  function go() {
    tiles[at]?.classList.remove('on');
    at++; heard = touched = false;
    if (at < tiles.length) { announce(o.items[at].big); setTimeout(() => { if (el.isConnected) say(); }, at ? 180 : 0); return; }
    stop();
    setTimeout(() => { if (el.isConnected) o.next(); }, 350);
  }
  const el = h('main', { class: 'screen meet' },
    topBar({ index: 0, total: o.total, onExit: () => { stop(); o.exit(); } }),
    h('div', { class: 'body' }, mascot('hear', 'large'), hint, h('div', { class: `tiles n${tiles.length}` }, tiles)));
  queueMicrotask(go);
  return el;
}
