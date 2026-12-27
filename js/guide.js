// How a lesson starts. There is no page to read: he would skip it. Instead
//   MEET   words he cannot know yet: listen, the tile lights up, touch it. No text, a few seconds.
//   GUIDE  the first question carries its own help, the second one does not. A guided question has
//          .guide = { say, won, pair?, fill?, fix?, ghost? }
//            say    the one line under the speaker          won   the rule in one line, shown after a right answer
//            pair   { number: how it sounds }: both options are played before the question
//            fill   index of the only empty box (0 billion .. 3 last); the other boxes are given.  fix = said when it is too short
//            ghost  faint model inside the empty box or line
// Only for a lesson that is not done yet. Pure data and functions, no DOM.
import { tagsOf } from './content.js';
import { toWords, format } from './numbers.js';
import { tokens } from './writing.js';

const num = (...ns) => ns.map((n) => ({ clip: String(n), big: format(n), word: toWords(n) }));
const MEET = {
  u1l1: [num(0, 1, 2, 3), num(4, 5, 6, 7)],
  u1l2: [num(8, 9, 10), num(11, 12)],
  u4l1: [num(100, 300, 700)],
  u5l1: [[['thousand', 1e3, 'bin'], ['million', 1e6, 'milyon'], ['billion', 1e9, 'milyar']].map(([w, n, tr]) => ({ clip: `w-${w}`, big: format(n), word: w, tr }))],
};
export const meetsFor = (id) => MEET[id] || [];

const pair = (words, won) => ({ type: 'choice', pair: words, say: 'Önce farkı dinle', won });
const box = (n, fill, ghost, say, won, fix = say) => ({ type: 'boxes', n, fill, ghost, say, won, fix });
const GUIDE = {
  u2l1: pair({ 13: 'thir-TEEN', 30: 'THIR-ty' }, '-teen uzun biter, -ty kısa biter.'),
  u2l2: pair({ 16: 'six-TEEN', 60: 'SIX-ty' }, 'Sonu uzunsa -teen, kısaysa -ty.'),
  u3l1: pair({ 47: 'forty-SEVEN', 74: 'seventy-FOUR' }, 'Önce onluğu, sonra birliği duyarsın.'),
  u4l2: pair({ 105: 'and FIVE', 150: 'and FIFTY' }, 'five ise 105, fifty ise 150. 105 için ortaya 0 yaz.'),
  u5l2: box(24000, 3, '000', 'Ses bitti: son kutuya 000 yaz', 'Arkada kalan her kutuya 000 yazılır.'),
  u6l1: box(3452, 3, '', 'thousand sonrasını son kutuya yaz', 'İlk kutudan sonra her kutuda 3 rakam olur.', 'Bu kutuda 3 rakam olmalı.'),
  u6l2: box(2345678, 2, '', 'Boş kutuyu dinle ve yaz', 'Sıra hep aynı: milyar, milyon, bin, son kutu.', 'Bu kutuda 3 rakam olmalı.'),
  u7l1: box(4005020, 2, '00', 'Her kutu 3 rakam ister: 005', 'five thousand duydun: bin kutusuna 005.', 'Başına iki sıfır koy: 005.'),
  u7l2: box(5000020, 2, '000', 'thousand duymadın: 000 yaz', 'Hiç söylenmeyen kutuya 000 yazılır.'),
  u8l1: { say: 'Önce yaz, sonra bir daha dinle' },
  y1: { type: 'spell', word: 'eight', say: 'Soluk yazıya bak, harfleri seç', won: 'gh okunmaz ama yazılır.' },
  y2: { type: 'spell', word: 'forty', say: 'Soluk yazıya bak, harfleri seç', won: 'four içinde u var, forty içinde yok.' },
  y3: { type: 'spell', word: 'hundred', say: 'Soluk yazıya bak, harfleri seç', won: 'two hundred: sonuna s gelmez.' },
  y4: { type: 'build', say: 'Soluk yazıya bak, kelimeleri seç', won: 'Sayıyı soldan sağa yaz.' },
};
export const GUIDED = Object.keys(GUIDE);

/** Puts the guided question in the place of the first one of its kind, so the lesson does not get longer. */
export function withGuide(id, questions, rng = Math.random) {
  const g = GUIDE[id];
  if (!g) return questions;
  const list = questions.map((q) => ({ ...q })), { type, n: fixed, word, ...guide } = g;
  if (!type) { list[0].guide = guide; return list; }
  if (type === 'spell' || type === 'build') { // the tiles are made with the question: bring the wanted word to the front
    const at = Math.max(0, list.findIndex((q) => !word || q.word === word));
    const [q] = list.splice(at, 1);
    list.unshift({ ...q, guide: { ...guide, ghost: q.type === 'spell' ? q.word : tokens(q.n) } });
    return list;
  }
  const at = list.findIndex((q) => q.type === type), old = list[at];
  const options = guide.pair && Object.keys(guide.pair).map(Number);
  const n = fixed ?? options[Math.floor(rng() * 2) % 2];
  // The same number later in the lesson takes over the question that had to go.
  list.forEach((q, i) => {
    if (i === at || q.n !== n || (q.type === 'choice' && !old.options)) return;
    list[i] = { ...old, id: q.id, type: q.type };
    if (q.type !== 'choice') delete list[i].options;
  });
  list[at] = { id: old.id, type, n, clip: String(n), tags: tagsOf(n), ...(options ? { options } : {}), guide };
  return list;
}
