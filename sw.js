// Shell: precached per version, served cache-first. Audio: its own cache that survives app updates.
// VERSION is a hash of the shell files. After any change to them run: node tests/e2e/stamp-sw.mjs
const VERSION = '68a26386fd7b';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/audio.js', 'js/numbers.js', 'js/content.js', 'js/pool.js', 'js/engine.js', 'js/progress.js', 'js/writing.js', 'js/guide.js', 'js/sync.js',
  'js/ui/dom.js', 'js/ui/inputs.js', 'js/ui/diff.js', 'js/ui/question.js', 'js/ui/meet.js', 'js/ui/home.js',
  'js/ui/flow.js', 'js/ui/result.js', 'js/ui/mascot.js', 'js/ui/settings.js', 'js/ui/offline.js',
  'sfx/good.mp3', 'sfx/good2.mp3', 'sfx/good3.mp3', 'sfx/bad.mp3', 'sfx/done.mp3', 'sfx/perfect.mp3',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-192.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png',
];
const PREFIX = 'sayi-kulagi-'; // other apps on the same github.io origin have their own caches
const SHELL_CACHE = `${PREFIX}shell-${VERSION}`;
const AUDIO_CACHE = `${PREFIX}audio-v1`;
const META = 'audio/.meta'; // { version, checked: [...] } kept next to the clips
const BATCH = 24;
const PARALLEL = 6;
const abs = (p) => new URL(p, self.registration.scope).href;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL.map((p) => new Request(abs(p), { cache: 'no-cache' })))));
  // No skipWaiting: the page says when (on Home, never during a lesson).
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== SHELL_CACHE && k !== AUDIO_CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data?.type === 'activate') self.skipWaiting();
  if (e.data?.type === 'pause') paused = true; // a new version wants to take over: finish the clip in hand, no more
  if (e.data?.type === 'audio') {
    const port = e.ports[0];
    e.waitUntil(batch(e.data.prefer).then((r) => port.postMessage(r), () => port.postMessage({ error: true })));
  }
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  const scope = new URL(self.registration.scope);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const path = url.pathname.slice(scope.pathname.length);
  if (/^audio\/.+\.mp3$/.test(path)) return e.respondWith(clip(url.href));
  if (path === 'audio/manifest.json') return;
  if (request.mode === 'navigate') return e.respondWith(shell(abs('index.html'), request));
  if (SHELL.includes(path)) e.respondWith(shell(url.origin + url.pathname, request));
});

async function shell(key, request) {
  const hit = await (await caches.open(SHELL_CACHE)).match(key);
  return hit || fetch(request);
}

async function clip(href) {
  const cache = await caches.open(AUDIO_CACHE);
  const hit = await cache.match(href);
  if (hit) return hit;
  try {
    const res = await fetch(href);
    if (res.status === 200) await cache.put(href, res.clone()).catch(() => {}); // full storage must not break playback
    return res;
  } catch { return new Response('', { status: 504 }); }
}

// ---- background download, one batch per message so that the browser may stop the worker in between
let list = null; // { version, files }
async function manifest(cache) {
  if (list) return list;
  const key = abs('audio/manifest.json');
  try {
    const res = await fetch(key, { cache: 'no-cache' });
    if (res.ok) {
      const copy = res.clone();
      const m = await res.json();
      await cache.put(key, copy);
      return (list = m);
    }
  } catch { /* offline: use the saved one */ }
  const saved = await cache.match(key);
  return saved ? saved.json() : null;
}

let paused = false;
async function batch(prefer) {
  paused = false;
  const cache = await caches.open(AUDIO_CACHE);
  const m = await manifest(cache);
  if (!m?.files?.length) return { error: true };
  const meta = await (await cache.match(abs(META)))?.json() || { version: m.version, checked: [] };
  // New manifest: clips we already have are only re-validated (304 = keep), new ones are downloaded.
  if (meta.version !== m.version && meta.target !== m.version) { meta.target = m.version; meta.checked = []; }
  const stale = meta.target === m.version ? new Set(m.files.filter((f) => !meta.checked.includes(f))) : new Set();
  const have = new Set((await cache.keys()).map((r) => r.url));
  const url = (f) => abs(`audio/${f}`);
  const rank = (f) => (f.startsWith(`${prefer}/`) ? 0 : 2) + (f.endsWith('-s.mp3') ? 1 : 0);
  const missing = m.files.filter((f) => !have.has(url(f)) || stale.has(f)).sort((a, b) => rank(a) - rank(b));
  const jobs = missing.slice(0, BATCH);
  let failed = 0, ok = 0;
  const work = async () => {
    for (let f = jobs.shift(); f && !paused; f = jobs.shift()) {
      try {
        const old = have.has(url(f)) ? await cache.match(url(f)) : null;
        const headers = {};
        if (old?.headers.get('etag')) headers['If-None-Match'] = old.headers.get('etag');
        if (old?.headers.get('last-modified')) headers['If-Modified-Since'] = old.headers.get('last-modified');
        const res = await fetch(url(f), old ? { headers, cache: 'no-store' } : {});
        if (res.status === 200) await cache.put(url(f), res);
        else if (res.status !== 304) throw new Error(String(res.status));
        ok++;
        if (stale.has(f)) meta.checked.push(f);
      } catch { failed++; }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, work));
  const left = missing.length - ok;
  if (left === 0) {
    const wanted = new Set([...m.files.map(url), abs(META), abs('audio/manifest.json')]);
    for (const r of await cache.keys()) if (!wanted.has(r.url)) await cache.delete(r);
    meta.version = m.version; delete meta.target; meta.checked = [];
  }
  await cache.put(abs(META), new Response(JSON.stringify(meta), { headers: { 'content-type': 'application/json' } }));
  return { done: m.files.length - left, total: m.files.length, error: ok === 0 && failed > 0 };
}
