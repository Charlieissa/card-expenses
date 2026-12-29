const test = require('node:test');
const assert = require('node:assert');
const Y = require('../js/sync.js');

/* GitHub מדומה: אותם נתיבים וקודי שגיאה, בזיכרון */
function fakeGitHub({ priv = true } = {}) {
  const g = { blobs: {}, head: null, n: 0, calls: [], beforePut: null, down: false };
  const res = (status, body) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  globalThis.fetch = async (url, o) => {
    if (g.down) throw new TypeError('offline');
    const p = url.replace('https://api.github.com/repos/u/data', '');
    g.calls.push([o.method || 'GET', p, o.body]);
    if (o.headers.Authorization !== 'Bearer tok') return res(401, {});
    if (p === '') return res(200, { private: priv });
    if (p === '/contents/') return g.head ? res(200, [{ name: Y.FILE, sha: g.head }]) : res(404, {});
    if (p.startsWith('/git/blobs/')) return res(200, g.blobs[p.slice(11)]);
    if (o.method === 'PUT') {
      if (g.beforePut) { const f = g.beforePut; g.beforePut = null; await f(); }
      const b = JSON.parse(o.body);
      if ((b.sha || null) !== g.head) return res(b.sha ? 409 : 422, {});
      g.head = `s${++g.n}`; g.blobs[g.head] = Buffer.from(b.content, 'base64').toString();
      return res(200, { content: { sha: g.head } });
    }
    return res(500, {});
  };
  return g;
}
const state = (o = {}) => ({ v: 1, tx: [], files: [], merchantRules: {}, budgets: {}, rates: {}, customCats: [], deleted: {}, ...o });
const withFile = (fid, ...ids) => state({ files: [{ id: fid, name: fid, count: ids.length }], tx: ids.map(id => ({ id, merchant: `עסק ${id}`, file: fid })) });
function device(S, vault) {
  const d = { S, rev: 0, st: { sha: null, dirty: true } };
  const hooks = { state: () => d.S, rev: () => d.rev, valid: () => true, apply: s => { d.S = structuredClone(s); d.rev++; }, saved() {} };
  d.sync = () => Y.cycle(Y.client({ repo: 'u/data', token: 'tok' }), vault, d.st, hooks);
  d.edit = f => { f(d.S); d.rev++; d.st.dirty = true; };
  return d;
}
const ids = d => d.S.tx.map(t => t.id).sort();
const vaultP = Y.makeVault('סיסמה ארוכה מאוד', null, 100000);

test('הצפנה: הלוך ושוב, סיסמה שגויה, ושום טקסט גלוי', async () => {
  const v = await vaultP, text = await Y.seal(v, { a: 'שופרסל' });
  assert.deepEqual(await Y.open(v, text), { a: 'שופרסל' });
  assert.ok(!text.includes('שופרסל'));
  const bad = await Y.makeVault('סיסמה אחרת לגמרי', Y.fromB64(v.salt), v.iter);
  await assert.rejects(Y.open(bad, text), { code: 'password' });
  assert.equal(v.key.extractable, false);
});

test('שני מכשירים: מאגר ריק, העלאה, משיכה, ומחיקה שלא חוזרת', async () => {
  const g = fakeGitHub(), v = await vaultP;
  const a = device(withFile('f1', '1', '2'), v), b = device(withFile('f2', '3'), v);
  await a.sync(); await b.sync(); await a.sync();
  assert.deepEqual([ids(a), ids(b)], [['1', '2', '3'], ['1', '2', '3']]);
  assert.ok(!Object.values(g.blobs).join('').includes('עסק'));
  a.edit(S => { S.tx = S.tx.filter(t => t.file !== 'f1'); S.files = S.files.filter(f => f.id !== 'f1'); S.deleted.f1 = 1; });
  b.edit(S => { S.budgets.home = 500; });
  await a.sync(); await b.sync(); await a.sync();
  assert.deepEqual([ids(a), ids(b), a.S.budgets.home], [['3'], ['3'], 500]);
  const before = g.n; await a.sync(); await b.sync();
  assert.equal(g.n, before, 'בלי שינוי אין כתיבה');
});

test('התנגשות באמצע כתיבה: שום צד לא נדרס', async () => {
  const g = fakeGitHub(), v = await vaultP;
  const a = device(withFile('f1', '1'), v), b = device(withFile('f2', '2'), v);
  await a.sync(); await b.sync(); await a.sync();
  a.edit(S => { S.merchantRules.x = 'home'; }); b.edit(S => { S.merchantRules.y = 'pets'; });
  g.beforePut = () => b.sync();
  await a.sync(); await b.sync();
  assert.deepEqual([a.S.merchantRules, b.S.merchantRules], [{ x: 'home', y: 'pets' }, { x: 'home', y: 'pets' }]);
});

test('שינוי בזמן שליחה נשלח גם הוא', async () => {
  const g = fakeGitHub(), v = await vaultP, a = device(withFile('f1', '1'), v);
  g.beforePut = async () => a.edit(S => { S.budgets.pets = 9; });
  await a.sync();
  assert.equal((await Y.open(v, g.blobs[g.head])).budgets.pets, 9);
  assert.equal(a.st.dirty, false);
});

test('מאגר ציבורי נדחה בלי לשלוח, וניתוק רשת שומר את השינוי להמשך', async () => {
  let g = fakeGitHub({ priv: false }); const v = await vaultP;
  await assert.rejects(device(withFile('f1', '1'), v).sync(), { code: 'public' });
  assert.ok(g.calls.every(c => c[0] === 'GET'));
  g = fakeGitHub(); g.down = true;
  const a = device(withFile('f1', '1'), v);
  await assert.rejects(a.sync(), { code: 'network' });
  assert.equal(a.st.dirty, true);
  g.down = false; await a.sync(); assert.equal(a.st.dirty, false);
});

test('קישור חיבור: נפתח רק בסיסמה הנכונה ולא חושף את המפתח', async () => {
  const code = await Y.makeLink(await vaultP, { repo: 'u/data', token: 'github_pat_secret' });
  assert.match(code, /^[\w-]+$/);
  assert.ok(!Buffer.from(code, 'base64url').toString('latin1').includes('secret'));
  assert.deepEqual(await Y.openLink('סיסמה ארוכה מאוד', code), { repo: 'u/data', token: 'github_pat_secret' });
  await assert.rejects(Y.openLink('סיסמה אחרת', code), { code: 'password' });
  await assert.rejects(Y.openLink('x', code.slice(0, 20)), { code: 'format' });
});

test('כתובת מאגר', () => {
  assert.equal(Y.parseRepo('https://github.com/u/data.git'), 'u/data');
  assert.equal(Y.parseRepo('u/data/'), 'u/data');
  for (const s of ['data', 'https://evil.com/u/data', 'u/..', 'u/a/b']) assert.equal(Y.parseRepo(s), null);
});
