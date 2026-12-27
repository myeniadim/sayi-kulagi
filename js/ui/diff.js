// Marks the wrong part of an answer. Pure functions: [{ t: text, bad: bool, gap: bool }] per character or box.

import { expectedBoxes } from '../engine.js';

/** Raw digits: same length -> compare places, otherwise align so that extra and missing digits stand out. */
export function diffDigits(given, expected) {
  const list = (x) => (Array.isArray(x) ? x : [...String(x)]); // words of a number, or characters
  const a = list(given), b = list(expected);
  if (a.length === b.length) return a.map((t, i) => ({ t, bad: t !== b[i] }));
  const L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  }
  const out = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { out.push({ t: a[i], bad: false }); i++; j++; }
    else if (j < b.length && (i >= a.length || L[i][j + 1] >= L[i + 1][j])) { out.push({ t: '', bad: true, gap: true }); j++; }
    else { out.push({ t: a[i], bad: true }); i++; }
  }
  return out;
}

/** Boxes: compare box by box from the first box that matters. */
export function diffBoxes(given, expected) {
  const want = expectedBoxes(expected);
  const first = want.findIndex((g) => g !== '');
  const from = Math.min(first, ...given.map((g, i) => (g !== '' ? i : 3)));
  return given.slice(from).map((g, k) => ({ t: g, bad: g !== want[k + from], gap: g === '' }));
}
