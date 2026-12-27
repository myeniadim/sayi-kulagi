// Result of a lesson, a check, the exam or a review.
import { h, icon, num, stars, primary, link } from './dom.js';
import { play, stop } from '../audio.js';
import { mascot } from './mascot.js';

/** o: { kind:'practice'|'check'|'exam'|'review', result, best, voiceOf(item), next:{label,sub,act}, home() } */
export function resultScreen(o) {
  const { result: r, kind } = o;
  const failed = kind === 'check' && !r.passed;
  const share = r.total ? r.correct / r.total : 0;
  const title = kind === 'exam' ? (share >= 0.8 ? 'Sınava hazırsın!' : share >= 0.5 ? 'İyi gidiyorsun' : 'Güzel bir deneme')
    : failed ? 'Az kaldı' : share === 1 ? 'Hepsi doğru!' : 'Ders bitti';
  const text = failed ? 'Bir kez daha dinleyince kulağın alışacak. Tekrar deneyelim mi?'
    : kind === 'exam' && r.wrong.length ? 'Şimdi kaçırdığın türden sayıları çalışalım.'
      : kind === 'exam' ? 'Bütün sayıları doğru yazdın.' : null;
  const wrong = [...new Map(r.wrong.map((w) => [w.word || w.n, w])).values()];

  return h('main', { class: 'screen result', 'data-kind': kind, 'data-passed': String(!!r.passed) },
    h('div', { class: 'body' },
      mascot(failed || share < 0.5 ? 'kind' : share >= 0.8 ? 'party' : 'happy', 'large'),
      h('h1', {}, title),
      kind === 'exam' ? null : stars(r.stars),
      h('p', { class: 'score' }, h('strong', {}, `${r.correct}/${r.total}`), kind === 'exam' ? ' doğru' : ' ilk denemede doğru'),
      kind === 'exam' && o.best != null ? h('p', { class: 'text' }, `En iyi sonucun: ${o.best}/10`) : null,
      text ? h('p', { class: 'text' }, text) : null,
      wrong.length ? h('section', { class: 'missed' },
        h('h2', {}, 'Tekrar dinle'),
        h('ul', {}, wrong.map((w) => h('li', {},
          h('button', { type: 'button', 'data-missed': w.n, 'aria-label': `${w.n}, dinle`, onclick: () => play(w.clip, o.voiceOf(w)) },
            icon('speaker'), h('span', {}, num(w.n), w.word ? ` · ${w.word}` : null)))))) : null),
    h('div', { class: 'foot' },
      primary([h('strong', {}, o.next.label), o.next.sub ? h('span', {}, o.next.sub) : null], () => { stop(); o.next.act(); }, { class: o.next.sub ? 'hero' : '', 'data-act': 'next' }),
      o.home ? link('Ana sayfa', () => { stop(); o.home(); }, { 'data-act': 'home' }) : null));
}
