// Home: where he left off, the path of 8 units, the exam rehearsal and the short path switch.
import { mascot } from './mascot.js';
import { h, icon, stars, primary, link } from './dom.js';

/** o: { hero:{title,sub,act}, units:[{id,no,title,done,total,stars,next,dim,lessons:[{id,title,kind,stars,next,active}]}],
 *       openUnit, exam:{best,total}, fast, onFast(b), onLesson(id), onExam(), onSettings(), install } */
export function homeScreen(o) {
  const path = h('ol', { class: 'path' }, o.units.map((u) => unitRow(u, o)));
  return h('main', { class: 'screen home' },
    h('header', { class: 'hometop' },
      h('h1', {}, 'Sayı Kulağı'),
      h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Ayarlar', 'data-act': 'settings', onclick: o.onSettings }, icon('gear'))),
    h('div', { class: 'lead' },
      h('div', { class: 'perch' }, mascot('hi', 'peek'),
        h('button', { type: 'button', class: 'btn primary hero', 'data-act': 'continue', onclick: o.hero.act },
          h('strong', {}, o.hero.title), h('span', {}, o.hero.sub))),
      h('label', { class: 'switch' },
        h('span', {}, h('b', {}, 'Sınav yarın mı?'), ' Kısa yol'),
        h('input', { type: 'checkbox', role: 'switch', checked: o.fast, 'data-act': 'fast', onchange: (e) => o.onFast(e.target.checked) }),
        h('i', { 'aria-hidden': 'true' })),
      o.install ? link('Uygulamayı yükle', o.install, { 'data-act': 'install' }) : null,
      h('p', { class: 'offline', id: 'offline' })),
    h('section', { class: 'units', 'aria-label': 'Üniteler' },
      path,
      h('button', { type: 'button', class: 'examrow', 'data-act': 'exam', onclick: o.onExam },
        h('span', { class: 'node flag' }, icon('speaker')),
        h('span', { class: 'name' }, h('b', {}, 'Sınav provası'),
          h('small', {}, o.exam.best == null ? '10 soru, her biri 2 dinleme' : `En iyi sonucun: ${o.exam.best}/10`)))),
      h('ol', { class: 'path extra' }, unitRow(o.writing, o)));
}

function unitRow(u, o) {
  const complete = u.done === u.total;
  const list = h('ul', { class: 'lessons', hidden: true }, u.lessons.map((l) =>
    h('li', {}, h('button', { type: 'button', class: `lesson${l.next ? ' next' : ''}`, 'data-lesson': l.id, onclick: () => o.onLesson(l.id) },
      h('span', { class: 'name' }, l.title, l.active ? h('small', {}, l.active) : null),
      l.stars != null ? stars(l.stars) : h('span', { class: 'start' }, 'Başla')))));
  const btn = h('button', {
    type: 'button', class: 'unit', 'data-unit': u.id, 'aria-expanded': 'false',
    onclick: () => {
      const open = list.hidden;
      for (const li of row.parentElement.children) { // one open unit at a time
        li.querySelector('.lessons').hidden = true;
        li.querySelector('.unit').setAttribute('aria-expanded', 'false');
      }
      list.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
      if (open) list.scrollIntoView({ block: 'nearest' });
    },
  },
  h('span', { class: `node${complete ? ' done' : ''}`, style: { '--p': `${(100 * u.done) / u.total}%` } }, h('b', {}, String(u.no))),
  h('span', { class: 'name' }, h('b', {}, u.title), h('small', {}, u.next ? 'Sıradaki' : complete ? 'Tamamlandı' : u.done ? `${u.done}/${u.total} ders` : `${u.total} ders`)),
  complete ? stars(u.stars) : h('span', { class: 'chev' }, icon('down')));
  const row = h('li', { class: `${u.next ? 'next' : ''}${u.dim ? ' dim' : ''}` }, btn, list);
  return row;
}

/** First launch: one clear button. */
export function welcomeScreen({ sub, onStart, onAll, install }) {
  return h('main', { class: 'screen welcome' },
    h('div', { class: 'body' },
      mascot('hi', 'large'),
      h('h1', {}, 'Sayı Kulağı'),
      h('p', { class: 'text' }, 'İngilizce sayıları dinle, duyduğunu yaz. Sınava birlikte hazırlanalım.')),
    h('div', { class: 'foot' },
      primary([h('strong', {}, 'Başla'), h('span', {}, sub)], onStart, { class: 'hero', 'data-act': 'start' }),
      install ? link('Uygulamayı yükle', install, { 'data-act': 'install' }) : null,
      link('Tüm üniteler', onAll, { 'data-act': 'all' }),
      h('p', { class: 'offline', id: 'offline' })));
}

/** Safari on iPad/iPhone, not installed yet. */
export function installScreen({ onDone }) {
  return h('main', { class: 'screen welcome installhint' },
    h('div', { class: 'body' },
      h('img', { src: 'icons/icon-192.png', alt: '', width: 96, height: 96 }),
      h('h1', {}, 'Önce ana ekrana ekle'),
      h('ol', { class: 'steps' },
        h('li', {}, icon('share'), h('span', {}, 'Safari’de ', h('b', {}, 'Paylaş'), ' düğmesine dokun.')),
        h('li', {}, icon('plus'), h('span', {}, h('b', {}, 'Ana Ekrana Ekle'), ' seçeneğine dokun.')),
        h('li', {}, icon('check'), h('span', {}, 'Uygulamayı ana ekrandan aç.'))),
      h('p', { class: 'text' }, 'İlerlemen ana ekrandaki uygulamada saklanır. Bu yüzden derse başlamadan önce ekle.')),
    h('div', { class: 'foot' }, link('Şimdilik burada devam et', onDone, { 'data-act': 'skip-install' })));
}
