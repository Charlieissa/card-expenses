/* סנכרון מוצפן למאגר פרטי ב-GitHub. הנתונים מוצפנים בדפדפן (AES-256-GCM) לפני השליחה. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Sync = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const API = 'https://api.github.com', FILE = 'expenses.enc.json', ITER = 600000;

  class SyncError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

  function toB64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const pipe = async (u8, stream) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer());

  /* המפתח נוצר כך שאי אפשר לחלץ אותו מהדפדפן, והסיסמה עצמה לא נשמרת */
  async function makeVault(pass, salt, iter) {
    salt = salt || crypto.getRandomValues(new Uint8Array(16)); iter = iter || ITER;
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return { key, salt: toB64(salt), iter };
  }

  async function seal(vault, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const packed = await pipe(new TextEncoder().encode(JSON.stringify(obj)), new CompressionStream('gzip'));
    const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, vault.key, packed));
    return JSON.stringify({ v: 1, iter: vault.iter, salt: vault.salt, iv: toB64(iv), data: toB64(data) });
  }

  function envelope(text) {
    let e = null;
    try { e = JSON.parse(text); } catch (x) { /* מטופל למטה */ }
    if (!e || e.v !== 1 || !(e.iter >= 100000 && e.iter <= 5000000) || ![e.salt, e.iv, e.data].every(x => typeof x === 'string'))
      throw new SyncError('format', 'קובץ הנתונים במאגר פגום או לא מוכר.');
    return e;
  }

  async function open(vault, text) {
    const e = envelope(text), wrong = new SyncError('password', 'הסיסמה לא מתאימה לנתונים שבמאגר.');
    if (e.salt !== vault.salt || e.iter !== vault.iter) throw wrong;
    let packed;
    try { packed = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(e.iv) }, vault.key, fromB64(e.data))); }
    catch (x) { throw wrong; }
    return JSON.parse(new TextDecoder().decode(await pipe(packed, new DecompressionStream('gzip'))));
  }

  /* קישור לחיבור מכשיר נוסף: המאגר ומפתח הגישה, מוצפנים באותה סיסמה.
     מבנה: iter (4 בתים) | salt (16) | iv (12) | תוכן מוצפן, ב-base64url */
  async function makeLink(vault, { repo, token }) {
    const iv = crypto.getRandomValues(new Uint8Array(12)), salt = fromB64(vault.salt);
    const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, vault.key, new TextEncoder().encode(`${repo}\n${token}`)));
    const out = new Uint8Array(32 + data.length);
    new DataView(out.buffer).setUint32(0, vault.iter); out.set(salt, 4); out.set(iv, 20); out.set(data, 32);
    return toB64(out).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  async function openLink(pass, code) {
    let u8 = null;
    try { u8 = fromB64(code.replace(/-/g, '+').replace(/_/g, '/')); } catch (e) { /* מטופל למטה */ }
    const iter = u8 && u8.length > 48 ? new DataView(u8.buffer).getUint32(0) : 0;
    if (iter < 100000 || iter > 5000000) throw new SyncError('format', 'קישור החיבור לא שלם. סרקו שוב את הקוד מהמחשב.');
    const vault = await makeVault(pass, u8.slice(4, 20), iter);
    let text;
    try { text = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8.slice(20, 32) }, vault.key, u8.slice(32))); }
    catch (e) { throw new SyncError('password', 'הסיסמה שגויה.'); }
    const [repo, token] = text.split('\n');
    return { repo, token };
  }

  function parseRepo(s) {
    const m = String(s).trim().replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\.git$/, '').replace(/\/+$/, '')
      .match(/^([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)$/);
    return m && !/^\.+$/.test(m[2]) ? `${m[1]}/${m[2]}` : null;
  }

  function client({ repo, token }) {
    async function call(path, opt = {}, accept = 'application/vnd.github+json') {
      let r;
      try {
        r = await fetch(API + path, { ...opt, cache: 'no-store', headers: { Accept: accept, Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', ...(opt.body ? { 'Content-Type': 'application/json' } : {}) } });
      } catch (e) { throw new SyncError('network', 'אין חיבור ל-GitHub. הסנכרון ימשיך כשהחיבור יחזור.'); }
      if (r.ok) return r;
      if (r.status === 401) throw new SyncError('auth', 'מפתח הגישה שגוי או שפג תוקפו.');
      if (r.status === 429 || (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0')) throw new SyncError('rate', 'GitHub ביקש להאט. הסנכרון יתבצע מאוחר יותר.');
      if (r.status === 403) throw new SyncError('auth', 'למפתח הגישה אין הרשאת Contents: Read and write למאגר.');
      if (r.status === 404) throw new SyncError('missing', 'המאגר לא נמצא, או שלמפתח הגישה אין גישה אליו.');
      if (r.status === 409 || r.status === 422) throw new SyncError('conflict', 'הנתונים השתנו בינתיים במכשיר אחר.');
      throw new SyncError('http', `שגיאה מ-GitHub (${r.status}).`);
    }
    return {
      // לא מסנכרנים למאגר ציבורי, גם כשהנתונים מוצפנים. נבדק בכל סנכרון, כי מאגר יכול להפוך לציבורי.
      async check() {
        const info = await (await call(`/repos/${repo}`)).json();
        if (info.private !== true) throw new SyncError('public', 'המאגר הזה ציבורי. צריך מאגר פרטי לנתונים.');
      },
      async head() {
        let list;
        try { list = await (await call(`/repos/${repo}/contents/`)).json(); }
        catch (e) { if (e.code === 'missing') return null; throw e; } // מאגר ריק; הגישה עצמה כבר נבדקה ב-check
        const f = Array.isArray(list) && list.find(x => x.name === FILE);
        return f ? f.sha : null;
      },
      read: async sha => (await call(`/repos/${repo}/git/blobs/${encodeURIComponent(sha)}`, {}, 'application/vnd.github.raw+json')).text(),
      async write(text, sha) {
        const body = { message: 'עדכון נתונים', content: toB64(new TextEncoder().encode(text)) };
        if (sha) body.sha = sha;
        return (await (await call(`/repos/${repo}/contents/${FILE}`, { method: 'PUT', body: JSON.stringify(body) })).json()).content.sha;
      }
    };
  }

  /* איחוד של שני מכשירים שהשתנו במקביל. קובץ שהוסר באחד מהם לא חוזר, ובהגדרות סותרות המכשיר הזה קובע. */
  function merge(local, remote) {
    const deleted = { ...remote.deleted, ...local.deleted }, gone = id => Object.prototype.hasOwnProperty.call(deleted, id);
    const tx = new Map();
    for (const t of remote.tx.concat(local.tx)) if (!gone(t.file) && !tx.has(t.id)) tx.set(t.id, t);
    const list = [...tx.values()], count = new Map();
    for (const t of list) count.set(t.file, (count.get(t.file) || 0) + 1);
    const byId = (a, b) => [...new Map(a.concat(b).map(x => [x.id, x])).values()];
    return {
      ...remote, deleted, tx: list,
      files: byId(remote.files, local.files).filter(f => count.has(f.id)).map(f => ({ ...f, count: count.get(f.id) })),
      merchantRules: { ...remote.merchantRules, ...local.merchantRules },
      budgets: { ...remote.budgets, ...local.budgets },
      rates: { ...remote.rates, ...local.rates },
      customCats: byId(remote.customCats, local.customCats)
    };
  }

  /* מחזור סנכרון אחד.
     st: { sha, dirty } שנשמר בין טעינות. hooks: state(), rev(), apply(state), valid(state), saved() */
  async function cycle(cl, vault, st, hooks) {
    await cl.check();
    for (let attempt = 0; ; attempt++) {
      const rev0 = hooks.rev(), head = await cl.head();
      if (head && head !== st.sha) {
        const remote = await open(vault, await cl.read(head));
        if (!hooks.valid(remote)) throw new SyncError('format', 'הנתונים שבמאגר לא תקינים.');
        const clean = st.sha && !st.dirty && hooks.rev() === rev0;
        const next = clean ? remote : merge(hooks.state(), remote);
        hooks.apply(next);
        st.sha = head; st.dirty = !clean && JSON.stringify(next) !== JSON.stringify(remote); hooks.saved();
      }
      if (head && !st.dirty) return;
      const rev1 = hooks.rev(), text = await seal(vault, hooks.state());
      try { st.sha = await cl.write(text, head); }
      catch (e) { if (e.code === 'conflict' && attempt < 3) continue; throw e; }
      if (hooks.rev() === rev1) { st.dirty = false; hooks.saved(); return; }
      hooks.saved();
    }
  }

  return { SyncError, makeVault, seal, open, makeLink, openLink, envelope, fromB64, parseRepo, client, merge, cycle, FILE };
});
