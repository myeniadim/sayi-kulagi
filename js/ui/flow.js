// One lesson, check, exam or review: cards -> questions -> result, saved at every step.
import { show } from './dom.js';
import { cardScreen } from './card.js';
import { questionScreen, releaseKeys } from './question.js';
import { resultScreen } from './result.js';
import { confetti } from './mascot.js';
import { stop, preload, voiceFor, effect, warmEffects } from '../audio.js';
import { createSession } from '../engine.js';
import { findLesson, buildExam, buildReview } from '../content.js';
import { WRITING } from '../writing.js';
import { roundsFor, ruleFor } from '../asks.js';

/** Things the store does not know: which card he was on and how often he played the current question. */
const PLACE = 'sayi-kulagi-place';
export const place = {
  get() { try { return JSON.parse(localStorage.getItem(PLACE)) || {}; } catch { return {}; } },
  set(v) { try { localStorage.setItem(PLACE, JSON.stringify(v)); } catch { /* private mode */ } },
  clear() { try { localStorage.removeItem(PLACE); } catch { /* private mode */ } },
};

/** { id, kind, title, unitId, cards } for a lesson id, 'exam' or 'review'. */
export function describe(id) {
  if (id === 'exam') return { id, kind: 'exam', title: 'Sınav provası', unitId: '', cards: [] };
  if (id === 'review') return { id, kind: 'review', title: 'Tekrar', unitId: '', cards: [] };
  return findLesson(id);
}
const modeOf = (kind) => (kind === 'check' || kind === 'exam' ? kind : 'practice');

/** Session of the saved unfinished lesson, or null. */
export function savedSession(store) {
  const a = store.state.active;
  const info = a && describe(a.lessonId);
  if (!info || !a.session) return null;
  try {
    const session = createSession(null, { mode: modeOf(info.kind), saved: a.session });
    return session.done || !session.current ? null : { info, session };
  } catch { return null; }
}

/** ctx: { store, home() , next(id) } */
export function runLesson(ctx, id) {
  const { store } = ctx;
  const info = describe(id);
  const mode = modeOf(info.kind);
  const saved = savedSession(store);
  let session, card, plays = 0, run = 0; // run: right answers in a row, only for fun
  // Opening another lesson must not throw away an unfinished one before he answers something here.
  let held = false;

  if (saved && saved.info.id === id) {
    session = saved.session;
    const p = place.get();
    card = p.id === id ? p.card ?? info.cards.length : session.index > 0 ? info.cards.length : 0;
    if (p.id === id && p.q === key(session)) plays = p.plays || 0;
  } else {
    const { tags, seen } = store.state;
    const questions = id === 'exam' ? buildExam(Math.random) : id === 'review' ? buildReview(Math.random, tags, seen) : info.build(Math.random, tags);
    session = createSession(questions, { mode });
    card = 0;
    held = !!saved && saved.session.index > 0;
  }
  const save = () => {
    if (held) return;
    store.saveActive(id, session.serialize());
    place.set({ id, card, q: key(session), plays });
  };
  const exit = () => { stop(); releaseKeys(); ctx.home(); };
  const accent = store.state.settings.accent;
  const fx = (name) => { if (store.state.settings.fx) effect(name); };
  if (store.state.settings.fx) warmEffects();
  // Writing teaches the British "and", so "auto" stays British there.
  const voice = (q) => (info.write && accent !== 'us' ? 'uk' : voiceFor(accent, info.unitId, q.id));

  function cards() {
    if (card >= info.cards.length) return ask();
    save();
    releaseKeys();
    show(cardScreen({
      card: info.cards[card], rounds: roundsFor(id, card, info.cards[card], { write: !!info.write }), rule: ruleFor(id, card, info.cards[card]), fx, index: card, total: info.cards.length, exit,
      // Cards name the numbers the British way, so "auto" reads them with the British voice in every unit.
      voice: accent === 'us' ? 'us' : 'uk',
      seen: !!store.state.done[id],
      firstBoxes: id === 'u5l2',
      next: () => { card++; cards(); },
    }), 'card');
    if (card === info.cards.length - 1) preload(session.current.clip, voice(session.current));
  }

  function ask() {
    save();
    const q = session.current;
    show(questionScreen({
      q, mode, plays, exit, voice: voice(q), index: session.index, total: session.total, part: session.progress,
      slow: mode === 'practice' && info.unitId !== '' && info.unitId !== 'u8' && q.n >= 13,
      coach: id === 'u5l2' && !store.state.done[id],
      sep: !/^u[1-4]$/.test(info.unitId),
      fx,
      streak: (fb) => (run = fb.correct ? run + 1 : 0),
      onplays: (n) => { plays = n; save(); },
      submit: (value) => {
        const fb = session.submit(value);
        // Saved as answered at once: closing the app on the feedback sheet must not ask it again.
        session.next();
        plays = 0;
        held = false;
        if (session.done) finish(); else { save(); preload(session.current.clip, voice(session.current)); }
        return mode === 'exam' ? null : fb;
      },
      proceed: () => (session.done ? result() : ask()),
    }), 'question');
  }

  let outcome;
  function finish() {
    outcome = session.result();
    store.finishLesson(id, outcome);
    store.clearActive();
    place.clear();
  }

  function result() {
    releaseKeys();
    const { kind } = info;
    const again = { label: 'Tekrar dene', act: () => ctx.open(id) };
    let next;
    if (kind === 'check' && !outcome.passed) next = again;
    else if (kind === 'exam' && outcome.wrong.length) next = { label: 'Yanlışları çalış', sub: '6 kısa soru', act: () => ctx.open('review') };
    else if (kind === 'exam') next = { label: 'Ana sayfa', act: ctx.home };
    else if (info.write) {
      const l = WRITING.lessons.find((x) => !store.state.done[x.id]);
      next = l ? { label: 'Sıradaki ders', sub: ctx.nameOf(l), act: () => ctx.open(l.id) } : { label: 'Ana sayfa', act: ctx.home };
    } else {
      const l = kind === 'review' ? null : store.nextLesson();
      next = l ? { label: 'Sıradaki ders', sub: ctx.nameOf(l), act: () => ctx.open(l.id) }
        : { label: 'Sınav provası', sub: '10 soru', act: () => ctx.open('exam') };
    }
    show(resultScreen({
      kind, result: outcome, next, best: store.state.examBest,
      voiceOf: (w) => voice({ id: w.id || w.n }),
      home: next.act === ctx.home ? null : ctx.home,
    }), 'result');
    const perfect = outcome.total > 0 && outcome.correct === outcome.total; // all right at the first try
    if (kind === 'check' ? outcome.passed : kind !== 'exam' || outcome.correct * 2 >= outcome.total) fx(perfect ? 'perfect' : 'done');
    if (kind === 'check' ? outcome.passed : outcome.correct >= outcome.total * 0.8) confetti(perfect ? 110 : 44, perfect ? 1500 : 450);
  }

  cards();
}
const key = (session) => (session.current ? `${session.current.id}@${session.index}` : '');
