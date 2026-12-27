// Boot, screens and the service worker link. Everything is loaded up front, so an update can never mix versions.
import { show } from './ui/dom.js';
import { homeScreen, welcomeScreen, installScreen } from './ui/home.js';
import { settingsScreen } from './ui/settings.js';
import { runLesson, savedSession, place } from './ui/flow.js';
import { installUnlock, stop, effect } from './audio.js';
import { UNITS, FAST_PATH } from './content.js';
import { WRITING } from './writing.js';
import { createStore } from './progress.js';
import { createSync, readCode, showCode } from './sync.js';
import { releaseKeys } from './ui/question.js';
import { startOffline, refreshOffline, applyUpdate } from './ui/offline.js';

const FLAGS = 'sayi-kulagi-flags';
const flags = (() => { try { return JSON.parse(localStorage.getItem(FLAGS)) || {}; } catch { return {}; } })();
const setFlag = (k, v = true) => { flags[k] = v; try { localStorage.setItem(FLAGS, JSON.stringify(flags)); } catch { /* private mode */ } };

const store = createStore();
const atHome = () => document.body.dataset.screen === 'home';
let syncNote = () => {};
const sync = createSync(store, { onChange: (changed) => { if (changed) { setFlag('started'); if (atHome()) renderHome(); } syncNote(); } });
store.onchange = sync.soon;
document.addEventListener('visibilitychange', () => { if (document.hidden) sync.flush(); else sync.sync(); });
window.addEventListener('online', () => sync.sync());
setInterval(() => { if (atHome() && !document.hidden) sync.sync(); }, 30000); // both devices open side by side
installUnlock();

// ---- some phone browsers still report more height than they show: then use what is really visible.
const app = document.getElementById('app');
function fitHeight() {
  app.style.height = '';
  if ((window.visualViewport?.scale ?? 1) > 1.01) return; // zoomed in by hand
  if (app.offsetHeight > innerHeight + 1) app.style.height = `${innerHeight}px`;
}
for (const t of ['resize', 'orientationchange', 'pageshow']) window.addEventListener(t, fitHeight);
window.visualViewport?.addEventListener('resize', fitHeight);
fitHeight();

// ---- navigation: Home is the base entry, everything else one entry above it, so Android "back" returns to Home.
function enter() { if (!history.state?.inner) history.pushState({ inner: true }, ''); }
function home() { if (history.state?.inner) history.back(); else renderHome(); }
window.addEventListener('popstate', () => { stop(); releaseKeys(); renderHome(); });

const nameOf = (l) => (l.write ? `Yazıyla · ${l.title}` : `Ünite ${l.unitId.slice(1)} · ${l.title}`);
const ctx = { store, home, nameOf, open: (id) => { setFlag('started'); enter(); navigator.storage?.persist?.().catch(() => {}); runLesson(ctx, id); } };

// ---- install
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
const isApple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
let prompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; if (document.body.dataset.screen === 'home') renderHome(); });
window.addEventListener('appinstalled', () => { prompt = null; if (document.body.dataset.screen === 'home') renderHome(); });
const install = () => (prompt && !standalone() ? async () => { const p = prompt; prompt = null; await p.prompt(); renderHome(); } : null);

function hero() {
  const saved = savedSession(store);
  if (saved) {
    const { info, session } = saved;
    const p = place.get();
    const onCard = p.id === info.id && p.card < info.cards.length;
    const where = onCard ? `kart ${p.card + 1}/${info.cards.length}` : `${session.index + 1}/${session.total}`;
    return { id: info.id, where, title: 'Devam et', sub: `${info.unitId || info.write ? nameOf(info) : info.title} · ${where}`, act: () => ctx.open(info.id) };
  }
  const l = store.nextLesson();
  if (!l) return { title: 'Sınav provası', sub: '10 soru', act: () => ctx.open('exam') };
  return { id: l.id, title: Object.keys(store.state.done).length ? 'Devam et' : 'Başla', sub: nameOf(l), act: () => ctx.open(l.id) };
}

function renderHome() {
  if (applyUpdate()) return; // a new version waits for this moment, never for the middle of a lesson
  const { state } = store;
  if (isApple && !standalone() && !flags.installSeen) {
    return show(installScreen({ onDone: () => { setFlag('installSeen'); renderHome(); } }), 'install');
  }
  const h = hero();
  if (!flags.started && !state.active && !Object.keys(state.done).length && state.examBest == null) {
    show(welcomeScreen({ sub: h.sub, onStart: h.act, onAll: () => { setFlag('started'); renderHome(); }, install: install() }), 'home');
    return refreshOffline();
  }
  const row = (u, no) => {
    const p = store.unitProgress(u.id);
    const got = u.lessons.map((l) => state.done[l.id]?.stars).filter((s) => s != null);
    return {
      id: u.id, no, title: u.title, done: p.done, total: p.total,
      stars: got.length ? Math.round(got.reduce((a, b) => a + b, 0) / got.length) : 0,
      next: u.lessons.some((l) => l.id === h.id),
      dim: state.settings.fast && u !== WRITING && !u.lessons.some((l) => FAST_PATH.includes(l.id)),
      lessons: u.lessons.map((l) => ({
        id: l.id, title: l.title, stars: state.done[l.id]?.stars, next: l.id === h.id,
        active: h.where && l.id === h.id ? `Kaldığın yer: ${h.where}` : null,
      })),
    };
  };
  const units = UNITS.map((u, i) => row(u, i + 1));
  show(homeScreen({
    hero: h, units, writing: row(WRITING, 'Aa'), exam: { best: state.examBest }, fast: state.settings.fast, install: install(),
    onFast: (v) => { store.setSettings({ fast: v }); renderHome(); },
    onLesson: ctx.open, onExam: () => ctx.open('exam'),
    onSettings: () => { enter(); renderSettings(); },
  }), 'home');
  refreshOffline();
}

function renderSettings() {
  show(settingsScreen({
    accent: store.state.settings.accent,
    onAccent: (accent) => store.setSettings({ accent }),
    fx: store.state.settings.fx,
    onFx: (fx) => { store.setSettings({ fx }); if (fx) effect('good'); else stop(); },
    link: {
      get code() { return sync.room && showCode(sync.room); },
      get last() { return sync.last; },
      get failed() { return sync.failed; },
      create: sync.create,
      leave: sync.leave,
      // The short code of the first version still works; it copies finished lessons once.
      join: async (c) => { const r = readCode(c).length === 8 ? store.importCode(c) : await sync.join(c); if (r.ok) setFlag('started'); return r; },
      watch: (f) => { syncNote = f; if (sync.room) sync.sync(); },
    },
    onReset: () => { stop(); store.reset(); place.clear(); setFlag('started', false); home(); },
    back: home,
  }), 'settings');
}

if (history.state?.inner) history.replaceState(null, ''); // reload inside a lesson: start from Home, his place is saved
renderHome();
startOffline({ accent: () => store.state.settings.accent, atHome });
sync.sync();
