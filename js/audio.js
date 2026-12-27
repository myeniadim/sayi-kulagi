// One <audio> element for the whole app. iOS mutes WebAudio in silent mode, and Safari's range requests
// fail against service-worker responses, so clips are fetched whole and played from object URLs.
const el = new Audio();
el.preload = 'auto';

const LIMIT = 48;
const urls = new Map(); // path -> Promise<object URL>
let token = 0;
let finish = null;      // resolves the running playback promise
let unlocked = false;

export const clipPath = (clip, voice, slow) => `audio/${voice}/${clip}${slow ? '-s' : ''}.mp3`;

async function load(path) {
  let res;
  try { res = await fetch(path); } catch { throw new Error('offline'); }
  if (!res.ok) throw new Error(res.status === 504 ? 'offline' : 'missing');
  return URL.createObjectURL(new Blob([await res.arrayBuffer()], { type: res.headers.get('content-type') || 'audio/mpeg' }));
}

function url(path) {
  let p = urls.get(path);
  if (p) { urls.delete(path); urls.set(path, p); return p; }
  p = load(path);
  urls.set(path, p);
  p.catch(() => urls.delete(path));
  while (urls.size > LIMIT) {
    const [old, u] = urls.entries().next().value;
    urls.delete(old);
    u.then((x) => { if (el.src !== x) URL.revokeObjectURL(x); }, () => {});
  }
  return p;
}

export function preload(clip, voice, slow = false) { url(clipPath(clip, voice, slow)).catch(() => {}); }

function silence() {
  const n = 400, b = new DataView(new ArrayBuffer(44 + n));
  const s = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); b.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true);
  b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true);
  b.setUint16(32, 1, true); b.setUint16(34, 8, true); s(36, 'data'); b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }));
}

/** Browsers allow later programmatic play() once play() ran inside a tap. Capture phase: before any handler. */
export function installUnlock() {
  const quiet = silence();
  const on = () => {
    if (unlocked) return;
    unlocked = true;
    if (!finish) { el.src = quiet; el.play().catch((e) => { if (e.name === 'NotAllowedError') unlocked = false; }); }
  };
  for (const t of ['click', 'touchend', 'keydown']) window.addEventListener(t, on, { capture: true, passive: true });
}

function settle(result) { const f = finish; finish = null; f?.(result); }
el.addEventListener('ended', () => settle('ended'));
el.addEventListener('error', () => { if (finish) settle('missing'); });

export function stop(reason = 'stopped') {
  token++;
  el.pause();
  settle(reason);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) stop('hidden'); });

/**
 * Play one clip. Resolves with 'ended' | 'stopped' | 'hidden' | 'blocked' | 'missing' | 'offline'.
 * onstart(durationSeconds) fires when sound really starts.
 */
export async function play(clip, voice, { slow = false, onstart } = {}) {
  stop();
  const mine = token;
  let src;
  try {
    src = await url(clipPath(clip, voice, slow));
  } catch (e) {
    // A clip that is absent in this voice may still exist in the other one: better than silence.
    const other = voice === 'uk' ? 'us' : 'uk';
    try { src = await url(clipPath(clip, other, slow)); } catch { return mine === token ? e.message : 'stopped'; }
  }
  if (mine !== token) return 'stopped';
  const done = new Promise((r) => { finish = r; });
  el.src = src;
  try {
    await el.play();
  } catch (e) {
    if (mine === token) { finish = null; return e.name === 'NotAllowedError' ? 'blocked' : 'missing'; }
    return 'stopped';
  }
  if (mine === token) onstart?.(Number.isFinite(el.duration) ? el.duration : 0);
  return done;
}

// ---- short effects: right, wrong, lesson finished. Same <audio> element, so they never talk over a number.
const BUZZ = { good: 35, good2: 45, good3: [30, 40, 45], bad: [55, 70, 55], done: [35, 60, 35, 60, 110], perfect: [35, 60, 35, 60, 35, 60, 160, 120, 60, 90, 60] }; // phones only: iPads have no vibration
const effects = new Map();
const sfx = (name) => {
  if (!effects.has(name)) { const p = load(`sfx/${name}.mp3`); effects.set(name, p); p.catch(() => effects.delete(name)); }
  return effects.get(name);
};
export const warmEffects = () => Object.keys(BUZZ).forEach((n) => sfx(n).catch(() => {}));
export async function effect(name) {
  navigator.vibrate?.(BUZZ[name]);
  stop();
  const mine = token;
  let src;
  try { src = await sfx(name); } catch { return; }
  if (mine !== token) return;
  el.src = src;
  el.play().catch(() => {});
}

export const messageFor = (r) => ({
  offline: 'Bu ses henüz cihaza inmedi. İnternete bağlan, sonra tekrar dokun.',
  missing: 'Bu ses açılamadı. Tekrar dokunmayı dene.',
}[r] || '');

const LATE = new Set(['u5', 'u6', 'u7', 'u8']);
/** Accent rule: auto = UK in units 1-4, mixed from unit 5, in the exam and in the review. Stable per question id. */
export function voiceFor(accent, unitId, key = '') {
  if (accent === 'uk' || accent === 'us') return accent;
  if (/^u[1-8]$/.test(unitId) && !LATE.has(unitId)) return 'uk';
  let s = 0;
  for (const c of String(key)) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  return s % 2 ? 'us' : 'uk';
}
