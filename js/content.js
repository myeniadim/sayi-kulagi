// Lessons, cards and question builders. Pure data and functions, no DOM.
// Additions to the contract in docs/SPEC.md:
//   tagsOf(n)          -> tags of the traps inside a number (same names as diagnose() in engine.js)
//   hasClip(clip)      -> true when an audio clip exists for this key
//   findLesson(id)     -> Lesson | null
//   weakTags           -> may be an array of tags (weakest first) or the { tag: weight } map of the store
//   rng                -> function returning 0 <= x < 1, default Math.random
import { POOL, WORDS } from './pool.js';
import { groups, toWords, format } from './numbers.js';
import { WRITING } from './writing.js';

const CLIPS = new Set([...Object.values(POOL).flat().map(String), ...Object.keys(WORDS)]);
export const hasClip = (clip) => CLIPS.has(String(clip));

// ---------------------------------------------------------------- traps

/** 13 <-> 30 ... 19 <-> 90, and 12 <-> 20. Undefined for other numbers. */
export function teenTwin(v) {
  if (v === 12) return 20;
  if (v === 20) return 12;
  if (v >= 13 && v <= 19) return (v - 10) * 10;
  if (v >= 30 && v <= 90 && v % 10 === 0) return v / 10 + 10;
  return undefined;
}

const spoken = (n) => { const g = groups(n); return g.slice(Math.max(0, g.findIndex((v) => v > 0))); };
const groupCount = (n) => Math.ceil(String(n).length / 3);

export function tagsOf(n) {
  const g = n ? spoken(n) : [0], rest = g.slice(1), tags = [];
  if (g.some((v) => teenTwin(v % 100) !== undefined)) tags.push('teen_ty');
  if (rest.some((v) => v > 0 && v < 100)) tags.push('zero_pad');
  if (rest.some((v) => v === 0)) tags.push('missing_group');
  if (n >= 1e6 || (n >= 1000 && rest.every((v) => v === 0))) tags.push('scale');
  if (g.some((v) => v >= 100 && (v % 100 < 10 || g.length === 1))) tags.push('hundred');
  if (g.some((v) => v % 100 > 20 && v % 10 && Math.floor(v / 10) % 10 !== v % 10)) tags.push('digit_order');
  if (n >= 100) tags.push('extra_digit');
  return tags.length ? tags : ['other'];
}

// ---------------------------------------------------------------- random helpers

const int = (rng, n) => Math.min(n - 1, Math.floor(rng() * n));
function shuffle(rng, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = int(rng, i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function weightedIndex(rng, weights) {
  let x = rng() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) { x -= weights[i]; if (x < 0) return i; }
  return weights.length - 1;
}
function weightMap(weak) {
  if (Array.isArray(weak)) return Object.fromEntries(weak.map((t, i) => [t, Math.max(1, 3 - i)]));
  return weak && typeof weak === 'object' ? weak : {};
}
/** Draws `count` different numbers; numbers with weak tags come up more often. */
function draw(rng, list, count, weak, taken) {
  const w = weightMap(weak);
  const left = [...new Set(list)].filter((n) => !taken.has(n)), out = [];
  while (out.length < count && left.length) {
    const i = weightedIndex(rng, left.map((n) => 1 + Math.min(3, tagsOf(n).reduce((s, t) => s + (Number(w[t]) || 0), 0))));
    const [n] = left.splice(i, 1);
    taken.add(n); out.push(n);
  }
  return out;
}

// ---------------------------------------------------------------- choice options

// Digits whose English names are easily confused by a beginner.
const SOUNDS = {
  0: [4, 3, 7, 1], 1: [9, 7, 11, 10], 2: [3, 10, 12, 8], 3: [2, 8, 6, 0], 4: [5, 0, 6, 1], 5: [4, 9, 1, 6],
  6: [7, 3, 5, 8], 7: [6, 11, 1, 5], 8: [3, 6, 10, 2], 9: [5, 1, 10, 7], 10: [12, 2, 9, 11], 11: [7, 12, 10, 1], 12: [11, 2, 10, 7],
};

function smallOptions(rng, n, max) {
  const long = (v) => v >= 10;
  const near = SOUNDS[n].filter((v) => v <= max);
  const others = shuffle(rng, Array.from({ length: max + 1 }, (_, i) => i).filter((v) => v !== n && !near.includes(v)));
  const cands = [...near, ...others], out = [n];
  if (long(n)) out.push(cands.find(long)); // never the only two-digit answer
  for (const v of cands) if (out.length < 4 && !out.includes(v)) out.push(v);
  return out;
}

const misheard = (d) => SOUNDS[d].filter((x) => x > 0 && x < 10).slice(0, 2);
/** Written tails that can be mistaken for this one: [[tail, weight]], e.g. 05 -> 50, 47 -> 74, 18 -> 80. */
function tailMistakes(t) {
  const v = Number(t), [a, b] = t, out = [];
  if (!v) return out;
  if (teenTwin(v) !== undefined) out.push([String(teenTwin(v)), 6]);
  if (a === '0') out.push([b + '0', 6]);                                  // five -> fifty
  else if (b === '0' && v > 10) out.push(['0' + a, 5]);                   // fifty -> five
  else if (b !== '0' && a !== b && a !== '1') out.push([b + a, 5]);       // forty-seven -> seventy-four
  if (v === 10 || v === 11) out.push(['12', 1]);
  else if (b !== '0') misheard(b).forEach((d) => out.push([a + d, 1]));
  else misheard(a).filter((d) => d > 1).forEach((d) => out.push([d + '0', 1]));
  return out;
}

/** One mistake in one group of a long number: { i, to, weight, len }; len = the number of digits changes. */
function groupMistakes(n) {
  const parts = format(n, ' ').split(' '), last = parts.length - 1, out = [];
  const add = (i, to, weight, len = false) => out.push({ i, to: String(to), weight, len });
  const round = parts.filter((p) => Number(p)).length === 1;
  parts.forEach((p, i) => {
    const v = Number(p);
    if (!v) { if (!round) add(i, '', 6, true); return; }                  // skipped group forgotten
    if (p.length === 1) misheard(v).forEach((d) => add(i, d, 2));
    else {
      const h = p.length === 3 ? p[0] : '', t = p.slice(-2);
      tailMistakes(t).forEach(([to, w]) => { if (h || to[0] !== '0') add(i, h + to, w); });
      if (t === '00') misheard(h).forEach((d) => add(i, d + t, 2));
    }
    if (i > 0 && v < 100) {
      add(i, String(v).padEnd(3, '0'), 6);                                // 005 -> 500, 020 -> 200
      add(i, v, 5, true);                                                 // 005 -> 5
    }
    if (i > 0 && last < 3) add(i, '000' + p, 5, true);                    // an extra 000 box
  });
  if (round && last < 3) add(last, '000000', 6, true);                    // million -> billion
  if (round && last > 1) add(last, '', 6, true);                          // million -> thousand
  return { parts, list: out };
}

/**
 * Two independent mistakes A and B give the options n, A, B, A+B. Every property is shared by two
 * options, so the right one is never the odd one out and never the "middle" one.
 */
function squareOptions(rng, n) {
  const squares = [];
  const push = (w, ...o) => {
    const v = o.map(Number);
    if (new Set(v).size === 4 && v.every((x) => x > 0 && x < 1e12)) squares.push({ v, w });
  };
  const s = String(n);
  if (s.length === 2) {
    const [a, b] = s;
    for (const c of misheard(b)) {
      if (a !== b && c > 1) push(3, s, b + a, a + c, c + a);
      for (const d of misheard(a)) if (d > 1) push(1, s, d + b, a + c, d + String(c));
    }
  } else if (s.length === 3) {
    const h = s[0], t = s.slice(1);
    for (const g of misheard(h)) {
      for (const [u, w] of tailMistakes(t)) push(w * 2, s, h + u, g + t, g + u);
    }
    // Round hundreds: other round hundreds. Four-digit options would give the answer away before unit 5.
    if (t === '00') return [n, ...shuffle(rng, [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => String(d) !== h)).slice(0, 3).map((d) => d * 100)];
  } else {
    const { parts, list } = groupMistakes(n);
    const build = (...ms) => { const p = [...parts]; ms.forEach((m) => { p[m.i] = m.to; }); return p.join(''); };
    for (const a of list) for (const b of list) {
      if (a.i < b.i && !(a.len && b.len)) push(a.weight * b.weight, s, build(a), build(b), build(a, b));
    }
  }
  return squares[weightedIndex(rng, squares.map((q) => q.w))].v;
}

const twinSquare = (rng, n) => { // 13, 30 and another pair
  const teens = [13, 14, 15].filter((t) => t !== n && t !== teenTwin(n));
  const t = teens[int(rng, teens.length)];
  return [n, teenTwin(n), t, teenTwin(t)];
};

// ---------------------------------------------------------------- questions

function question(rng, prefix, i, type, n, options) {
  const q = { id: `${prefix}-${i + 1}`, type, n, clip: String(n), tags: tagsOf(n) };
  if (type === 'choice') q.options = shuffle(rng, options || squareOptions(rng, n));
  return q;
}

const lower = (n) => Math.floor(n / 10) % 10 === 0 && n % 10 > 0; // 105
const ofPool = (...keys) => keys.flatMap((k) => POOL[k]);
const rest = (n) => spoken(n).slice(1);
const noEmpty = (n) => rest(n).every((v) => v > 0);
const isPad = (n) => noEmpty(n) && rest(n).some((v) => v < 100);
const isSkip = (n) => rest(n).some((v) => v === 0);
const endsEmpty = (n) => n % 1000 === 0;
const front = (n) => Number(format(n, ' ').split(' ')[0]);
const ROUND = ofPool('thousandRound', 'millionRound', 'billionRound');
const ZERO = ofPool('thousandsZero', 'millionsZero', 'billionsZero');
const PAD = ZERO.filter(isPad), SKIP = ZERO.filter((n) => isSkip(n) && rest(n).some((v) => v > 0));
const TWINS = [12, ...ofPool('teens', 'tens')];
const size = (k) => (n) => groupCount(n) === k;
const HUNDREDS = ofPool('hundreds'), HIDDEN = POOL.hundredsZero.filter(lower);
const TENS_END = [...ofPool('hundreds', 'hundredsZero')].filter((n) => n % 10 === 0);
const TEENS_END = HUNDREDS.filter((n) => n % 100 >= 13 && n % 100 <= 19);

/**
 * parts: [[list, count], ...]; types: [['choice', 4], ['type', 4]]
 * order: 'size' = short numbers first, otherwise shuffled.
 */
function builder(id, parts, types, { order, options } = {}) {
  return (rng = Math.random, weakTags = {}) => {
    const taken = new Set();
    let ns = shuffle(rng, parts.flatMap(([list, count]) => draw(rng, list, count, weakTags, taken)));
    if (order === 'size') ns = ns.map((n) => [groupCount(n), n]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    const plan = types.flatMap(([t, c]) => Array(c).fill(t));
    return ns.map((n, i) => question(rng, id, i, plan[i], n, plan[i] === 'choice' && options ? options(rng, n, i) : undefined));
  };
}

// ---------------------------------------------------------------- cards

const TR1 = ['sıfır', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'];
const TR10 = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'];
function turkish(n) {
  if (!n) return TR1[0];
  return groups(n).map((v, i) => {
    if (!v) return '';
    const h = Math.floor(v / 100), t = Math.floor(v / 10) % 10, o = v % 10;
    const w = [h > 1 ? TR1[h] : '', h ? 'yüz' : '', TR10[t], o ? TR1[o] : ''].filter(Boolean).join(' ');
    return i === 2 ? (v === 1 ? 'bin' : `${w} bin`) : [w, ['milyar', 'milyon', '', ''][i]].filter(Boolean).join(' ');
  }).filter(Boolean).join(' ');
}
const BEAT = { 12: '●', 17: '○○●', 70: '●○○' };
const beatOf = (n) => BEAT[n] || (n < 20 ? '○●' : '●○');
/** Tile for a number; `boxes` shows the groups as boxes: 4 | 005 | 020. */
const tile = (n, extra) => {
  const tr = turkish(n);
  return { clip: String(n), big: format(n), word: toWords(n), ...(tr.length <= 32 ? { tr } : {}), ...extra };
};
const tiles = (...ns) => ns.map((n) => tile(n));
const beats = (...ns) => ns.map((n) => tile(n, { beat: beatOf(n) }));
const boxed = (...ns) => ns.map((n) => tile(n, { big: format(n, ' | ') }));
const wordTile = (clip, big, tr) => ({ clip, big, word: WORDS[clip], tr });

const CARDS = {
  u1l1: [
    { title: 'İlk sayılar', text: 'Kutulara dokun ve dinle. İstediğin kadar tekrar dinleyebilirsin.', items: tiles(0, 1, 2, 3) },
    { title: 'Dörtten yediye', text: 'Şimdi bunları dinle. four ve five biraz benzer, dikkat et.', items: tiles(4, 5, 6, 7) },
  ],
  u1l2: [
    { title: 'Sekiz, dokuz, on', text: 'Dokun ve dinle. Sonra sen de yüksek sesle söyle.', items: tiles(8, 9, 10) },
    { title: 'On bir ve on iki', text: 'seven ile eleven benzer. two ile twelve de benzer. Farkı dinle.', items: tiles(7, 11, 2, 12) },
  ],
  u2l1: [
    { title: '-teen mi, -ty mi?', text: '-teen uzun biter, sonu güçlüdür. -ty kısa biter, başı güçlüdür.', items: beats(13, 30, 14, 40) },
    { title: 'Bunlar da karışır', text: 'twelve ile twenty, fifteen ile fifty kolay karışır. Sırayla dinle.', items: beats(12, 20, 15, 50) },
  ],
  u2l2: [
    { title: '16 – 60 ve 17 – 70', text: 'Sonda uzun “tiin” duyarsan -teen. Kısa “ti” duyarsan -ty.', items: beats(16, 60, 17, 70) },
    { title: '18 – 80 ve 19 – 90', text: 'Bazı seslerde -ty, “di” gibi duyulur. Yine kısadır, şaşırma.', items: beats(18, 80, 19, 90) },
  ],
  u3l1: [
    { title: 'Tıpkı Türkçe gibi', text: 'Önce onluğu, sonra birliği duyarsın. Duyduğun sırayla yaz.', items: tiles(21, 34, 58, 99) },
    { title: 'Sırayı karıştırma', text: 'İlk duyduğun rakamı sola yaz. forty-seven 47, seventy-four 74 olur.', items: tiles(47, 74, 26, 62) },
  ],
  u4l1: [
    { title: 'hundred = yüz', text: 'a hundred ve one hundred aynı sayıdır: 100. three hundred ise 300.',
      items: [wordTile('w-a-hundred', '100', 'yüz'), ...tiles(100, 300, 700)] },
    { title: 'and bir rakam değil', text: 'Bazı sesler hundred sonrası and der. Onu yazma, dinlemeye devam et.',
      items: [wordTile('w-and', 'and', 've (yazılmaz)'), ...tiles(245, 618, 950)] },
  ],
  u4l2: [
    { title: 'Ortadaki gizli sıfır', text: 'hundred yüz demek. Sonra tek rakam duyarsan ortaya 0 yaz: 105.', items: tiles(105, 408, 702, 909) },
    { title: '105 mi, 150 mi?', text: 'Son kelimeyi iyi dinle. five duyarsan 105, fifty duyarsan 150.', items: tiles(105, 150, 304, 340) },
  ],
  u5l1: [
    { title: 'Üç büyük kelime', text: 'thousand bin, million milyon, billion milyar demek. Üçünü de dinle.',
      items: [wordTile('w-thousand', format(1e3), 'bin'), wordTile('w-million', format(1e6), 'milyon'), wordTile('w-billion', format(1e9), 'milyar')] },
    { title: 'Dikkat: billion = milyar', text: 'billion, milyon değil milyar demektir. million 6 sıfırlı, billion 9 sıfırlıdır.', items: tiles(1e3, 1e6, 1e9) },
    { title: 'Önce sayı, sonra kelime', text: 'five thousand: önce 5, sonra bin. Arkasına üç sıfır gelir: 5 000.'.replace('5 000', format(5000)), items: tiles(5000, 250000, 7000000, 36000000000) },
  ],
  u5l2: [
    { title: 'Kutulara yazma', text: 'Sayıyı yaz, duyduğun kelimeye bas. Ses bittiyse kalan kutulara 000 yaz.', items: boxed(24000, 7000000, 3000000000) },
    { title: 'Virgül, nokta, boşluk', text: 'İngilizcede 3,452 yazılır. Türkçede 3.452 ya da 3 452. Hepsi aynı sayı.'.replace('3 452', format(3452)), items: tiles(3452, 12000) },
  ],
  u6l1: [
    { title: 'Üçlü kutu', text: 'Duyduğun sayıyı yaz. thousand duyunca thousand tuşuna bas, kutu kapanır.', items: boxed(4250, 38612), demo: { n: 3452 } },
    { title: 'Her kutuda 3 rakam', text: 'İlk kutu kısa olabilir. Sonraki her kutuda tam 3 rakam olur.', items: boxed(3452, 64128, 512940) },
  ],
  u6l2: [
    { title: 'Dört kutu', text: 'Kutular sırayla: milyar, milyon, bin ve son kutu. Dinle ve izle.', items: boxed(2345678, 3452817906), demo: { n: 3452817906 } },
    { title: 'Kutusuz yazma', text: 'Şimdi kutu yok. Kutuları aklında tut, rakamları soldan sağa yaz.', items: tiles(42156, 5124389) },
  ],
  u7l1: [
    { title: 'Eksik kutuya sıfır', text: 'million sonrası five thousand duydun. Bin kutusuna 5 değil, 005 yaz.', items: boxed(4005020, 2045008, 6007), demo: { n: 4005020 } },
    { title: 'Kaç sıfır gerekir?', text: 'İlk kutu hariç: tek rakam varsa başına 00, iki rakam varsa 0 koy.', items: boxed(6007, 3042009) },
  ],
  u7l2: [
    { title: 'Duymadığın kutu: 000', text: 'five million twenty: thousand yok. Bin kutusuna 000 yaz, atlama.', items: boxed(5000020, 2000000400), demo: { n: 5000020 } },
    { title: 'Ses erken biterse', text: 'Ses thousand veya million ile bitti mi? Kalan kutulara 000 yaz.', items: boxed(7003000, 4000005000, 8000000) },
  ],
  u8l1: [
    { title: 'Sınav planı', text: 'İlk dinlemede yaz. İkinci dinlemede sıfırları ve -teen, -ty sesini kontrol et.', items: tiles(15040080, 2007019, 13000050) },
    { title: 'Sakin ol', text: 'Bir yeri kaçırırsan sorun değil. Yazmaya devam et, ikinci dinlemede tamamla.', items: tiles(4050012, 9000000014) },
  ],
};

// ---------------------------------------------------------------- lessons

const inPairs = (pairsOnly) => (rng, n, i) => (i < pairsOnly ? [n, teenTwin(n)] : twinSquare(rng, n));
const easyRound = (key) => POOL[key].filter((n) => front(n) <= 100);

const LESSONS = [
  ['u1l1', 'Sıfırdan yediye', [[[0, 1, 2, 3, 4, 5, 6, 7], 8]], [['choice', 8]], { options: (rng, n) => smallOptions(rng, n, 7) }],
  ['u1l2', 'Sekizden on ikiye', [[[8, 9, 10, 11, 12], 5], [[2, 7, 1, 5, 4, 6, 3, 0], 3]], [['choice', 4], ['type', 4]], { options: (rng, n) => smallOptions(rng, n, 12) }],
  ['u1c', 'Kontrol: 0 – 12', [[[7, 8, 9, 10, 11, 12], 3], [[0, 1, 2, 3, 4, 5, 6], 3]], [['choice', 3], ['type', 3]], { options: (rng, n) => smallOptions(rng, n, 12) }],

  ['u2l1', '-teen mi, -ty mi?', [[[12, 20, 13, 30, 14, 40, 15, 50], 8]], [['choice', 8]], { options: inPairs(5) }],
  ['u2l2', 'Büyük ikizler', [[[16, 60, 17, 70, 18, 80, 19, 90], 6], [[12, 20, 13, 30, 14, 40, 15, 50], 2]], [['choice', 4], ['type', 4]], { options: inPairs(8) }],
  ['u2c', 'Kontrol: -teen, -ty', [[TWINS.filter((n) => n < 20), 3], [TWINS.filter((n) => n >= 20), 3]], [['choice', 2], ['type', 4]], { options: inPairs(6) }],

  ['u3l1', 'Onluk ve birlik', [[POOL.two, 8]], [['choice', 4], ['type', 4]]],
  ['u3c', 'Kontrol: 21 – 99', [[POOL.two, 5], [TWINS, 1]], [['type', 6]]],

  ['u4l1', 'Yüzler', [[POOL.hundredsRound, 2], [HUNDREDS, 6]], [['choice', 4], ['type', 4]]],
  ['u4l2', 'Ortadaki gizli sıfır', [[HIDDEN, 5], [TENS_END, 3]], [['choice', 4], ['type', 4]]],
  ['u4c', 'Kontrol: 100 – 999', [[POOL.hundredsRound, 1], [HIDDEN, 2], [TENS_END, 1], [TEENS_END, 1], [HUNDREDS, 1]], [['type', 6]]],

  ['u5l1', 'Bin, milyon, milyar', [[easyRound('thousandRound'), 2], [easyRound('millionRound'), 3], [easyRound('billionRound'), 3]], [['choice', 8]]],
  ['u5l2', 'Kutularla tanış', [[POOL.thousandRound, 3], [POOL.millionRound, 3], [POOL.billionRound, 2]], [['choice', 3], ['boxes', 5]]],
  ['u5c', 'Kontrol: büyük kelimeler', [[POOL.thousandRound, 2], [POOL.millionRound, 2], [POOL.billionRound, 2]], [['choice', 3], ['boxes', 3]]],

  ['u6l1', 'Üçlü kutu', [[POOL.thousandsLong, 8]], [['boxes', 8]]],
  ['u6l2', 'Milyonlar ve milyarlar', [[POOL.thousandsLong, 1], [POOL.millionsLong, 4], [POOL.billionsLong, 3]], [['boxes', 4], ['type', 4]]],
  ['u6c', 'Kontrol: uzun sayılar', [[POOL.thousandsLong, 2], [POOL.millionsLong, 2], [POOL.billionsLong, 2]], [['boxes', 3], ['type', 3]]],

  ['u7l1', 'Eksik rakama sıfır', [[PAD.filter(size(2)), 3], [PAD.filter(size(3)), 4], [PAD.filter(size(4)), 1]], [['boxes', 4], ['type', 4]]],
  ['u7l2', 'Atlanan kutu: 000', [[SKIP.filter((n) => size(3)(n) && !endsEmpty(n)), 3], [SKIP.filter((n) => size(3)(n) && endsEmpty(n)), 2],
    [SKIP.filter((n) => size(4)(n) && !endsEmpty(n)), 2], [SKIP.filter((n) => size(4)(n) && endsEmpty(n)), 1]], [['boxes', 4], ['type', 4]]],
  ['u7c', 'Kontrol: sıfır tuzakları', [[PAD.filter(size(2)), 1], [PAD.filter(size(3)), 2], [SKIP.filter(size(3)), 2], [SKIP.filter(size(4)), 1]], [['type', 6]]],

  ['u8l1', 'Sınav gibi', [[POOL.thousandsLong, 1], [POOL.millionsLong, 1], [POOL.billionsLong, 1], [PAD.filter(size(2)), 1], [PAD.filter(size(3)), 2],
    [SKIP.filter(size(3)), 1], [SKIP.filter(size(4)), 1]], [['type', 8]]],
  ['u8c', 'Son kontrol', [[POOL.thousandsLong, 1], [POOL.millionsLong, 1], [POOL.billionsLong, 1], [PAD.filter(size(3)), 1], [SKIP.filter(size(3)), 1], [ZERO.filter(size(4)), 1]], [['type', 6]]],
];
const BY_SIZE = new Set(['u6l2', 'u6c', 'u7l1', 'u7l2', 'u7c', 'u8l1', 'u8c']);

const UNIT_TITLES = ['0 – 12', '13 mü, 30 mu?', '21 – 99', '100 – 999', 'Bin, milyon, milyar', 'Uzun sayılar', 'Sıfır tuzakları', 'Karışık'];

export const UNITS = UNIT_TITLES.map((title, u) => {
  const unitId = `u${u + 1}`;
  return {
    id: unitId, title,
    lessons: LESSONS.filter(([id]) => id.startsWith(unitId)).map(([id, name, parts, types, opts]) => ({
      id, unitId, title: name, kind: id.endsWith('c') ? 'check' : 'practice', cards: CARDS[id] || [],
      build: builder(id, parts, types, { ...opts, ...(BY_SIZE.has(id) ? { order: 'size' } : {}) }),
    })),
  };
});

export const findLesson = (id) => [...UNITS, WRITING].flatMap((u) => u.lessons).find((l) => l.id === id) || null;

/** 30 minutes, then the exam. */
export const FAST_PATH = ['u2l1', 'u4l2', 'u5l1', 'u6l1', 'u7l1', 'u7l2'];

/** 10 questions: 2 choice, then 8 type. */
export function buildExam(rng = Math.random) {
  const taken = new Set(), one = (list) => draw(rng, list, 1, {}, taken)[0];
  const choice = [one([...POOL.millionRound, ...POOL.billionRound]), one([...PAD, ...SKIP].filter(size(3)))];
  const typed = [
    one([...HIDDEN, ...TENS_END, ...TEENS_END]), one(PAD.filter(size(2))), one(POOL.thousandsLong),
    one(PAD.filter(size(3))), one(POOL.millionsLong), one(SKIP.filter(size(3))), one(POOL.billionsLong), one(ZERO.filter(size(4))),
  ];
  return [...choice, ...typed].map((n, i) => question(rng, 'exam', i, i < 2 ? 'choice' : 'type', n));
}

// How far the course has got when this number is asked; review never goes beyond what he has seen.
const level = (n) => (n <= 12 ? 1 : n < 100 ? (teenTwin(n) ? 2 : 3) : n < 1000 ? 4 : 3 + groupCount(n));
const ALL = ofPool('digits', 'teens', 'tens', 'two', 'hundredsRound', 'hundreds', 'hundredsZero', 'thousandRound', 'millionRound', 'billionRound',
  'thousandsLong', 'millionsLong', 'billionsLong', 'thousandsZero', 'millionsZero', 'billionsZero');

/** 6 questions on the weakest tags. Prefers numbers he has not met yet. */
export function buildReview(rng = Math.random, weakTags = {}, seen = []) {
  const weights = weightMap(weakTags), taken = new Set();
  let tags = Object.keys(weights).filter((t) => weights[t] > 0 && t !== 'other').sort((a, b) => weights[b] - weights[a]).slice(0, 3);
  if (!tags.length) tags = ['zero_pad', 'missing_group', 'teen_ty'];
  const known = new Set((seen || []).map(Number));
  const max = known.size ? Math.max(...[...known].map(level)) : 7;
  const min = max >= 5 ? 4 : max >= 3 ? 2 : 1; // no "seven" for someone who already does millions
  const pick = (test) => {
    for (const list of [ALL.filter((n) => !known.has(n)), ALL]) {
      const c = list.filter((n) => level(n) <= max && level(n) >= min && !taken.has(n) && test(n));
      if (c.length) return draw(rng, c, 1, {}, taken)[0];
    }
    return undefined;
  };
  const slots = tags.length === 1 ? [0, 0, 0, 0, 0, 0] : tags.length === 2 ? [0, 1, 0, 1, 0, 0] : [0, 1, 0, 1, 2, 0];
  let ns = slots.map((s) => pick((n) => tagsOf(n).includes(tags[s])) ?? pick(() => true)).filter((n) => n !== undefined);
  ns = ns.map((n) => [level(n), n]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  return ns.map((n, i) => {
    const type = i < 2 ? 'choice' : i < 4 && n >= 1000 ? 'boxes' : 'type';
    const options = type !== 'choice' ? undefined : n <= 12 ? smallOptions(rng, n, 12) : n < 100 && teenTwin(n) ? twinSquare(rng, n) : undefined;
    return question(rng, 'review', i, type, n, options);
  });
}
