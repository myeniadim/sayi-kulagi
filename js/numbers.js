// Shared number helpers. Pure functions, no DOM. Used by the app, tools and tests.
const ONES = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const TENS = ['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
export const SCALES = ['', 'thousand', 'million', 'billion'];

function below1000(n, and) {
  const h = Math.floor(n / 100), r = n % 100, out = [];
  if (h) out.push(ONES[h] + ' hundred');
  if (r) {
    const w = r < 20 ? ONES[r] : TENS[Math.floor(r / 10)] + (r % 10 ? '-' + ONES[r % 10] : '');
    out.push(h && and ? 'and ' + w : w);
  }
  return out.join(' ');
}

/** [billion, million, thousand, ones] as integers. */
export function groups(n) {
  return [Math.floor(n / 1e9), Math.floor(n / 1e6) % 1000, Math.floor(n / 1000) % 1000, n % 1000];
}

/** Spoken chunks, e.g. ["three billion", "four hundred and fifty-two million", ...]. */
export function wordChunks(n, { and = true } = {}) {
  if (n === 0) return ['zero'];
  const g = groups(n), out = [];
  g.forEach((v, i) => {
    if (!v) return;
    const scale = SCALES[3 - i];
    let w = below1000(v, and);
    // British style: "two thousand and five"
    if (i === 3 && and && v < 100 && n >= 1000) w = 'and ' + w;
    out.push(scale ? `${w} ${scale}` : w);
  });
  return out;
}

export function toWords(n, opts) { return wordChunks(n, opts).join(' '); }

/** 3452817906 -> "3 452 817 906". Default separator: narrow no-break space. */
export function format(n, sep = '\u202f') {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}
