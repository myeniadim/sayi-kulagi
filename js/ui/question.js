// Question screen and the feedback sheet.
import { mascot } from './mascot.js';
import { h, icon, num, primary, announce } from './dom.js';
import { play, stop, preload, messageFor } from '../audio.js';
import { choiceInput, typeInput, boxesInput, orderInput } from './inputs.js';
import { diffDigits, diffBoxes } from './diff.js';
import { wordChunks } from '../numbers.js';
import { isWriting, wanted } from '../writing.js';

export const MAX_PLAYS = 2;
let keyHandler = null;
window.addEventListener('keydown', (e) => { if (!e.ctrlKey && !e.metaKey && !e.altKey) keyHandler?.(e); });
export const releaseKeys = () => { keyHandler = null; };

export function topBar({ index, total, part = total ? index / total : 0, onExit, label }) {
  return h('header', { class: 'top' },
    h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Çık, kaldığın yer saklanır', 'data-act': 'exit', onclick: onExit }, icon('close')),
    h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': index, 'aria-label': label || 'İlerleme' },
      h('i', { style: { width: `${100 * part}%` } })),
    h('span', { class: 'count' }, `${Math.min(index + 1, total)}/${total}`));
}

const whole = (t) => t.replace(/-/g, '\u2011'); // "-teen" stays on one line
const PRAISE = ['Doğru!', 'Harika!', 'Süper!', 'Kulağın çok iyi!', 'Aynen öyle!', 'Bravo!'];
const PROMPT = { choice: 'Dinle ve doğru sayıyı seç', boxes: 'Dinlerken kutulara yaz', type: 'Dinle ve sayıyı yaz', spell: 'Harfleri sırayla seç', build: 'Kelimeleri sırayla seç' };

/**
 * o: { q, mode, voice, slow, sep, index, total, plays, onplays(n), next, submit(value) -> feedback|null, proceed(), exit() }
 */
export function questionScreen(o) {
  const { q } = o;
  const limited = o.mode !== 'practice';
  let plays = o.plays || 0;
  let phase = 'ask';
  let busy = false;
  let seq = 0;
  let built = false;
  const g = q.guide; // the help of a first question, see guide.js
  let compare = !!g?.pair; // both options are still to be heard; until then there is nothing to answer

  const hintEl = h('p', { class: 'hint', role: 'status' }, g?.say || PROMPT[q.type]);
  const hint = (t) => { hintEl.textContent = t || (g?.pair && !compare ? 'Şimdi hangisini duydun?' : g?.say) || PROMPT[q.type]; hintEl.classList.toggle('strong', !!t); };

  const input = q.type === 'choice' ? choiceInput(q, () => refresh(), { voice: o.voice })
    : q.type === 'boxes' ? boxesInput(q, () => refresh(), hint, { coach: o.coach })
      : isWriting(q) ? orderInput(q, () => refresh())
        : typeInput(q, () => refresh(), { sep: o.sep });

  const playBtn = h('button', { type: 'button', class: 'playbtn', 'aria-label': 'Sayıyı dinle', 'data-act': 'play', onclick: () => sound(false) }, icon('speaker'));
  const slowBtn = o.slow && h('button', { type: 'button', class: 'slowbtn', 'data-act': 'slow', onclick: () => sound(true) }, icon('tortoise'), h('span', {}, 'Yavaş'));
  const left = limited && h('p', { class: 'left', 'data-left': '' });
  const go = primary(o.mode === 'exam' ? 'Sonraki' : 'Kontrol et', submit, { 'data-act': 'check' });

  function refresh() {
    if (!built) return; // inputs report their first state while the screen is still being put together
    go.disabled = compare || !input.ready();
    if (left) {
      const n = Math.max(0, MAX_PLAYS - plays);
      left.textContent = n ? `${n} dinleme hakkın var` : 'Dinleme hakkın bitti';
      playBtn.disabled = n === 0 && !busy;
    }
  }

  async function sound(slow) {
    if (phase !== 'ask') return;
    if (limited && (busy || plays >= MAX_PLAYS)) return;
    const mine = ++seq;
    const current = () => mine === seq && phase === 'ask' && screen.isConnected;
    let counted = false;
    const run = (isSlow) => play(q.clip, o.voice, {
      slow: isSlow,
      onstart: () => {
        playBtn.classList.remove('pulse');
        hint('');
        if (limited) { counted = true; plays++; o.onplays(plays); refresh(); }
      },
    });
    busy = true;
    input.mark?.(null);
    playBtn.classList.add('on');
    let r = 'ended';
    if (compare && !slow) {
      for (const n of q.options) {
        input.mark(n);
        r = await play(String(n), o.voice, { onstart: () => { playBtn.classList.remove('pulse'); hint(''); } });
        if (!current()) return;
        if (r !== 'ended') break;
        await new Promise((x) => setTimeout(x, 350));
        if (!current()) return;
      }
      input.mark(null);
      if (r === 'ended') await new Promise((x) => setTimeout(x, 450));
      if (!current()) return;
    }
    if (r !== 'blocked' && r !== 'hidden') { compare = false; refresh(); } // without sound he is not locked in either
    if (r === 'ended') r = await run(slow);
    if (slow && current() && ['ended', 'missing', 'offline'].includes(r)) {
      // Slow is only a hint: the normal clip always follows, because the exam has no pauses.
      await new Promise((x) => setTimeout(x, 350));
      if (current()) r = await run(false);
    }
    if (!current()) return;
    busy = false;
    playBtn.classList.remove('on');
    if (r === 'hidden' && counted) { plays--; o.onplays(plays); } // an incoming call must not cost him a listen
    if (r !== 'ended' && r !== 'stopped') {
      playBtn.classList.add('pulse');
      hint(messageFor(r) || 'Dinlemek için hoparlöre dokun.');
    }
    refresh();
  }

  function submit() {
    if (phase !== 'ask' || !input.ready()) return;
    if (o.mode === 'practice' && input.nudge?.()) return;
    phase = 'done';
    stop();
    const value = input.value();
    const fb = o.submit(value);
    if (!fb) return o.proceed();
    const run = o.streak(fb);
    sheet(fb, value, run);
    o.fx?.(!fb.correct ? 'bad' : run >= 5 ? 'good3' : run >= 3 ? 'good2' : 'good');
  }

  function sheet(fb, value, run) {
    const again = h('button', { type: 'button', class: 'replay', 'data-act': 'replay', onclick: () => play(q.clip, o.voice) }, icon('speaker'), h('span', {}, 'Tekrar dinle'));
    const next = primary('Devam', () => { stop(); o.proceed(); }, { 'data-act': 'next' });
    const box = h('section', { class: `sheet ${fb.correct ? 'good' : 'bad'}`, role: 'dialog', 'aria-label': fb.correct ? 'Doğru' : 'Yanlış' },
      mascot(fb.correct ? (run >= 5 ? 'party' : 'happy') : 'kind', 'peek'),
      h('h2', {}, h('span', { class: 'mark' }, icon(fb.correct ? 'check' : 'cross')), fb.correct ? PRAISE[o.index % PRAISE.length] : 'Bu sefer olmadı'),
      fb.correct && run >= 3 ? h('p', { class: 'run' }, `Üst üste ${run} doğru!`) : null,
      h('div', { class: 'truth' },
        fb.correct ? null : h('span', { class: 'lab' }, 'Doğrusu'),
        h('strong', { class: 'big', 'data-truth': q.n, lang: q.word ? 'en' : null }, q.word || num(q.n)),
        q.word ? h('span', { class: 'said' }, num(q.n)) : h('span', { class: 'said', lang: 'en' }, wordChunks(q.n, { and: o.voice === 'uk' }).map((c) => h('span', {}, c + ' ')))),
      fb.correct ? null : h('div', { class: 'yours' }, h('span', { class: 'lab' }, 'Seninki'), yours(q, value)),
      fb.correct ? (g?.won ? h('p', { class: 'tip' }, whole(g.won)) : null) : fb.tip ? h('p', { class: 'tip' }, fb.tip) : null,
      fb.requeued ? h('p', { class: 'soon' }, 'Bu sayı birazdan tekrar gelecek.') : null,
      h('div', { class: 'row' }, again, next));
    screen.append(box);
    screen.classList.add('answered');
    for (const part of screen.querySelectorAll(':scope > .stage, :scope > .side')) part.inert = true;
    announce(fb.correct ? `Doğru. ${g?.won || ''}` : `Olmadı. Doğrusu ${q.word || q.n}. ${fb.tip || ''}`);
    next.focus({ preventScroll: true });
  }

  const screen = h('main', { class: `screen question q-${q.type}`, 'data-type': q.type },
    topBar({ index: o.index, total: o.total, part: o.part, onExit: () => { stop(); o.exit(); } }),
    h('div', { class: 'stage' },
      h('div', { class: 'listen' }, h('div', { class: 'plays' }, playBtn, slowBtn, mascot('hear', 'beside')), left, hintEl),
      input.answer),
    h('div', { class: 'side' }, input.pad, go));

  keyHandler = (e) => {
    if (phase !== 'ask') return;
    const focused = document.activeElement?.matches?.('button:focus-visible');
    if (e.key === 'Enter') { if (!focused) { e.preventDefault(); submit(); } return; }
    if (e.key === ' ' && focused) return;
    if (input.key(e.key)) { e.preventDefault(); if (focused) document.activeElement.blur(); }
  };

  built = true;
  refresh();
  if (g?.pair) for (const n of q.options) preload(String(n), o.voice);
  if (o.next) preload(o.next.clip, o.nextVoice);
  if (o.slow) preload(q.clip, o.voice, true);
  // Autoplay once. When he comes back to a limited question that already started, he decides himself.
  if (!limited || plays === 0) queueMicrotask(() => sound(false));
  else if (plays < MAX_PLAYS) playBtn.classList.add('pulse');
  return screen;
}

function yours(q, value) {
  if (isWriting(q)) {
    const list = Array.isArray(value);
    return h('span', { class: `mine${list ? ' sentence' : ''}`, lang: 'en' }, diffDigits(value, list ? wanted(q, value) : q.word).map((p) =>
      h('span', { class: `part${p.bad ? ' wrong' : ''}${p.gap ? ' gap' : ''}` }, p.gap ? (list ? '\u2003' : '\u2002') : p.t)));
  }
  if (Array.isArray(value)) {
    return h('span', { class: 'mine boxed' }, diffBoxes(value, q.n).map((p) =>
      h('span', { class: `part${p.bad ? ' wrong' : ''}${p.gap ? ' gap' : ''}` }, p.gap ? '\u2003' : p.t)));
  }
  const parts = diffDigits(value, q.n);
  // Grouped when that helps to compare; raw typing of another length stays as he wrote it.
  const grouped = q.type === 'choice' || String(value).length === String(q.n).length;
  let right = parts.filter((p) => !p.gap).length;
  return h('span', { class: 'mine' }, parts.map((p, i) => {
    const space = grouped && i > 0 && !p.gap && right % 3 === 0;
    if (!p.gap) right--;
    return h('span', { class: `part${p.bad ? ' wrong' : ''}${p.gap ? ' gap' : ''}${space ? ' space' : ''}` }, p.gap ? '\u2002' : p.t);
  }));
}
