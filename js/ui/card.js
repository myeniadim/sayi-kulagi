// Teaching card: tap-to-hear tiles, the animated box-filling demo and the little game that asks the point of the card.
import { h, icon, num, primary, link, announce } from './dom.js';
import { play, stop, preload, messageFor } from '../audio.js';
import { wordChunks, groups } from '../numbers.js';
import { boxRow, SCALE_KEYS } from './inputs.js';
import { topBar } from './question.js';
import { mascot } from './mascot.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** o: { card, rounds, rule, index, total, voice, seen, next(), exit(), fx(name) }  seen: lesson done before, so no game. */
export function cardScreen(o) {
  const { card } = o;
  // The first card that shows boxes always demonstrates them, also when the content brings only tiles.
  const demoN = card.demo?.n ?? (o.firstBoxes && card.items.find((i) => i.big.includes('|'))?.clip);
  const error = h('p', { class: 'hint', role: 'status' });
  const on = () => primary('Devam', () => { stop(); o.next(); }, { 'data-act': 'next' });
  const ready = () => primary('Sıra sende', () => { stop(); game(0); }, { 'data-act': 'ready' });
  const report = (r) => {
    error.textContent = r === 'blocked' ? 'Dinlemek için tekrar dokun.' : messageFor(r);
    if (r === 'offline' || r === 'missing') foot.replaceChildren(on()); // no sound, no game: never lock him in
  };

  const wordFor = (w) => (o.voice === 'us' ? w.replace(/ and /g, ' ') : w);
  const wide = card.items.some((i) => i.word.length > 16 || i.big.length > 9);
  const tiles = card.items.map((item) => {
    const el = h('button', {
      type: 'button', class: 'tile', 'data-clip': item.clip,
      onclick: async () => {
        for (const t of tiles) t.classList.remove('on');
        el.classList.add('on', 'heard');
        const r = await play(item.clip, o.voice);
        if (r !== 'stopped') el.classList.remove('on');
        report(r);
      },
    },
    h('span', { class: 'spk' }, icon('speaker')),
    h('span', { class: 'big' }, item.big.split('|').map((p, k) => [k ? h('i', { class: 'wall' }) : null, p.trim().replace(/ /g, '\u202f')])),
    item.beat ? h('span', { class: 'beat', role: 'img', 'aria-label': beatLabel(item.beat) }, [...item.beat].map((b) => h('i', { class: b === '●' ? 'strong' : '' }))) : null,
    h('span', { class: 'word', lang: 'en' }, wordFor(item.word)),
    item.tr ? h('span', { class: 'tr' }, item.tr) : null);
    preload(item.clip, o.voice);
    return el;
  });

  const body = h('div', { class: 'body' }), foot = h('div', { class: 'foot' });
  const el = h('main', { class: 'screen card' },
    topBar({ index: o.index, total: o.total, onExit: () => { stop(); o.exit(); }, label: 'Kartlar' }),
    body,
    foot);
  function look() {
    body.replaceChildren(...[
      h('div', { class: 'cardhead' }, h('h1', {}, card.title), mascot('hear', 'small')),
      h('p', { class: 'text' }, card.text),
      demoN ? demo(demoN, o.voice, report) : null,
      h('div', { class: `tiles${wide ? ' wide' : ''} n${card.items.length}` }, tiles),
      error].filter(Boolean));
    foot.replaceChildren(o.seen || !o.rounds.length ? on() : ready());
  }

  /** Round k: he hears it and picks. A miss shows the point of the card at the very moment he needs it. */
  function game(k) {
    const { clip, right, names, options } = o.rounds[k], last = k === o.rounds.length - 1;
    const rule = h('p', { class: 'rule', role: 'status' });
    const speak = async () => {
      btn.classList.add('on');
      const r = await play(clip, o.voice);
      if (r === 'stopped') return;
      btn.classList.remove('on');
      report(r);
      if (r === 'hidden') error.textContent = 'Dinlemek için hoparlöre dokun.';
    };
    const btn = h('button', { type: 'button', class: 'playbtn', 'aria-label': 'Tekrar dinle', 'data-act': 'play', onclick: speak }, icon('speaker'));
    const fox = h('div', { class: 'plays' }, btn, mascot('hear', 'beside'));
    let over = false;
    const picks = options.map((t) => {
      const b = h('button', { type: 'button', class: 'choice', 'data-opt': t, onclick: () => {
        if (over) return;
        if (t !== right) {
          b.classList.add('wrong'); b.disabled = true;
          rule.textContent = whole(names ? `O ${wordFor(names[t])}: ${t}. Tekrar dinle.` : o.rule);
          rule.scrollIntoView({ block: 'nearest' });
          o.fx?.('bad');
          announce(`Olmadı. ${rule.textContent}`);
          setTimeout(() => { if (!over && b.isConnected) speak(); }, 650);
          return;
        }
        over = true;
        b.classList.add('right');
        for (const x of picks) x.disabled = true;
        if (names) b.append(h('small', {}, wordFor(names[t])));
        btn.classList.remove('on');
        o.fx?.(last ? 'good2' : 'good');
        announce('Doğru');
        if (!last) { setTimeout(() => { if (b.isConnected) game(k + 1); }, 1000); return; }
        fox.querySelector('.mascot').replaceWith(mascot('party', 'beside'));
        rule.textContent = whole(o.rule);
        rule.classList.add('won');
        foot.replaceChildren(on());
        rule.scrollIntoView({ block: 'nearest' });
      } }, parts(t));
      return b;
    });
    const size = Math.max(...options.map((t) => t.length)), long = size > 9;
    error.textContent = '';
    body.replaceChildren(h('h1', { class: 'ask' }, 'Duyduğun hangisi?'), fox,
      h('div', { class: `choices${long ? ' long' : ''}${size > 20 ? ' sentences' : ''}`, role: 'group', 'aria-label': 'Seçenekler' }, picks), rule, error);
    foot.replaceChildren(link('Karta dön', () => { stop(); look(); }, { 'data-act': 'look' }));
    if (o.rounds[k + 1]) preload(o.rounds[k + 1].clip, o.voice);
    speak();
  }
  look();
  return el;
}

const whole = (t) => t.replace(/-/g, '\u2011'); // "forty-five" and "-ty" stay on one line
/** '4 | 005' with drawn walls between the boxes. */
const parts = (t) => h('span', { class: 'parts' }, t.split('|').map((p, k) => [k ? h('i', { class: 'wall' }) : null, whole(p.trim()).replace(/ (?=\d)/g, '\u202f')]));
const beatLabel = (b) => (b.length === 1 ? 'Tek vurgu' : b.startsWith('●') ? 'Vurgu başta' : 'Vurgu sonda'); // also ○○● and ●○○

/** Fills the boxes in step with the slow clip. Chunk times are estimated from the length of the words. */
function demo(value, voice, report) {
  const n = Number(value);
  const row = boxRow(null);
  const keys = SCALE_KEYS.map((w) => h('span', { class: 'scale' }, w));
  const says = h('p', { class: 'says', lang: 'en' }, '\u00a0');
  const btn = h('button', { type: 'button', class: 'watch', 'data-act': 'demo', onclick: run }, icon('play'), h('span', {}, 'İzle ve dinle'));
  const g = groups(n);
  const spoken = g.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
  const top = spoken[0];
  const text = (i) => (i === top ? String(g[i]) : String(g[i]).padStart(3, '0'));
  let id = 0;

  async function run() {
    const mine = ++id;
    const alive = () => mine === id && el.isConnected;
    const slots = ['', '', '', ''];
    row.paint(slots, 3);
    says.textContent = '\u00a0';
    btn.disabled = true;
    const chunks = wordChunks(n, { and: voice === 'uk' });
    let begin;
    const started = new Promise((r) => { begin = r; });
    const playing = play(String(n), voice, { slow: true, onstart: begin });
    // Another tile took the audio over: stop the animation too.
    playing.then((r) => { if ((r === 'stopped' || r === 'hidden') && mine === id) { id++; btn.disabled = false; } });
    const early = await Promise.race([started, playing]);
    const failed = typeof early === 'string';
    if (failed) report(early);
    const total = !failed && early > 0 ? early * 1000 : chunks.length * 1900;
    // Slow clips pause about half a second between chunks; speaking time grows with the length of the words.
    const speech = Math.max(total * 0.4, total - 500 * (chunks.length - 1));
    const sum = chunks.reduce((a, c) => a + c.length + 6, 0);

    const fillZeros = async (from, to) => { // boxes nobody mentioned: 000
      for (let i = from; i < to; i++) {
        slots[i] = '000';
        row.paint(slots, 3);
        row.cells[i].el.classList.add('zero', 'drop');
        await sleep(450);
        if (!alive()) return;
      }
    };
    row.cells.forEach((c) => c.el.classList.remove('zero', 'drop'));
    let prev = top;
    for (let k = 0; k < chunks.length; k++) {
      const at = performance.now();
      const span = (speech * (chunks[k].length + 6)) / sum + (k < chunks.length - 1 ? 500 : 0);
      const i = spoken[k];
      says.textContent = chunks[k];
      const zeros = Math.max(0, i - prev - 1);
      if (zeros) { await fillZeros(prev + 1, i); if (!alive()) return; }
      const digits = text(i);
      await sleep(Math.max(0, span * 0.3 - zeros * 450));
      for (const d of digits) {
        if (!alive()) return;
        slots[3] += d;
        row.paint(slots, 3);
        await sleep((span * 0.3) / digits.length);
      }
      if (i < 3) {
        if (!alive()) return;
        // Show the tap on the scale key that closes the box.
        keys[i].classList.add('on');
        await sleep(span * 0.12);
        keys[i].classList.remove('on');
        if (!alive()) return;
        slots[i] = slots[3]; slots[3] = '';
        row.paint(slots, 3);
        row.cells[i].el.classList.add('drop');
      }
      prev = i;
      await sleep(Math.max(0, span - (performance.now() - at)));
      if (!alive()) return;
    }
    if (prev < 3) { await fillZeros(prev + 1, 4); if (!alive()) return; }
    says.textContent = num(n);
    btn.disabled = false;
  }
  const el = h('div', { class: 'demo' }, says, row.el, h('div', { class: 'demokeys', 'aria-hidden': 'true' }, keys), btn);
  row.paint(['', '', '', ''], 3);
  preload(String(n), voice, true);
  return el;
}
