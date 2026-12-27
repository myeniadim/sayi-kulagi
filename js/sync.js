// Keeps two devices on the same progress. One room per child in a Firebase Realtime Database, plain REST, no SDK.
// A room holds only lesson progress under a random 10-character code; nobody can list rooms (firebase/database.rules.json).
// The app never waits for this: everything works from localStorage and is merged when there is a connection.
const URL_BASE = 'https://sayi-kulagi-default-rtdb.europe-west1.firebasedatabase.app/rooms/';
const KEY = 'sayi-kulagi-oda';
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const MAX = 20000;

export const showCode = (room) => `${room.slice(0, 5)}-${room.slice(5)}`;
export const readCode = (str) => String(str ?? '').toUpperCase().replace(/İ/g, 'I').replace(/[\s\-–—_.]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
const valid = (room) => typeof room === 'string' && room.length === 10 && [...room].every((c) => ALPHABET.includes(c));
const newRoom = () => [...crypto.getRandomValues(new Uint8Array(10))].map((b) => ALPHABET[b % 32]).join('');

const NO_NET = 'İnternete bağlanamadım. Bağlantıyı kontrol edip tekrar dene.';

/** onChange(changed): after every finished sync; changed = progress from the other device arrived. */
export function createSync(store, { storage = null, fetcher = (...a) => fetch(...a), onChange = () => {}, delay = 1500, limit = 12000 } = {}) {
  let box = storage;
  if (!box) try { box = globalThis.localStorage; } catch { box = null; }
  let room = null, last = 0, failed = false, timer = 0, queue = Promise.resolve();
  try { const r = box.getItem(KEY); if (valid(r)) room = r; } catch { /* no storage */ }
  const keep = (r) => { room = r; try { if (r) box.setItem(KEY, r); else box.removeItem(KEY); } catch { /* this visit only */ } };

  /** A request that hangs must not block the ones after it. */
  async function ask(url, options, use) {
    const stop = new AbortController();
    let t;
    const late = new Promise((_, no) => { t = setTimeout(() => { stop.abort(); no(new Error('timeout')); }, limit); });
    try { return await Promise.race([fetcher(url, { ...options, signal: stop.signal, keepalive: true }).then(use), late]); } finally { clearTimeout(t); }
  }

  const read = (id) => ask(`${URL_BASE}${id}.json`, { headers: { 'X-Firebase-ETag': 'true' }, cache: 'no-store' }, async (res) => {
    if (!res.ok) throw new Error(`read ${res.status}`);
    const body = await res.json();
    let data = null;
    if (body) try { data = JSON.parse(body.s); } catch { data = {}; }
    return { data, etag: res.headers.get('ETag') };
  });
  /** false: somebody else wrote in between. */
  async function write(id, snapshot, etag) {
    let s = JSON.stringify(snapshot);
    if (s.length > MAX) s = JSON.stringify({ ...snapshot, active: null });
    return ask(`${URL_BASE}${id}.json`, { method: 'PUT', headers: { 'if-match': etag }, body: JSON.stringify({ s, t: { '.sv': 'timestamp' } }) }, (res) => {
      if (res.status === 412) return false;
      if (!res.ok) throw new Error(`write ${res.status}`);
      return true;
    });
  }

  /** Merge in, merge out. Both directions in one round; safe when both devices do it at once. */
  async function round(id, joining = false) {
    let changed = false;
    for (let i = 0; i < 5; i++) {
      const { data, etag } = await read(id);
      if (joining && !data) return { missing: true };
      if (data && store.merge(data, { joining: joining && i === 0 })) changed = true;
      const mine = store.snapshot();
      if (data && JSON.stringify(mine) === JSON.stringify(store.normal(data))) return { changed };
      if (await write(id, mine, etag)) return { changed };
    }
    throw new Error('busy');
  }
  const inLine = (job) => { const p = queue.then(job); queue = p.catch(() => {}); return p; };

  function sync() {
    clearTimeout(timer); timer = 0;
    return inLine(async () => {
      if (!room) return false;
      const id = room;
      try {
        const { changed } = await round(id);
        last = Date.now(); failed = false;
        onChange(changed);
        return true;
      } catch { failed = true; onChange(false); return false; }
    });
  }

  return {
    get room() { return room; },
    get last() { return last; },
    get failed() { return failed; },
    sync,
    soon() { if (room) { clearTimeout(timer); timer = setTimeout(sync, delay); } },
    /** Leaving the app: send what is still waiting. */
    flush() { if (timer) sync(); },
    create: () => inLine(async () => {
      if (room) return { ok: true };
      const id = newRoom();
      try { if (!await write(id, store.snapshot(), 'null_etag')) throw new Error('taken'); } catch { return { ok: false, error: NO_NET }; }
      keep(id); last = Date.now(); failed = false;
      return { ok: true };
    }),
    join: (code) => inLine(async () => {
      const id = readCode(code);
      if (!valid(id)) return { ok: false, error: 'Kod 10 harf ve rakamdan oluşur. Eksik ya da fazla var mı?' };
      try { if ((await round(id, true)).missing) return { ok: false, error: 'Bu kodu bulamadım. Harfleri tek tek kontrol et.' }; } catch { return { ok: false, error: NO_NET }; }
      keep(id); last = Date.now(); failed = false;
      return { ok: true };
    }),
    leave() { clearTimeout(timer); timer = 0; keep(null); last = 0; failed = false; },
  };
}
