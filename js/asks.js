// The little game on every teaching card: children skip text, so the card asks its own point before he goes on.
// ASK[lesson id][card index] = rounds of [clip, right, ...wrong]. The wrong ones are the mistake the card warns about.
// Cards without an entry ask "which of these tiles did you hear?" twice.
import { shuffle, some } from './writing.js';

const ASK = {
  u4l1: [[['w-a-hundred', '100', '10', '1 000'], ['300', '300', '30', '3 100']], [['245', '245', '200 45', '254'], ['618', '618', '600 18', '680']]],
  u4l2: [[['408', '408', '48', '4008'], ['702', '702', '72', '720']]],
  u5l1: [[['w-billion', 'milyar', 'milyon', 'bin'], ['w-million', 'milyon', 'milyar', 'bin']], null, [['5000', '5 000', '500', '5 000 000'], ['7000000', '7 000 000', '7 000', '7 000 000 000']]],
  u5l2: [[['24000', '24 | 000', '24', '24 | 000 | 000'], ['7000000', '7 | 000 | 000', '7 | 000', '7 | 000 | 000 | 000']], [['3452', '3,452', '34,52', '345,2']]],
  u6l1: [[['4250', '4 | 250', '42 | 50', '4 | 025'], ['38612', '38 | 612', '386 | 12', '38 | 621']], [['64128', '64 | 128', '641 | 28', '64 | 12']]],
  u6l2: [[['2345678', '2 | 345 | 678', '2 | 354 | 678', '2 | 345']], [['42156', '42 156', '42 165', '421 56']]],
  u7l1: [[['4005020', '4 | 005 | 020', '4 | 5 | 20', '4 | 500 | 200'], ['6007', '6 | 007', '6 | 7', '6 | 700']], [['3042009', '3 | 042 | 009', '3 | 42 | 9', '3 | 420 | 900']]],
  u7l2: [[['5000020', '5 | 000 | 020', '5 | 020', '5 | 000 | 20'], ['2000000400', '2 | 000 | 000 | 400', '2 | 400', '2 | 000 | 400']], [['7003000', '7 | 003 | 000', '7 | 003', '7 | 3 | 000'], ['8000000', '8 | 000 | 000', '8 | 000', '8']]],
  u8l1: [[['2007019', '2 007 019', '2 007 090', '2 070 019'], ['13000050', '13 000 050', '30 000 050', '13 050']], [['4050012', '4 050 012', '4 005 012', '4 050 020']]],
};

// Some card texts are instructions ("tap and listen"), not something to remember. After the game these cards say this instead.
const RULE = {
  u1l1: ['zero 0, one 1, two 2, three 3.', 'four 4, five 5, six 6, seven 7.'], u1l2: ['eight 8, nine 9, ten 10.', 'seven 7, eleven 11. two 2, twelve 12.'],
  u2l1: [null, 'twelve 12, twenty 20. fifteen 15, fifty 50.'], u5l1: ['thousand bin, million milyon, billion milyar demek.'],
  u7l1: ['İlk kutudan sonra her kutu 3 rakam ister. 5 değil, 005 yaz.'], u7l2: ['Hiç söylenmeyen kutuyu atlama, oraya 000 yaz.'],
  u6l2: ['Kutular sırayla: milyar, milyon, bin ve son kutu.'], y1: ['one o ile başlar, two w ile, eight gh ile yazılır.'],
};
export const ruleFor = (id, index, card) => RULE[id]?.[index] || card.text;

/** Rounds for one card: [{ clip, right, options, names? }], names: what each option is called. `write`: the words are the point, so they are the options. */
export function roundsFor(id, index, card, { write = false, rng = Math.random } = {}) {
  const own = ASK[id]?.[index];
  if (own) return own.map(([clip, right, ...wrong]) => ({ clip, right, options: shuffle(rng, [right, ...wrong]) }));
  const label = (t) => (write ? t.word : t.big);
  const names = Object.fromEntries(card.items.map((t) => [label(t), write ? t.big : t.word]));
  return some(rng, card.items, 2).map((t) => ({ clip: t.clip, right: label(t), names, options: shuffle(rng, card.items.map(label)) }));
}
