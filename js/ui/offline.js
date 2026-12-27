// Page side of sw.js: asks for the clips batch by batch, shows the progress on Home, installs updates only on Home.
let reg = null;
let text = '';
let updating = false;
let reloadOnHome = false;
let opts = { accent: () => 'auto', atHome: () => true };

export function refreshOffline() {
  const el = document.getElementById('offline');
  if (el) el.textContent = text;
}
function say(t) { text = t; refreshOffline(); }

/** A really new version: another worker is already active. The very first worker is "waiting" for a moment too. */
const newVersion = () => (reg?.waiting?.state === 'installed' && reg.active?.state === 'activated' && navigator.serviceWorker.controller ? reg.waiting : null);

/** Called whenever Home is about to be drawn. Returns true when the page is going to reload into a new version. */
export function applyUpdate() {
  if (reloadOnHome) { location.reload(); return true; }
  const next = newVersion();
  if (next) { updating = true; next.postMessage({ type: 'activate' }); }
  return false;
}

function ask(message, ms = 90000) {
  return new Promise((resolve, reject) => {
    const sw = reg?.active;
    if (!sw) return reject(new Error('no worker'));
    const ch = new MessageChannel();
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    ch.port1.onmessage = (e) => { clearTimeout(t); resolve(e.data); };
    sw.postMessage(message, [ch.port2]);
  });
}

let running = false;
async function fill() {
  if (running) return;
  running = true;
  let failures = 0;
  try {
    for (;;) {
      if (updating) return; // a worker busy with clips delays the new version; the new page carries on downloading
      let r;
      try { r = await ask({ type: 'audio', prefer: opts.accent() === 'us' ? 'us' : 'uk' }); } catch { r = { error: true }; }
      if (r.total && r.done >= r.total) return say('İnternetsiz hazır');
      if (r.error) {
        if (r.total) say(`İnternetsiz kullanım hazırlanıyor… %${Math.floor((100 * r.done) / r.total)}`);
        if (++failures > 4 || !navigator.onLine) return; // tries again on 'online' or when the app is reopened
        await new Promise((x) => setTimeout(x, 3000 * failures));
        continue;
      }
      failures = 0;
      say(`İnternetsiz kullanım hazırlanıyor… %${Math.floor((100 * r.done) / r.total)}`);
    }
  } finally { running = false; }
}

export async function startOffline(o) {
  opts = o;
  if (!('serviceWorker' in navigator)) return;
  try {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!updating) return; // first install, or another tab updated: this page has all its modules already
      if (opts.atHome()) location.reload(); else reloadOnHome = true;
    });
    reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    const ready = () => { if (opts.atHome()) applyUpdate(); };
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') ready(); }); });
    ready();
    await navigator.serviceWorker.ready;
    fill();
    window.addEventListener('online', fill);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { fill(); reg.update().catch(() => {}); } });
  } catch { /* the app works without a worker, only not offline */ }
}
