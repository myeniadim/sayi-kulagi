// "Yazıyla yazma": writing numbers as English words. A side path, apart from the 22 listening lessons
// (so the transfer code, the units and the fast path stay as they are). Pure data and functions, no DOM.
// Two question types:
//   spell  { n, clip, word, letters }  put the letters of one word in order (value: string)
//   build  { n, clip, chips }          put the words of a number in order   (value: array of words)
import { POOL } from './pool.js';
import { toWords, format } from './numbers.js';

// What is hard to remember about each word. Said after a mistake, so short and about the spelling only.
const NOTE = {
  zero: 'z ile başlar: ze + ro.', one: 'Başta w sesi duyarsın ama o ile başlar.', two: 'Ortadaki w okunmaz ama yazılır.', three: 'th ile başlar, sonunda iki e var.',
  four: 'four içinde u var.', five: 'Sonda okunmayan bir e var.', six: 'Üç harf: s, i, x.', seven: 'İki e var: sev + en.', eight: 'Ortadaki gh okunmaz ama yazılır.',
  nine: 'Sonda okunmayan bir e var.', ten: 'Üç harf: t, e, n.', eleven: 'Üç e var: e + lev + en.', twelve: 'v ve e ile biter: twel + ve.',
  thirteen: 'three değişir: thir + teen.', fourteen: 'four aynı kalır: four + teen.', fifteen: 'five değişir: fif + teen.', sixteen: 'six aynı kalır: six + teen.',
  seventeen: 'seven aynı kalır: seven + teen.', eighteen: 'İki t yan yana gelmez: eigh + teen.', nineteen: 'nine aynı kalır: nine + teen.',
  twenty: 'twen + ty.', thirty: 'three değişir: thir + ty.', forty: 'Dikkat, forty içinde u yok: for + ty.', fifty: 'five değişir: fif + ty.', sixty: 'six aynı kalır: six + ty.',
  seventy: 'seven aynı kalır: seven + ty.', eighty: 'Tek t var: eigh + ty.', ninety: 'nine aynı kalır: nine + ty.',
  hundred: 'Sonu red: hund + red.', thousand: 'th ile başlar: thou + sand.', million: 'İki l var: mil + lion.', billion: 'İki l var: bil + lion.',
};
// Letters he is likely to put in by mistake. Filled up with other letters.
const LURE = { one: 'wa', two: 'ou', four: 'eo', forty: 'ue', eight: 'at', eighteen: 'ta', eighty: 'ta', twelve: 'fl', three: 'tr', fifteen: 'vi', fifty: 've', thirteen: 'er', thirty: 'er', nine: 'ay', ninety: 'ia', hundred: 'ai', thousand: 'zi', million: 'ea', billion: 'ea' };
const VALUE = Object.fromEntries([...Array(20).keys(), 20, 30, 40, 50, 60, 70, 80, 90].map((n) => [toWords(n), n]));

export const tokens = (n, and = true) => toWords(n, { and }).split(' ');

const int = (rng, n) => Math.min(n - 1, Math.floor(rng() * n));
export function shuffle(rng, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = int(rng, i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const some = (rng, list, k) => shuffle(rng, list).slice(0, k);

/** At most 12 tiles: two rows of six on the smallest phone. */
function lettersFor(rng, word) {
  const size = Math.min(12, Math.max(6, word.length + 2)), lure = LURE[word] || '';
  const rest = shuffle(rng, [...'aeioudnrsty'].filter((c) => !word.includes(c) && !lure.includes(c)));
  return shuffle(rng, [...word, ...[...lure, ...rest].slice(0, size - word.length)]);
}
const twin = (v) => (v >= 13 && v <= 19 ? (v - 10) * 10 : v >= 30 && v <= 90 && v % 10 === 0 ? v / 10 + 10 : null);
function chipsFor(rng, n) {
  const words = tokens(n), extra = [], end = n % 100;
  const other = twin(end) ?? (end > 20 && end % 10 && end % 11 ? (end % 10) * 10 + Math.floor(end / 10) : null);
  if (other !== null && other >= 13) extra.push(toWords(other));
  for (const w of shuffle(rng, ['hundred', 'thousand', 'million', 'ten'])) if (extra.length < 2 && !words.includes(w)) extra.push(w);
  return shuffle(rng, [...words, ...extra]);
}

const spell = (rng, word, n) => ({ type: 'spell', n, word, clip: VALUE[word] === undefined ? `w-${word}` : String(n), letters: lettersFor(rng, word) });
const spellNumber = (rng, n) => spell(rng, toWords(n), n);
const build = (rng, n) => ({ type: 'build', n, clip: String(n), chips: chipsFor(rng, n) });
const BIG = [['hundred', 100], ['thousand', 1000], ['million', 1e6], ['billion', 1e9]];
const short = (list, max = 8) => list.filter((n) => tokens(n).length <= max);

const tile = (n) => ({ big: format(n), clip: String(n), word: toWords(n) });
const LESSONS = [
  ['y1', '0 – 12', [
    { title: 'Duyduğun gibi yazılmaz', text: 'İngilizcede bazı harfler okunmaz. Dokun, dinle, kelimeye dikkatle bak.', items: [1, 2, 3, 8].map(tile) },
    { title: 'Bunlara da bak', text: 'five ve twelve sonundaki e okunmaz ama yazılır.', items: [4, 5, 11, 12].map(tile) },
  ], (rng) => [...some(rng, [1, 2, 3, 4, 5], 3), 8, ...some(rng, [0, 6, 7, 9, 10], 2), 11, 12].map((n) => spellNumber(rng, n))],
  ['y2', '-teen ve -ty', [
    { title: 'Kökü değişenler', text: 'three burada thir olur, five ise fif olur.', items: [13, 30, 15, 50].map(tile) },
    { title: 'Tuzak: forty', text: 'four ve fourteen u ile yazılır, forty u olmadan. eighty tek t ile.', items: [4, 14, 40, 80].map(tile) },
  ], (rng) => [...some(rng, [16, 17, 19, 60, 70, 90], 2), 20, ...some(rng, [13, 30], 1), ...some(rng, [15, 50], 1), ...some(rng, [18, 80], 1), 14, 40].map((n) => spellNumber(rng, n))],
  ['y3', 'Büyük kelimeler', [
    { title: 'Dört büyük kelime', text: 'Sayı kaç olursa olsun sonlarına s gelmez: two hundred, five million.', items: BIG.map(([word, n], i) => ({ big: format(n), clip: `w-${word}`, word, tr: ['yüz', 'bin', 'milyon', 'milyar'][i] })) },
  ], (rng) => [...BIG.map(([w, n]) => spell(rng, w, n)), ...some(rng, [8, 12, 15, 30, 40], 3).map((n) => spellNumber(rng, n)), spell(rng, ...some(rng, BIG.slice(0, 2), 1)[0])]],
  ['y4', 'Sayıyı yazıya çevir', [
    { title: 'Soldan sağa yaz', text: '21 ile 99 arasında çizgi olur: forty-five. Yüzden sonra and gelir.', items: [{ ...tile(245) }, { ...tile(105) }] },
    { title: 'Bin ve milyon', text: 'Önce soldaki kısmı yaz, sonra thousand ya da million de, sonra kalanı yaz.', items: [{ ...tile(6007) }, { ...tile(42156) }] },
  ], (rng) => [...some(rng, POOL.hundreds, 2), ...some(rng, POOL.hundredsZero, 1), ...some(rng, short(POOL.thousandRound), 1), ...some(rng, short(POOL.thousandsZero, 6), 1),
    ...some(rng, short(POOL.thousandsLong, 6), 1), ...some(rng, short(POOL.millionRound), 1)].map((n) => build(rng, n))],
];

export const WRITING = {
  id: 'y', title: 'Yazıyla yazma',
  lessons: LESSONS.map(([id, title, cards, make]) => ({
    id, title, unitId: '', kind: 'practice', write: true, cards,
    build: (rng = Math.random) => make(rng).map((q, i) => ({ id: `${id}-${i + 1}`, tags: [], ...q })),
  })),
};

// ---------------------------------------------------------------- answers

export const isWriting = (q) => q.type === 'spell' || q.type === 'build';
/** Is a stored question complete enough to show again? */
export const isWhole = (q) => (q.type === 'spell' ? typeof q.word === 'string' && Array.isArray(q.letters) : Array.isArray(q.chips));

/** The accepted words closest to his: "and" is British, leaving it out (all of them) is American. */
export const wanted = (q, given) => tokens(q.n, given.includes('and'));

const sorted = (s) => [...s].sort().join('');
function spellTip(word, given) {
  if (!given) return 'Boş kalmış. Kelimeyi dinle, ilk harften başla.';
  const other = VALUE[given];
  if (other !== undefined) return `${given} yazdın, o ${other} demek.${twin(other) === VALUE[word] ? ` Bu ise ${VALUE[word]}: ${word}.` : ''}`;
  if (sorted(given) === sorted(word)) return `Harfler doğru, sıra karışmış. ${NOTE[word]}`;
  return NOTE[word];
}
function buildTip(q, given) {
  const want = wanted(q, given), full = tokens(q.n);
  if (!given.length) return 'Boş kalmış. Sayının en solundan başla.';
  if (sorted0(given) === sorted0(want)) return 'Kelimeler doğru, sıra karışmış. Sayıyı soldan sağa oku.';
  if (given.filter((w) => w !== 'and').join() === want.filter((w) => w !== 'and').join()) return `and yanlış yerde ya da eksik. Doğrusu: ${full.join(' ')}.`;
  const lost = want.find((w) => given.filter((x) => x === w).length < want.filter((x) => x === w).length);
  const extra = given.find((w) => !want.includes(w));
  if (lost && extra) return `${extra} değil, ${lost} olmalı.`;
  if (lost) return `${lost} eksik kalmış.`;
  return `${extra || 'Bir kelime'} fazla olmuş.`;
}
const sorted0 = (list) => [...list].sort().join();

/** { correct, given, tip } */
export function checkWriting(q, value) {
  if (q.type === 'spell') {
    const given = String(value ?? '').toLowerCase().replace(/[^a-z]/g, ''), correct = given === q.word;
    return { correct, given, tip: correct ? null : spellTip(q.word, given) };
  }
  const given = Array.isArray(value) ? value.map(String) : [], correct = given.join(' ') === wanted(q, given).join(' ');
  return { correct, given: given.join(' '), tip: correct ? null : buildTip(q, given) };
}
