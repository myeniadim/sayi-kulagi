// Progress in localStorage. Works (for this visit only) when storage is blocked or broken.
// Additions to the contract in docs/SPEC.md:
//   .saveActive(lessonId, session)  session = object with serialize() or its JSON; lessonId may be 'exam' or 'review'
//   .setSettings({ accent, fast })  .save()  .reset()  .persistent (false: nothing can be stored on this device)
//   .state.tries { checkId: n }     a check that is not passed stays open; after the second try it counts as done
//                                   anyway (with the stars he got), so he never gets stuck before the exam
//   .finishLesson() saves and clears .active when it belongs to this lesson
//   .importCode() result also has { added: number of newly done lessons }
import { UNITS, FAST_PATH } from './content.js';

const KEY = 'sayi-kulagi';
const LESSONS = UNITS.flatMap((u) => u.lessons);
const IDS = LESSONS.map((l) => l.id);
const TAGS = ['teen_ty', 'zero_pad', 'missing_group', 'extra_digit', 'scale', 'digit_order', 'hundred', 'other'];
const SEEN_MAX = 200, TAG_MAX = 8, DECAY = 0.75, FORGET = 0.25;

const fresh = () => ({ done: {}, examBest: null, tags: {}, seen: [], active: null, tries: {}, settings: { accent: 'auto', fast: false } });
const isObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const whole = (x, max) => Number.isInteger(x) && x >= 0 && x <= max;

/** Keeps every valid part of what was stored and drops the rest. */
function clean(raw) {
  const s = fresh();
  if (!isObject(raw)) return s;
  if (isObject(raw.done)) for (const id of IDS) if (isObject(raw.done[id])) s.done[id] = { stars: whole(raw.done[id].stars, 3) ? raw.done[id].stars : 1 };
  if (whole(raw.examBest, 10)) s.examBest = raw.examBest;
  if (isObject(raw.tags)) for (const t of TAGS) if (Number.isFinite(raw.tags[t]) && raw.tags[t] > 0) s.tags[t] = Math.min(TAG_MAX, raw.tags[t]);
  if (Array.isArray(raw.seen)) s.seen = [...new Set(raw.seen.filter((n) => Number.isSafeInteger(n) && n >= 0))].slice(-SEEN_MAX);
  if (isObject(raw.tries)) for (const id of IDS) if (whole(raw.tries[id], 99)) s.tries[id] = raw.tries[id];
  const a = raw.active;
  if (isObject(a) && [...IDS, 'exam', 'review'].includes(a.lessonId) && isObject(a.session)) s.active = { lessonId: a.lessonId, session: a.session };
  if (isObject(raw.settings)) {
    if (['auto', 'uk', 'us'].includes(raw.settings.accent)) s.settings.accent = raw.settings.accent;
    s.settings.fast = raw.settings.fast === true;
  }
  return s;
}

// ---------------------------------------------------------------- transfer code
// 40 bits = 8 Crockford characters: version 3 | done lessons 22 | exam 4 (0 = none, best + 1) | CRC-11.

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_VERSION = 1;
const bitsOf = (v, len) => Array.from({ length: len }, (_, i) => Math.floor(v / 2 ** (len - 1 - i)) % 2);
const valueOf = (bits) => bits.reduce((a, b) => a * 2 + b, 0);
function crc11(bits) {
  let r = 0x5a5;
  for (const b of bits) { const top = ((r >> 10) & 1) ^ b; r = (r << 1) & 0x7ff; if (top) r ^= 0x385; }
  return r;
}
function encode(done, best) {
  const data = [...bitsOf(CODE_VERSION, 3), ...IDS.map((id) => (done[id] ? 1 : 0)), ...bitsOf(best === null ? 0 : best + 1, 4)];
  const all = [...data, ...bitsOf(crc11(data), 11)];
  let out = '';
  for (let i = 0; i < 40; i += 5) out += ALPHABET[valueOf(all.slice(i, i + 5))];
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}
function decode(str) {
  const text = String(str ?? '').toUpperCase().replace(/İ/g, 'I').replace(/[\s\-–—_.]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (text.length !== 8) return { error: 'Kod 8 harf ve rakamdan oluşur. Eksik ya da fazla var mı?' };
  const wrong = { error: 'Bu kod doğru görünmüyor. Harfleri tek tek kontrol et.' };
  const vals = [...text].map((c) => ALPHABET.indexOf(c));
  if (vals.includes(-1)) return wrong;
  const all = vals.flatMap((v) => bitsOf(v, 5)), data = all.slice(0, 29);
  const exam = valueOf(all.slice(25, 29));
  if (valueOf(all.slice(29)) !== crc11(data) || valueOf(all.slice(0, 3)) !== CODE_VERSION || exam > 11) return wrong;
  return { done: IDS.filter((_, i) => all[3 + i]), best: exam ? exam - 1 : null };
}

// ---------------------------------------------------------------- store

function browserStorage() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

export function createStore(storage = browserStorage()) {
  let state = fresh(), persistent = false;
  try { state = clean(JSON.parse(storage.getItem(KEY))); } catch { /* missing, blocked or damaged: start empty */ }

  const save = () => {
    try { storage.setItem(KEY, JSON.stringify(state)); persistent = true; } catch { persistent = false; }
    return persistent;
  };
  save();

  const learn = (result) => {
    const answered = Array.isArray(result.answered) ? result.answered : [];
    for (const a of answered) if (a.correct) for (const t of a.tags || []) if (state.tags[t]) {
      state.tags[t] *= DECAY;
      if (state.tags[t] < FORGET) delete state.tags[t];
    }
    for (const w of result.wrong || []) if (TAGS.includes(w.tag)) state.tags[w.tag] = Math.min(TAG_MAX, (state.tags[w.tag] || 0) + 1);
    const ns = [...answered, ...(result.wrong || [])].map((a) => a.n).filter((n) => Number.isSafeInteger(n));
    const now = new Set(ns);
    state.seen = [...state.seen.filter((n) => !now.has(n)), ...now].slice(-SEEN_MAX);
  };

  return {
    get state() { return state; },
    get persistent() { return persistent; },
    save,

    finishLesson(id, result) {
      const stars = whole(result.stars, 3) ? result.stars : 0;
      if (id === 'exam') {
        const score = result.total ? Math.round((10 * result.correct) / result.total) : 0;
        state.examBest = Math.max(state.examBest ?? 0, Math.min(10, score));
      } else if (IDS.includes(id)) {
        const lesson = LESSONS.find((l) => l.id === id);
        if (lesson.kind === 'check') state.tries[id] = Math.min(99, (state.tries[id] || 0) + 1);
        if (lesson.kind === 'practice' || result.passed || state.tries[id] >= 2 || state.done[id]) {
          state.done[id] = { stars: Math.max(stars, state.done[id]?.stars || 0) };
        }
      }
      learn(result);
      if (state.active?.lessonId === id) state.active = null;
      save();
    },

    saveActive(lessonId, session) {
      state.active = { lessonId, session: typeof session?.serialize === 'function' ? session.serialize() : session };
      save();
    },
    clearActive() { state.active = null; save(); },

    setSettings(patch) {
      state.settings = clean({ settings: { ...state.settings, ...patch } }).settings;
      save();
    },
    reset() { state = { ...fresh(), settings: state.settings }; save(); },

    /** First lesson that is not done yet; null when the path is finished (then: the exam). */
    nextLesson() {
      const path = state.settings.fast ? FAST_PATH : IDS;
      const id = path.find((x) => !state.done[x]);
      return id ? LESSONS.find((l) => l.id === id) : null;
    },
    unitProgress(unitId) {
      const lessons = UNITS.find((u) => u.id === unitId)?.lessons || [];
      return { done: lessons.filter((l) => state.done[l.id]).length, total: lessons.length };
    },

    exportCode: () => encode(state.done, state.examBest),
    importCode(str) {
      const got = decode(str);
      if (got.error) return { ok: false, error: got.error };
      let added = 0;
      for (const id of got.done) if (!state.done[id]) { state.done[id] = { stars: 1 }; added++; }
      if (got.best !== null) state.examBest = Math.max(state.examBest ?? 0, got.best);
      save();
      return { ok: true, added };
    },
  };
}
