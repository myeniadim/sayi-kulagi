// Session (queue, scoring, resume) and diagnosis of wrong answers. Pure logic, no DOM.
// Additions to the contract in docs/SPEC.md:
//   session.answered  -> true between submit() and next(). A second submit() in that state returns the same feedback.
//   session.progress  -> 0..1, never goes back (requeued questions count when they are settled). Good for the bar.
//   session.mode, session.questions (the first-attempt questions)
//   .index / .total   -> place in the queue; .total grows by one when a missed question is put back.
//   .current.retry    -> true on the second try (options come in another order).
//   feedback.given    -> digit string ('' = empty); for boxes the boxes joined, plus feedback.givenBoxes.
//   feedback.requeued -> true when this question will come back.
//   result().answered -> [{ n, tags, correct }] first attempts (progress.js uses it).
//   .serialize() after submit() but before next() stores the state after next(): resuming never asks an
//   answered question again. If that was the last one, the resumed session is .done.
//   result().wrong items also carry the question id (same voice in the result list).
//   passed: check/exam >= 80 %, practice always true. Practice gives at least 1 star.
import { groups, format, toWords } from './numbers.js';
import { teenTwin } from './content.js';
import { checkWriting, isWriting, isWhole } from './writing.js';

// ---------------------------------------------------------------- answers

const digitsOnly = (v) => String(v ?? '').replace(/\D/g, '');

/** What must stand in the four boxes: ['', '4', '005', '020']. */
export function expectedBoxes(n) {
  const parts = format(n, ' ').split(' ');
  return [...Array(4 - parts.length).fill(''), ...parts];
}
const toBoxes = (v) => Array.from({ length: 4 }, (_, i) => digitsOnly(v[i]));

/** Strict: 0045 is not 45, and every box after the first needs its 3 digits. */
export function isCorrect(n, given) {
  if (Array.isArray(given)) { const e = expectedBoxes(n); return toBoxes(given).every((b, i) => b === e[i]); }
  return digitsOnly(given) === String(n);
}

// ---------------------------------------------------------------- tips (max ~14 words, no suffix on a number)

const BOX = ['Milyar kutusu', 'Milyon kutusu', 'Bin kutusu', 'Son kutu'];
const TO_BOX = ['Milyar kutusuna', 'Milyon kutusuna', 'Bin kutusuna', 'Son kutuya'];
const IN_BOX = ['Milyar kutusunda', 'Milyon kutusunda', 'Bin kutusunda', 'Son kutuda'];
const SCALE = ['billion', 'million', 'thousand', ''];
const SCALE_TR = ['milyar', 'milyon', 'bin', ''];
const ZEROS = [9, 6, 3, 0];

const TIPS = {
  empty: () => 'Boş kalmış. Tekrar dinle ve duyduğun ilk sayıyı yaz.',
  teen({ v }) {
    const r = v % 100, t = teenTwin(r);
    return r < 20
      ? `${toWords(r)} duydun: ${r}.${r === 12 ? '' : ' Sonu uzundur.'} ${toWords(t)} ise ${t} olur.`
      : `${toWords(r)} duydun: ${r}.${r === 20 ? '' : ' Sonu kısadır.'} ${toWords(t)} ise ${t} olur.`;
  },
  pad: ({ i, v, e }) => `${BOX[i]} 3 rakam ister: ${v} değil, ${e} yaz.`,
  padSide: ({ i, e, w }) => `Sıfır başa gelir. ${BOX[i]} ${w} değil, ${e} olmalı.`,
  padTens: ({ i, v, e }) => `${IN_BOX[i]} ${toWords(v)} var, yani ${v}. Doğrusu ${e}.`,
  padMany: ({ i, e }) => `${IN_BOX[i]} fazla sıfır var. Tam 3 rakam yaz: ${e}.`,
  skipped: ({ i }) => (i === 3 ? 'Ses erken bitti. Son kutu boş kalmaz, 000 yaz.' : `${SCALE[i]} hiç söylenmedi. ${TO_BOX[i]} 000 yaz.`),
  tail: ({ i }) => `${SCALE[i]} dedikten sonra ses bitti. ${i === 2 ? 'Son kutuya' : 'Kalan kutulara'} 000 yaz.`,
  several: ({ list }) => `${list.map(({ i, e }, k) => `${k ? BOX[i].toLocaleLowerCase('tr') : BOX[i]} ${e}`).join(', ')} olmalı. Her kutuda 3 rakam olur.`,
  lost: ({ i, e }) => `${BOX[i]} eksik kalmış. Orada ${e} olmalı.`,
  literal: ({ i }) => `${SCALE[i]} için ayrıca 000 yazma, hemen sonraki kutuya geç.`,
  extraBox: () => 'Fazladan bir 000 var. Yalnızca hiç söylenmeyen kutuya 000 yaz.',
  lead: ({ first }) => `Sayının başına 0 yazılmaz. İlk rakam ${first} olmalı.`,
  tooLong: ({ len }) => `Fazla rakam yazdın. Bu sayıda ${len} rakam var, tekrar say.`,
  tooShort: ({ len }) => `Eksik rakam var. Bu sayıda ${len} rakam olmalı, tekrar dinle.`,
  scale: ({ i }) => `${SCALE[i]} duydun, yani ${SCALE_TR[i]}: arkasında ${ZEROS[i]} sıfır var.`,
  scaleStart: ({ i }) => `İlk duyduğun büyük kelime ${SCALE[i]}. Sayı ${SCALE_TR[i]} kutusundan başlar.`,
  zeros: ({ i }) => `Sıfırları say: ${SCALE[i]} için ${ZEROS[i]} sıfır gerekir.`,
  order: ({ v }) => {
    const r = v % 100;
    return `Sıra karışmış. ${toWords(r)}: önce ${Math.floor(r / 10)}, sonra ${r % 10} yaz.`;
  },
  orderAll: ({ e }) => `Rakamlar doğru ama sıra karışmış. Doğru sıra: ${e}.`,
  hundredLiteral: ({ v }) => `${v - (v % 100)} ile ${v % 100} birleşir: ${v}. Fazladan sıfır yazma.`,
  hundredGap: ({ v }) => `hundred sonrası yalnızca ${toWords(v % 10)} var. Ortaya 0 yaz: ${v}.`,
  hundredTens: ({ v }) => `Sonda ${toWords(v % 100)} var, yani ${v % 100}. Doğrusu ${v}.`,
  hundredRound: ({ v }) => `${toWords(v)}: ${v / 100} ve iki sıfır, yani ${v}.`,
  hundredLost: ({ v }) => `${toWords(v - (v % 100))} da vardı. Başa ${Math.floor(v / 100)} yaz: ${v}.`,
  digit: ({ i, d, w }) => `${IN_BOX[i]} ${toWords(d)} vardı: ${w} değil, ${d}.`,
  word: ({ v, w }) => `${toWords(v)} duydun: ${v}. ${toWords(w)} ise ${w} olur.`,
  box: ({ i, e }) => `${IN_BOX[i]} ${e} olmalı. Bir kez daha dinle.`,
  again: ({ n }) => `Sorun değil. Doğrusu ${format(n)}. Bir kez daha yavaşça dinle.`,
};

// ---------------------------------------------------------------- diagnosis

const pad3 = (v) => String(v).padStart(3, '0');
const swapLast = (s) => s.slice(0, -2) + s.at(-1) + s.at(-2);
const sorted = (s) => [...s].sort().join('');

/** Ways to write group i (value v) wrongly: { s, cost, tag, tip, d }. The first one listed wins on equal cost. */
function variants(v, i, first, single) {
  const e = first ? String(v) : pad3(v), out = [{ s: e, cost: 0 }];
  const add = (s, cost, tag, tip, d) => out.push({ s: String(s), cost, tag, tip, d: { i, v, e, w: String(s), ...d } });
  const r = v % 100, h = Math.floor(v / 100);
  if (!v) {
    if (first) return out;
    add('', 1, 'missing_group', 'skipped'); add('0', 1.2, 'missing_group', 'skipped'); add('00', 1.2, 'missing_group', 'skipped');
    return out;
  }
  if (!first && v < 100) {
    add(v, 1, 'zero_pad', 'pad');
    if (v < 10) { add(`0${v}`, 1, 'zero_pad', 'pad', { v: `0${v}` }); add(`0${v}0`, 1, 'zero_pad', 'padSide'); }
    if (v % 10 === 0) add(`00${v / 10}`, 1, 'zero_pad', 'padTens');
    add(String(v).padEnd(3, '0'), 1, 'zero_pad', 'padSide');
    add(`0${e}`, 1.3, 'zero_pad', 'padMany'); add(`00${e}`, 1.4, 'zero_pad', 'padMany');
  }
  const twin = teenTwin(r);
  if (twin !== undefined) {
    const t = h * 100 + twin;
    add(first ? t : pad3(t), 1, 'teen_ty', 'teen');
    if (!first && t < 100) add(t, 2, 'teen_ty', 'teen');
  }
  if (h) {
    const H = String(h);
    if (!r) { add(H, 1, 'hundred', 'hundredRound'); add(`${H}0`, 1, 'hundred', 'hundredRound'); add(`${H}000`, 1, 'hundred', 'hundredRound'); }
    else {
      add(`${H}00${r}`, 1, 'hundred', 'hundredLiteral');
      if (r < 10) { add(H + r, 1, 'hundred', 'hundredGap'); add(`${H}${r}0`, 1, 'hundred', 'hundredGap'); }
      else if (r % 10 === 0) add(`${H}0${r / 10}`, 1, 'hundred', 'hundredTens');
      add(r, 1.6, 'hundred', 'hundredLost'); add(pad3(r), 1.6, 'hundred', 'hundredLost');
    }
  }
  if (r > 12 && e.length > 1 && swapLast(e) !== e) add(swapLast(e), 1.1, 'digit_order', r % 10 ? 'order' : 'orderAll');
  if (e.length === 3) {
    for (const p of [[0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) add(p.map((k) => e[k]).join(''), 1.4, 'digit_order', 'orderAll');
  }
  // one misheard digit; talk about the word he misheard: five/nine, forty/fifty, fifteen/sixteen, two/three hundred
  const L = e.length, word = (a, b) => ['word', { v: a, w: b }];
  for (let k = 0; k < L; k++) for (let c = 0; c < 10; c++) {
    if (String(c) === e[k]) continue;
    const s = e.slice(0, k) + c + e.slice(k + 1), x = Number(s) % 100, d = Number(e[k]);
    let tip = [single ? 'again' : 'box', { n: v }];
    if (single && L < 3 && (s[0] !== '0' || L === 1)) tip = word(v, Number(s));
    else if (d && c && k === L - 3) tip = word(d * 100, c * 100);
    else if (d > 1 && c > 1 && k === L - 2) tip = word(d * 10, c * 10);
    else if (k === L - 1 && r > 9 && r < 20) tip = word(r, x);
    else if (d && c && k === L - 1) tip = single ? word(d, c) : ['digit', { d, w: c }];
    add(s, 1.5, 'other', ...tip);
  }
  if (L > 1) for (let k = 0; k < L; k++) add(e.slice(0, k) + e.slice(k + 1), 1.7, 'other', single ? 'again' : 'box', { n: v }); // a digit left out
  if (!first) add('', 2.5, 'missing_group', 'lost');
  return out;
}

/** Splits typed digits into the groups he probably meant: cheapest combination of known mistakes. */
function explain(n, given) {
  const parts = expectedBoxes(n), from = parts.findIndex((p) => p !== ''), vals = groups(n), memo = new Map();
  const single = from === 3;
  const opts = parts.map((p, i) => (i < from ? null : variants(vals[i], i, i === from, single)));
  const walk = (i, at) => {
    if (i === 4) return at === given.length ? { cost: 0, errs: [] } : null;
    const key = i * 100 + at;
    if (memo.has(key)) return memo.get(key);
    let best = null;
    const gaps = i === 3 ? [''] : ['', '000', '000000'].slice(0, 1 + (3 - i > 1 ? 2 : 1));
    for (const o of opts[i]) {
      if (!given.startsWith(o.s, at)) continue;
      for (const gap of gaps) {
        // Only when the next group is spoken: otherwise 000 really belongs there.
        if (gap && (!vals[i] || !vals[i + 1] || !given.startsWith(gap, at + o.s.length))) continue;
        const tail = walk(i + 1, at + o.s.length + gap.length);
        if (!tail) continue;
        const errs = [...(o.cost ? [o] : []), ...(gap ? [{ cost: 1, tag: 'extra_digit', tip: 'literal', d: { i } }] : []), ...tail.errs];
        const cost = o.cost + (gap ? 1 : 0) + tail.cost;
        if (!best || cost < best.cost - 1e-9) best = { cost, errs };
      }
    }
    memo.set(key, best);
    return best;
  };
  return walk(from, 0);
}

/** From several mistakes pick the one to talk about: known traps before "misheard", then left to right. */
const mainError = (errs) => errs.find((x) => x.tag !== 'other') || errs[0];

/** Two or more short or skipped boxes: naming only one would leave him with a wrong answer again. */
function severalBoxes(errs, lastFull) {
  const real = errs.filter((x) => x.tag !== 'other');
  if (real.length < 2 || !real.every((x) => x.tip === 'pad' || x.tip === 'skipped')) return null;
  if (real.every((x) => x.tip === 'skipped' && x.d.i > lastFull)) return null; // "the sound ended" says it better
  return { tag: real[0].tag, tip: 'several', d: { list: real.map((x) => ({ i: x.d.i, e: x.tip === 'skipped' ? '000' : x.d.e })) } };
}

export function diagnose(n, given) {
  const say = (tag, tip, d) => ({ tag, tip: TIPS[tip](d || {}) });
  const boxes = Array.isArray(given) ? toBoxes(given) : null;
  const g = boxes ? boxes.join('') : digitsOnly(given), e = String(n);
  const want = expectedBoxes(n), from = want.findIndex((p) => p !== ''), vals = groups(n);
  const full = vals.map((v, i) => ({ v, i })).filter((x) => x.v > 0), round = full.length === 1 && from < 3;
  const about = (err) => {
    // Nothing is said after the last full group: talk about the end of the sound, not about one box.
    const last = full.at(-1);
    if (err.tip === 'skipped' && last && err.d.i > last.i) return say(err.tag, 'tail', { i: last.i });
    return say(err.tag, err.tip, err.d);
  };

  if (!g) return say('other', 'empty');
  if (isCorrect(n, given)) return { tag: null, tip: null };

  // The same groups, but in other places: million <-> billion.
  const place = boxes || (g[0] === '0' || g.length > 12 ? null : expectedBoxes(Number(g)));
  if (n >= 1000 && place) {
    const got = place.map((s, i) => ({ v: Number(s), i })).filter((x) => x.v > 0);
    const plain = (x) => (round && x.length === 1 ? [x[0].v, teenTwin(x[0].v % 100)] : [x.map((y) => y.v).join()]);
    const same = round ? got.length === 1 && plain(full).includes(got[0].v) : got.map((x) => x.v).join() === full.map((x) => x.v).join();
    if (same && got[0].i !== from) {
      const shift = got[0].i - from, whole = got.every((x, k) => x.i - full[k].i === shift);
      if (round) { if (got[0].i !== 3) return say('scale', 'scale', { i: from }); }
      else if (boxes || (whole && g.length > e.length)) return say('scale', 'scaleStart', { i: from });
    }
  }

  if (boxes) {
    const errs = [];
    for (let i = 0; i < 4; i++) {
      if (boxes[i] === want[i]) continue;
      if (i < from) { errs.push(Number(boxes[i]) ? from === 3 ? { tag: 'extra_digit', tip: 'tooLong', d: { len: e.length } } : { tag: 'scale', tip: 'scaleStart', d: { i: from } } : { tag: 'extra_digit', tip: 'lead', d: { first: e[0] } }); continue; }
      if (i === from && Number(boxes[i]) === vals[i] && boxes[i]) { errs.push({ tag: 'extra_digit', tip: 'lead', d: { first: e[0] } }); continue; }
      if (i === from && !boxes[i]) { errs.push({ tag: 'missing_group', tip: 'lost', d: { i, e: want[i] } }); continue; }
      errs.push(variants(vals[i], i, i === from, from === 3).slice(1).filter((x) => x.s === boxes[i]).sort((a, b) => a.cost - b.cost)[0]
        || (vals[i] ? { tag: 'other', tip: 'box', d: { i, e: want[i] } } : { tag: 'missing_group', tip: 'skipped', d: { i } }));
    }
    return about(severalBoxes(errs, full.at(-1)?.i ?? 3) || mainError(errs));
  }

  if (g[0] === '0' && n > 0 && g.replace(/^0+/, '') === e) return say('extra_digit', 'lead', { first: e[0] });

  // 5 million written with a wrong number of zeros
  if (round) {
    const v = String(vals[from]);
    if (g.startsWith(v) && /^0*$/.test(g.slice(v.length)) && !(v.endsWith('0') && g.length <= v.length)) {
      return say(g.length > e.length ? 'extra_digit' : 'missing_group', g.length > e.length || g.length > v.length ? 'zeros' : 'tail', { i: from });
    }
  }

  // Right number with extra zeros at the end
  if (g.startsWith(e) && /^0+$/.test(g.slice(e.length)) && n >= 1000) return say('extra_digit', 'tooLong', { len: e.length });

  const found = explain(n, g);
  if (found && found.errs.length && found.cost <= 4) return about(severalBoxes(found.errs, full.at(-1)?.i ?? 3) || mainError(found.errs));

  // An extra 000 box: 4 000 005 020 for 4 005 020
  if (place && from < 3) {
    const got = place.filter((s) => Number(s)).map(Number).join();
    if (got === full.map((x) => x.v).join()) {
      if (g.length > e.length) return say('extra_digit', 'extraBox');
      const i = want.findIndex((w, k) => k > from && w === '000' && place[k] !== '000');
      return i < 0 ? say('other', 'again', { n }) : about({ tag: 'missing_group', tip: 'skipped', d: { i } });
    }
  }
  if (g.length === e.length && sorted(g) === sorted(e)) return say('digit_order', 'orderAll', { e: format(n) });
  if (n < 100 && Number(g) < 100 && g[0] !== '0') return say('other', 'word', { v: n, w: Number(g) });
  if (g.length > e.length) return say('extra_digit', 'tooLong', { len: e.length });
  if (g.length < e.length) {
    // whole scale missing at the front or a group not written at all
    return n >= 1000 && e.length - g.length >= 3 ? say('missing_group', 'tooShort', { len: e.length }) : say('other', 'tooShort', { len: e.length });
  }
  if (n >= 1000) {
    const i = want.findIndex((s, k) => s !== place?.[k]);
    if (place && i >= from) return say('other', 'box', { i, e: want[i] });
  }
  return say('other', 'again', { n });
}

// ---------------------------------------------------------------- session

const PASS = 0.8;
const RETRY_DISTANCE = 2;

function restore(saved) {
  const ok = saved && typeof saved === 'object' && Array.isArray(saved.queue) && saved.queue.length > 0
    && saved.queue.every((q) => q && Number.isSafeInteger(q.n) && (['choice', 'boxes', 'type'].includes(q.type) || (isWriting(q) && isWhole(q))) && (q.type !== 'choice' || Array.isArray(q.options)))
    && Number.isInteger(saved.index) && saved.index >= 0 && saved.index <= saved.queue.length && Array.isArray(saved.first)
    && saved.first.length === saved.queue.slice(0, saved.index).filter((q) => !q.retry).length;
  return ok ? JSON.parse(JSON.stringify(saved)) : null;
}

export function createSession(questions, { mode, saved } = {}) {
  const old = restore(saved);
  const s = old || { v: 1, mode: mode || 'practice', queue: questions.map((q) => ({ ...q })), index: 0, first: [] };
  if (!old) s.count = s.queue.length;
  else s.count = s.queue.filter((q) => !q.retry).length;
  let feedback = null;

  const settled = () => {
    const doneRetries = new Set(), open = new Set();
    s.queue.forEach((q, i) => { if (q.retry) (i < s.index || (i === s.index && feedback) ? doneRetries : open).add(q.id); });
    return s.first.filter((f) => !open.has(f.id)).length;
  };

  return {
    get mode() { return s.mode; },
    get questions() { return s.queue.filter((q) => !q.retry); },
    get current() { return s.queue[s.index] || null; },
    get index() { return s.index; },
    get total() { return s.queue.length; },
    get done() { return s.index >= s.queue.length; },
    get answered() { return !!feedback; },
    get progress() { return s.count ? settled() / s.count : 1; },

    submit(value) {
      const q = s.queue[s.index];
      if (!q) return null;
      if (feedback) return feedback;
      const words = isWriting(q) ? checkWriting(q, value) : null;
      const correct = words ? words.correct : isCorrect(q.n, value);
      const why = words ? { tag: null, tip: words.tip } : correct ? { tag: null, tip: null } : diagnose(q.n, value);
      const given = words ? words.given : Array.isArray(value) ? toBoxes(value).join('') : digitsOnly(value);
      feedback = { correct, expected: q.n, given, ...(!words && Array.isArray(value) ? { givenBoxes: toBoxes(value) } : {}), ...why, requeued: false };
      if (!q.retry) {
        s.first.push({ id: q.id, n: q.n, ...(q.word ? { word: q.word } : {}), clip: q.clip, given, tag: why.tag, tags: q.tags || [], correct });
        if (!correct && s.mode === 'practice') {
          const again = { ...q, retry: true, ...(q.options ? { options: [...q.options].reverse() } : {}) };
          delete again.guide; // the second try is without help
          s.queue.splice(Math.min(s.queue.length, s.index + RETRY_DISTANCE), 0, again);
          feedback.requeued = true;
        }
      }
      return feedback;
    },

    /** Moves on after submit(). Returns the next question or null. */
    next() {
      if (feedback) { s.index++; feedback = null; }
      return s.queue[s.index] || null;
    },

    serialize() {
      return JSON.parse(JSON.stringify({ ...s, index: s.index + (feedback ? 1 : 0) }));
    },

    result() {
      const total = s.count, correct = s.first.filter((f) => f.correct).length, share = total ? correct / total : 0;
      let stars = share >= 0.9 ? 3 : share >= 0.75 ? 2 : share >= 0.5 ? 1 : 0;
      if (s.mode === 'practice') stars = Math.max(1, stars);
      return {
        correct, total, stars,
        passed: s.mode === 'practice' || share >= PASS,
        wrong: s.first.filter((f) => !f.correct).map(({ id, n, word, clip, given, tag }) => ({ id, n, ...(word ? { word } : {}), clip, given, tag })),
        answered: s.first.map(({ n, tags, correct: ok }) => ({ n, tags, correct: ok })),
      };
    },
  };
}
