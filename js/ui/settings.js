import { h, icon, link } from './dom.js';
import { play, messageFor } from '../audio.js';

const ACCENTS = [['auto', 'Karışık', 'Önce İngiliz, sonra ikisi birden'], ['uk', 'İngiliz', 'one hundred and five'], ['us', 'Amerikan', 'one hundred five']];

/** o: { accent, onAccent(a), code, onCode(str) -> {ok,error}, onReset(), back() } */
export function settingsScreen(o) {
  const msg = h('p', { class: 'hint', role: 'status' });
  const sound = h('p', { class: 'hint', role: 'status' });
  const input = h('input', {
    type: 'text', id: 'code', name: 'code', autocapitalize: 'characters', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: 'XXXX-XXXX', maxlength: 24,
  });
  const form = h('form', {
    class: 'codeform',
    onsubmit: (e) => {
      e.preventDefault();
      const r = o.onCode(input.value.trim());
      msg.textContent = r.ok ? 'Tamam! İlerlemen bu cihaza geldi.' : r.error || 'Kod doğru görünmüyor. Bir daha bak.';
      msg.className = `hint strong ${r.ok ? 'ok' : 'err'}`;
      if (r.ok) { input.value = ''; input.blur(); }
    },
  }, h('label', { for: 'code' }, 'Diğer cihazdaki kodu yaz'), h('div', { class: 'row' }, input, h('button', { type: 'submit', class: 'btn' }, 'Aktar')), msg);

  const reset = h('div', { class: 'reset' });
  const ask = () => reset.replaceChildren(
    h('p', {}, 'Bütün ilerleme silinecek. Emin misin?'),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn', 'data-act': 'reset-no', onclick: idle }, 'Vazgeç'),
      h('button', { type: 'button', class: 'btn danger', 'data-act': 'reset-yes', onclick: o.onReset }, 'Evet, sil')));
  const idle = () => reset.replaceChildren(link('İlerlemeyi sıfırla', ask, { 'data-act': 'reset' }));
  idle();

  return h('main', { class: 'screen settings' },
    h('header', { class: 'hometop' },
      h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Geri', 'data-act': 'back', onclick: o.back }, icon('left')),
      h('h1', {}, 'Ayarlar')),
    h('fieldset', { class: 'accents' }, h('legend', {}, 'Ses'),
      ACCENTS.map(([id, name, sub]) => h('label', {},
        h('input', {
          type: 'radio', name: 'accent', value: id, checked: o.accent === id,
          onchange: async () => { o.onAccent(id); if (id !== 'auto') sound.textContent = messageFor(await play('105', id)); },
        }),
        h('span', {}, h('b', {}, name), h('small', { lang: id === 'auto' ? 'tr' : 'en' }, sub)))), sound),
    h('section', {}, h('h2', {}, 'Diğer cihaza aktar'),
      h('p', { class: 'text' }, 'Bu kodu öbür cihazda Ayarlar’a yaz. Biten derslerin orada da görünür.'),
      h('output', { class: 'code', 'data-code': '' }, o.code),
      form),
    h('section', {}, h('h2', {}, 'Sıfırla'), reset));
}
