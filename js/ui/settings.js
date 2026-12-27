import { h, icon, link } from './dom.js';
import { play, messageFor } from '../audio.js';

const ACCENTS = [['auto', 'Karışık', 'Önce İngiliz, sonra ikisi birden'], ['uk', 'İngiliz', 'one hundred and five'], ['us', 'Amerikan', 'one hundred five']];

/** The pairing part of the settings: one code, typed once on the other device. */
function pairing(o) {
  const box = h('section', { 'data-link': '' });
  const say = (msg, text, kind = '') => { msg.textContent = text; msg.className = `hint strong ${kind}`; };
  const busy = async (btn, job) => { btn.disabled = true; try { return await job(); } finally { btn.disabled = false; } };

  function off(note) {
    const msg = h('p', { class: 'hint', role: 'status' }, note || '');
    const input = h('input', {
      type: 'text', id: 'code', name: 'code', autocapitalize: 'characters', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: 'XXXXX-XXXXX', maxlength: 24,
    });
    const go = h('button', { type: 'submit', class: 'btn' }, 'Eşleştir');
    const make = h('button', {
      type: 'button', class: 'btn', 'data-act': 'pair',
      onclick: async () => { const r = await busy(make, o.create); if (r.ok) on(); else say(msg, r.error, 'err'); },
    }, 'Eşleştirme kodu al');
    box.replaceChildren(h('h2', {}, 'İki cihazda kullan'),
      h('p', { class: 'text' }, 'Telefon ve tablet aynı yerden devam eder. Bir kez eşleştirmen yeter.'), make,
      h('form', {
        class: 'codeform',
        onsubmit: async (e) => {
          e.preventDefault();
          const r = await busy(go, () => o.join(input.value.trim()));
          if (!r.ok) return say(msg, r.error, 'err');
          input.blur();
          if (o.code) on('Tamam! İki cihaz eşleşti.'); else { input.value = ''; say(msg, 'Tamam! Biten derslerin bu cihaza geldi.', 'ok'); }
        },
      }, h('label', { for: 'code' }, 'Öbür cihazda kod aldıysan buraya yaz'), h('div', { class: 'row' }, input, go), msg));
  }

  function on(done) {
    const state = h('p', { class: 'hint strong', role: 'status' }, done || '');
    if (done) state.classList.add('ok');
    box.replaceChildren(h('h2', {}, 'İki cihazda kullan'),
      h('p', { class: 'text' }, 'Eşleştirme açık. Öbür cihazda da Ayarlar’ı aç ve bu kodu yaz:'),
      h('output', { class: 'code', 'data-code': '' }, o.code), state,
      link('Eşleştirmeyi kaldır', () => { o.leave(); off('Bu cihaz artık eşleşmiyor. İlerlemen burada duruyor.'); }, { 'data-act': 'unpair' }));
    o.watch(() => {
      if (!o.code || !state.isConnected) return;
      if (o.failed) say(state, 'Şu an internet yok. Bağlanınca kendiliğinden eşitlenir.');
      else if (o.last) say(state, 'İlerlemen eşitlendi.', 'ok');
    });
  }
  if (o.code) on(); else off();
  return box;
}

/** o: { accent, onAccent(a), fx, onFx(on), link: { code, last, failed, create(), join(str), leave(), watch(f) }, onReset(), back() } */
export function settingsScreen(o) {
  const sound = h('p', { class: 'hint', role: 'status' });
  const reset = h('div', { class: 'reset' });
  const ask = () => reset.replaceChildren(
    h('p', {}, o.link.code ? 'Bütün ilerleme iki cihazda da silinecek. Emin misin?' : 'Bütün ilerleme silinecek. Emin misin?'),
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
        h('span', {}, h('b', {}, name), h('small', { lang: id === 'auto' ? 'tr' : 'en' }, sub)))), sound,
      h('label', { class: 'switch' }, h('span', {}, h('b', {}, 'Efektler'), h('small', {}, 'Doğru ve yanlışta ses, telefonda titreşim')),
        h('input', { type: 'checkbox', role: 'switch', checked: o.fx, 'data-act': 'fx', onchange: (e) => o.onFx(e.target.checked) }), h('i', {}))),
    pairing(o.link),
    h('section', {}, h('h2', {}, 'Sıfırla'), reset));
}
