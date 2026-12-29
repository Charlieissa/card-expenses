(function () {
  'use strict';
  const { CATEGORIES, normalizeMerchant } = Categories, A = Analytics;
  const KEY = 'card-expenses-v1';
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf0 = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 0 });
  const nf2 = new Intl.NumberFormat('he-IL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const plain = n => `${n < 0 ? '-' : ''}₪${nf0.format(Math.abs(Math.round(n)))}`;
  const money = n => `<bdi dir="ltr">${plain(n)}</bdi>`;
  const exact = (n, cur) => `<bdi dir="ltr">${n < 0 ? '-' : ''}${cur && cur !== 'ILS' ? esc(cur) + ' ' : '₪'}${nf2.format(Math.abs(n))}</bdi>`;
  const HEB = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
  const SHORT = ['ינו׳', 'פבר׳', 'מרץ', 'אפר׳', 'מאי', 'יוני', 'יולי', 'אוג׳', 'ספט׳', 'אוק׳', 'נוב׳', 'דצמ׳'];
  const monthName = m => `${HEB[+m.slice(5) - 1]} ${m.slice(0, 4)}`;
  const monthShort = m => `${SHORT[+m.slice(5) - 1]} ${m.slice(2, 4)}`;
  const dateHe = d => `<bdi dir="ltr">${d.split('-').reverse().join('/')}</bdi>`;

  const fresh = () => ({ v: 1, tx: [], files: [], merchantRules: {}, budgets: {}, customCats: [], rates: {}, basis: 'bill', demo: false, parser: 2, deleted: {} });
  let S = load();
  const ui = { month: null, card: '', cat: '', q: '', sort: 'date', dir: -1, limit: 50 };

  function valid(o) {
    const obj = x => x && typeof x === 'object' && !Array.isArray(x);
    return obj(o) && o.v === 1 && Array.isArray(o.tx) && Array.isArray(o.files) && obj(o.merchantRules) && obj(o.budgets) && Array.isArray(o.customCats) && obj(o.rates) && (o.deleted === undefined || obj(o.deleted)) &&
      o.tx.every(t => obj(t) && typeof t.id === 'string' && typeof t.merchant === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && /^\d{4}-\d{2}$/.test(t.billMonth) && Number.isFinite(t.amount) && typeof t.cur === 'string') &&
      o.customCats.every(c => obj(c) && typeof c.id === 'string' && typeof c.name === 'string');
  }
  function load() {
    try { const o = JSON.parse(localStorage.getItem(KEY)); if (valid(o)) return upgrade({ ...fresh(), ...o, parser: o.parser }); } catch (e) { /* מתחילים נקי */ }
    return fresh();
  }
  /* גרסה 1 קלטה מטבעות שגויים, לכן העסקאות שלה נמחקות וצריך להעלות שוב. הכללים והתקציבים נשמרים. */
  function upgrade(o) {
    if (o.parser !== 2) { if (o.tx.length && !o.demo) setTimeout(() => toast('תוקנה שגיאה בקריאת הקבצים. צריך להעלות את הקבצים שוב.')); o.tx = []; o.files = []; o.demo = false; o.parser = 2; }
    return o;
  }
  function save() {
    rev++;
    if (sync && !S.demo) { sync.dirty = true; saveSync(); clearTimeout(syncTimer); syncTimer = setTimeout(runSync, 2500); }
    return persist();
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
    catch (e) { toast('לא הצלחתי לשמור בדפדפן (האחסון מלא או חסום). הנתונים יאבדו כשהדף ייסגר, כדאי לייצא גיבוי מההגדרות.'); return false; }
  }
  const cats = () => CATEGORIES.concat(S.customCats);
  const catOf = id => cats().find(c => c.id === id) || CATEGORIES[CATEGORIES.length - 1];
  const catLabel = id => { const c = catOf(id); return `<span aria-hidden="true">${esc(c.icon || '🏷️')}</span> ${esc(c.name)}`; };

  function toast(msg) {
    const d = document.createElement('div');
    d.textContent = msg; $('#toast').append(d);
    setTimeout(() => d.remove(), 7000);
  }
  function download(name, data, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  /* ---------- סנכרון ---------- */
  const SKEY = 'card-expenses-sync-v1';
  let rev = 0, syncTimer = 0, running = false, again = false, sync = loadSync(), status = { text: '', bad: false };

  function loadSync() {
    try { const o = JSON.parse(localStorage.getItem(SKEY)); return o && Sync.parseRepo(o.repo) && typeof o.token === 'string' ? o : null; } catch (e) { return null; }
  }
  function saveSync() { try { localStorage.setItem(SKEY, JSON.stringify(sync)); } catch (e) { /* הסנכרון ימשיך בזיכרון */ } }
  function idb(mode, fn) {
    return new Promise((res, rej) => {
      const o = indexedDB.open('card-expenses', 1);
      o.onupgradeneeded = () => o.result.createObjectStore('kv');
      o.onerror = () => rej(o.error);
      o.onsuccess = () => {
        const t = o.result.transaction('kv', mode), r = fn(t.objectStore('kv'));
        t.oncomplete = () => { o.result.close(); res(r.result); };
        t.onerror = t.onabort = () => { o.result.close(); rej(t.error); };
      };
    });
  }
  function setStatus(text, bad) {
    status = { text, bad: !!bad };
    const b = $('#syncStatus');
    b.hidden = !sync; b.textContent = text; b.classList.toggle('bad', !!bad);
    if ($('#syncLine')) $('#syncLine').textContent = text;
  }
  /* hooks של מחזור אחד. אם ניתקו את הסנכרון באמצע, המחזור נעצר ולא נוגע בנתונים */
  function hooksFor(st) {
    const alive = () => { if (sync !== st) throw new Sync.SyncError('stopped', ''); };
    return {
      state: () => { alive(); return S; }, rev: () => rev, valid,
      apply: next => { alive(); S = upgrade({ ...fresh(), ...next, parser: next.parser }); rev++; persist(); keepScroll(render); },
      saved: () => { alive(); saveSync(); }
    };
  }
  async function runSync() {
    if (!sync || S.demo) return setStatus('');
    if (running) { again = true; return; }
    running = true; clearTimeout(syncTimer);
    const st = sync;
    setStatus('מסנכרן…');
    try {
      const vault = await idb('readonly', s => s.get('vault'));
      if (!vault) throw new Sync.SyncError('password', 'צריך לחבר את הסנכרון מחדש.');
      const work = () => Sync.cycle(Sync.client(st), vault, st, hooksFor(st));
      await (navigator.locks ? navigator.locks.request('card-expenses-sync', work) : work());
      if (sync === st) setStatus(`✓ סונכרן ${new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}`);
    } catch (e) {
      if (sync === st && e.code !== 'stopped') { if (!(e instanceof Sync.SyncError)) console.error(e); setStatus(`⚠ ${e instanceof Sync.SyncError ? e.message : 'הסנכרון נכשל.'}`, true); }
    } finally {
      running = false;
      if (again) { again = false; runSync(); }
    }
  }
  async function connectSync(repoText, token, pass) {
    const repo = Sync.parseRepo(repoText);
    if (!repo) throw new Sync.SyncError('input', 'כתובת המאגר לא תקינה. צריך משהו כמו Charlieissa/card-expenses-data');
    const st = { repo, token: token.trim(), sha: null, dirty: true }, cl = Sync.client(st);
    await cl.check();
    const head = await cl.head();
    let vault;
    if (head) { // כבר יש נתונים: מאמתים את הסיסמה לפני ששומרים משהו
      const text = await cl.read(head), e = Sync.envelope(text);
      vault = await Sync.makeVault(pass, Sync.fromB64(e.salt), e.iter);
      await Sync.open(vault, text);
    } else vault = await Sync.makeVault(pass);
    await idb('readwrite', s => s.put(vault, 'vault'));
    if (S.demo) S = fresh();
    sync = st; saveSync(); await runSync();
  }
  function disconnectSync() {
    sync = null; clearTimeout(syncTimer); localStorage.removeItem(SKEY); setStatus('');
    idb('readwrite', s => s.delete('vault')).catch(() => {});
  }
  // נתונים שהוחלפו בהתחלה נקייה לא אמורים לדרוס את מה שבמאגר, אלא להתאחד איתו
  function startOver() { S = fresh(); if (sync) { sync.sha = null; saveSync(); } }

  function syncSection() {
    if (sync) return `<h3>סנכרון ל־GitHub</h3><p class="small">מחובר ל־<bdi>${esc(sync.repo)}</bdi>. <span id="syncLine">${esc(status.text)}</span></p>
      <div class="row"><button class="btn primary" id="syncPhone">חיבור טלפון או מכשיר נוסף</button><button class="btn" id="syncNow">סנכרון עכשיו</button><button class="btn danger" id="syncOff">ניתוק במכשיר הזה</button></div>`;
    return `<h3>סנכרון ל־GitHub</h3><p class="small muted">שומר את הנתונים מוצפנים במאגר פרטי שלך, כדי לראות אותם בכל מכשיר.</p>
      <ol class="small"><li><a class="link" target="_blank" rel="noopener noreferrer" href="https://github.com/new?name=card-expenses-data&visibility=private">יוצרים מאגר פרטי</a> בשם card-expenses-data.</li>
      <li><a class="link" target="_blank" rel="noopener noreferrer" href="https://github.com/settings/personal-access-tokens/new">יוצרים מפתח גישה</a>: תחת Repository access בוחרים Only select repositories ואת המאגר הזה בלבד, ותחת Permissions מוסיפים Contents עם Read and write.</li>
      <li>ממלאים כאן. בכל מכשיר נוסף משתמשים באותה סיסמה.</li></ol>
      <div class="fields"><label>המאגר הפרטי<input type="text" id="sRepo" dir="ltr" autocomplete="off" placeholder="user/card-expenses-data"></label>
      <label>מפתח גישה<input type="password" id="sToken" dir="ltr" autocomplete="off"></label>
      <label>סיסמת הצפנה (לפחות 10 תווים)<input type="password" id="sPass" autocomplete="new-password"></label><label>הסיסמה שוב<input type="password" id="sPass2" autocomplete="new-password"></label></div>
      <p class="small muted" style="margin-top:8px">שמרו את הסיסמה במקום בטוח. בלעדיה אי אפשר לפתוח את הנתונים שבמאגר. אל תחברו סנכרון במחשב משותף.</p>
      <button class="btn" id="syncOn">חיבור</button> <span id="syncErr" class="small up" role="alert"></span>`;
  }
  /* ---------- חיבור מכשיר נוסף ---------- */
  function qrSvg(text) {
    const q = qrcode(0, 'L'); q.addData(text, 'Byte'); q.make();
    const n = q.getModuleCount(); let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
    return `<svg viewBox="0 0 ${n + 8} ${n + 8}" class="qr" role="img" aria-label="קוד QR לחיבור מכשיר" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  }
  async function phoneDialog() {
    const dlg = $('#dlg'), vault = await idb('readonly', s => s.get('vault')).catch(() => null);
    if (!vault || !sync) return toast('צריך לחבר את הסנכרון מחדש.');
    const url = `${location.origin}${location.pathname}#connect=${await Sync.makeLink(vault, sync)}`;
    const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    dlg.innerHTML = `<h2>חיבור טלפון או מכשיר נוסף</h2>
      ${local ? '<p class="up">הקוד הזה עובד רק במחשב הזה. כדי לחבר טלפון, פתחו את המסך הזה באתר שב־GitHub.</p>' : ''}
      <ol><li>סרקו את הקוד במצלמה של הטלפון.</li><li>הקלידו את סיסמת ההצפנה.</li><li>שמרו את הדף במועדפים. אם הטלפון ישכח את החיבור, הסימנייה תבקש רק סיסמה.</li></ol>
      ${qrSvg(url)}
      <p class="small muted">הקוד מכיל את מפתח הגישה, מוצפן בסיסמה שלך. אל תשתפו אותו עם אחרים.</p>
      <div class="dlg-foot"><button class="btn" id="copyLink">העתקת הקישור</button><button class="btn primary" id="phoneClose">סגירה</button></div>`;
    $('#copyLink').onclick = () => navigator.clipboard.writeText(url).then(() => toast('הקישור הועתק.'), () => toast('ההעתקה נחסמה. סרקו את הקוד.'));
    $('#phoneClose').onclick = () => dlg.close();
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
  }
  /* כניסה דרך הקישור: הקוד נשאר בכתובת, כדי שסימנייה תמשיך לעבוד עם סיסמה בלבד */
  function unlockDialog() {
    const m = location.hash.match(/^#connect=([\w-]+)$/), dlg = $('#dlg');
    if (!m || sync || dlg.open) return;
    dlg.innerHTML = `<form id="unlock"><h2>כניסה לנתונים שלך</h2><p class="muted">הקלידו את סיסמת ההצפנה שבחרתם כשחיברתם את הסנכרון.</p>
      <div class="fields"><label>סיסמה<input type="password" id="uPass" autocomplete="current-password" autofocus></label></div>
      <p class="small up" id="uErr" role="alert"></p>
      <div class="dlg-foot"><button class="btn" type="button" id="uCancel">ביטול</button><button class="btn primary" id="uOk">כניסה</button></div></form>`;
    $('#uCancel').onclick = () => dlg.close();
    $('#unlock').onsubmit = async e => {
      e.preventDefault();
      const b = $('#uOk'), err = $('#uErr'), pass = $('#uPass').value;
      if (!pass || b.disabled) return;
      b.disabled = true; b.textContent = 'נכנס…'; err.textContent = '';
      try { const c = await Sync.openLink(pass, m[1]); await connectSync(c.repo, c.token, pass); dlg.close(); if (!status.bad) toast('מחובר. הנתונים יתעדכנו כאן אוטומטית.'); }
      catch (x) { if (!(x instanceof Sync.SyncError)) console.error(x); err.textContent = x instanceof Sync.SyncError ? x.message : 'הכניסה נכשלה.'; b.disabled = false; b.textContent = 'כניסה'; }
    };
    dlg.showModal();
  }
  function bindSync() {
    if ($('#syncPhone')) $('#syncPhone').onclick = phoneDialog;
    if ($('#syncNow')) $('#syncNow').onclick = runSync;
    if ($('#syncOff')) $('#syncOff').onclick = () => { if (confirm('לנתק את הסנכרון במכשיר הזה? הנתונים יישארו גם כאן וגם במאגר.')) { disconnectSync(); settings(); } };
    if ($('#syncOn')) $('#syncOn').onclick = async () => {
      const b = $('#syncOn'), err = t => { if ($('#syncErr')) $('#syncErr').textContent = t; }, p = $('#sPass').value;
      if (!$('#sToken').value.trim()) return err('חסר מפתח גישה.');
      if (p.length < 10) return err('הסיסמה צריכה להיות באורך 10 תווים לפחות.');
      if (p !== $('#sPass2').value) return err('הסיסמאות לא זהות.');
      b.disabled = true; err(''); b.textContent = 'מתחבר…';
      try { await connectSync($('#sRepo').value, $('#sToken').value, p); if ($('#dlg').open) settings(); if (!status.bad) toast('הסנכרון מחובר.'); }
      catch (e) { if (!(e instanceof Sync.SyncError)) console.error(e); err(e instanceof Sync.SyncError ? e.message : 'החיבור נכשל.'); b.disabled = false; b.textContent = 'חיבור'; }
    };
  }

  /* ---------- העלאה ---------- */
  function addParsed(name, res) {
    const have = new Set(S.tx.map(t => t.id));
    const add = res.tx.filter(t => !have.has(t.id));
    const fid = `f${Date.now()}${Math.random().toString(36).slice(2, 7)}`;
    if (add.length) {
      S.files.push({ id: fid, name, count: add.length, at: new Date().toISOString().slice(0, 10), bad: res.stats.checks.filter(c => !c.ok).map(c => ({ expected: c.expected, sum: c.sum })) });
      for (const t of add) S.tx.push({ ...t, file: fid });
    }
    const notes = [], checks = res.stats.checks;
    if (checks.length && checks.every(c => c.ok)) notes.push('הסכום תואם לדף הפירוט');
    if (res.stats.internal) notes.push(`${res.stats.internal} העברות פנימיות שמתקזזות לא נספרו`);
    if (res.tx.length - add.length) notes.push(`${res.tx.length - add.length} כבר היו קיימות`);
    if (res.stats.pending) notes.push(`${res.stats.pending} שטרם חויבו לא נספרו`);
    if (res.stats.noDate) notes.push(`${res.stats.noDate} שורות בלי תאריך תקין לא נקלטו, כדאי לבדוק אותן בקובץ`);
    return `${name}: נוספו ${add.length} עסקאות${notes.length ? ' (' + notes.join(', ') + ')' : ''}`;
  }

  async function handleFiles(list) {
    const files = [...list];
    if (!files.length) return;
    if (S.demo) startOver();
    const msgs = [];
    for (const f of files) {
      try {
        const wb = Parser.readWorkbook(await f.arrayBuffer());
        const res = Parser.parseWorkbook(wb, f.name);
        if (res.tx.length) msgs.push(addParsed(f.name, res));
        else if (res.stats.headerFound) msgs.push(`${f.name}: לא נמצאו עסקאות שחויבו${res.stats.pending ? ` (${res.stats.pending} טרם חויבו)` : ''}`);
        else {
          const manual = await mapDialog(wb, f.name);
          msgs.push(manual && manual.tx.length ? addParsed(f.name, manual) : `${f.name}: לא נקלטו עסקאות`);
        }
      } catch (e) {
        console.error(e);
        msgs.push(`${f.name}: לא הצלחתי לקרוא את הקובץ. אם הוא מוגן בסיסמה, שמרו אותו בלי סיסמה ונסו שוב.`);
      }
    }
    ui.month = null; ui.cat = ''; ui.card = '';
    save(); render(); toast(msgs.join('\n'));
  }

  /* מיפוי עמודות ידני לקובץ במבנה לא מוכר */
  function mapDialog(wb, name) {
    return new Promise(resolve => {
      const sheets = Parser.preview(wb);
      if (!sheets.length) return resolve(null);
      const dlg = $('#dlg');
      let si = 0, header = 0, result = null;
      const draw = () => {
        const rows = sheets[si].rows, width = Math.max(...rows.map(r => r.reduce((a, c, i) => (c ? i + 1 : a), 0)));
        const cols = [...Array(width).keys()];
        const opts = `<option value="">בחרו עמודה</option>` + cols.map(c => `<option value="${c}">${esc(rows[header][c] || `עמודה ${c + 1}`)}</option>`).join('');
        dlg.innerHTML = `<h2>לא זיהיתי את העמודות ב־${esc(name)}</h2><p class="muted">סמנו את שורת הכותרות ובחרו מה יש בכל עמודה.</p>
          <div class="fields">
            ${sheets.length > 1 ? `<label>גיליון<select id="mSheet">${sheets.map((s, i) => `<option value="${i}" ${i === si ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>` : ''}
            <label>תאריך<select id="mDate">${opts}</select></label><label>בית עסק<select id="mMerchant">${opts}</select></label><label>סכום חיוב<select id="mCharge">${opts}</select></label></div>
          <h3>שורת הכותרות</h3><div class="tbl" style="max-height:280px;overflow:auto"><table>${rows.map((r, i) => `<tr><td><input type="radio" name="hdr" value="${i}" aria-label="שורה ${i + 1}" ${i === header ? 'checked' : ''}></td>${cols.map(c => `<td class="small">${esc((r[c] || '').slice(0, 40))}</td>`).join('')}</tr>`).join('')}</table></div>
          <div class="dlg-foot"><button class="btn" id="mCancel">דילוג על הקובץ</button><button class="btn primary" id="mOk">קליטת העסקאות</button></div>`;
        const sh = $('#mSheet'); if (sh) sh.onchange = () => { si = +sh.value; header = 0; draw(); };
        dlg.querySelectorAll('[name=hdr]').forEach(r => { r.onchange = () => { header = +r.value; draw(); }; });
        $('#mCancel').onclick = () => dlg.close();
        $('#mOk').onclick = () => {
          const v = ['#mDate', '#mMerchant', '#mCharge'].map(s => $(s).value);
          if (v.some(x => x === '')) return toast('צריך לבחור תאריך, בית עסק וסכום.');
          const res = Parser.parseWorkbook(wb, name, { sheet: sheets[si].name, headerRow: header, map: { date: +v[0], merchant: +v[1], charge: +v[2] } });
          if (!res.tx.length) return toast('לא נמצאו עסקאות עם הבחירה הזו. בדקו את העמודות.');
          result = res; dlg.close();
        };
      };
      draw();
      dlg.addEventListener('close', () => resolve(result), { once: true });
      dlg.showModal();
    });
  }

  /* ---------- תצוגה ---------- */
  function render() {
    $('#topActions').hidden = !S.tx.length;
    if (!S.tx.length) return welcome();
    const all = A.enrich(S.tx, S);
    const cards = [...new Set(all.map(t => t.card).filter(Boolean))].sort();
    if (ui.card && !cards.includes(ui.card)) ui.card = '';
    const list = all.filter(t => !ui.card || t.card === ui.card);
    const months = A.monthsOf(list);
    if (ui.month === null || (ui.month !== 'all' && !months.includes(ui.month))) ui.month = months[months.length - 1];
    const scope = ui.month === 'all' ? list : list.filter(t => t.month === ui.month);
    const unconverted = [...new Set(list.filter(t => t.ils === null).map(t => t.cur))];

    $('#main').innerHTML = `
      <div class="filters">
        <label>תקופה<select id="fMonth"><option value="all">כל התקופה</option>${[...months].reverse().map(m => `<option value="${m}" ${m === ui.month ? 'selected' : ''}>${monthName(m)}</option>`).join('')}</select></label>
        ${cards.length > 1 ? `<label>כרטיס<select id="fCard"><option value="">כל הכרטיסים</option>${cards.map(c => `<option ${c === ui.card ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>` : ''}
        <label>חלוקה לחודשים<select id="fBasis"><option value="bill">לפי חודש החיוב</option><option value="date" ${S.basis === 'date' ? 'selected' : ''}>לפי תאריך הקנייה</option></select></label>
      </div>
      ${S.demo ? `<div class="notice">אלה נתונים בדויים להדגמה. <button class="link" data-act="reset-demo">ניקוי והתחלה עם הקבצים שלי</button></div>` : ''}
      ${unconverted.length ? `<div class="notice">יש חיובים במטבע זר (${unconverted.map(esc).join(', ')}) שלא נכללים בסיכומים, כי לא הוגדר שער המרה. <button class="link" data-act="settings">הגדרת שער</button></div>` : ''}
      ${S.files.flatMap(f => (f.bad || []).map(c => `<div class="notice">⚠ ${esc(f.name)}: בדף הפירוט רשום ${exact(+c.expected)}, אבל נקלטו ${exact(+c.sum)}. כדאי לבדוק את הקובץ.</div>`)).join('')}
      ${kpis(list, scope, months)}
      ${categoryCard(list, scope, months)}
      <div class="grid">${trendCard(list, months)}${insightsCard(list, scope)}${merchantsCard(scope)}${recurringCard(list)}${installmentsCard(list)}${weekdayCard(scope)}</div>
      <section class="card" id="txCard"></section>`;
    drawTx(scope);

    $('#fMonth').onchange = e => { ui.month = e.target.value; ui.limit = 50; render(); };
    $('#fBasis').onchange = e => { S.basis = e.target.value; ui.month = null; save(); render(); };
    if ($('#fCard')) $('#fCard').onchange = e => { ui.card = e.target.value; render(); };
  }

  function welcome() {
    $('#main').innerHTML = `<section class="welcome">
      <h2>מעלים את פירוט האשראי, רואים לאן הלך הכסף</h2>
      <p class="muted">סיכום לפי קטגוריות, ממוצעים, מנויים קבועים, תשלומים שנשארו וחיובים שכדאי לבדוק.</p>
      <div class="drop"><button class="btn primary" data-act="pick">בחירת קובצי אקסל</button><p class="muted">או גרירה לכאן. אפשר כמה חודשים וכמה כרטיסים יחד.</p></div>
      <p class="privacy">הקבצים מנותחים בדפדפן הזה ונשמרים בו. שום נתון לא נשלח החוצה, אלא אם מפעילים סנכרון מוצפן למאגר GitHub פרטי.</p>
      <p class="row"><button class="link" data-act="demo">צפייה בנתונים לדוגמה</button><button class="link" data-act="restore">שחזור מגיבוי</button>${sync ? '' : '<button class="link" data-act="settings">חיבור לנתונים שב־GitHub</button>'}</p></section>`;
  }

  function delta(now, base, label) {
    if (!(base > 0)) return '';
    const p = Math.round((now - base) / base * 100);
    if (!p) return `<div class="small muted">כמו ${label}</div>`;
    return `<div class="small ${p > 0 ? 'up' : 'down'}">${p > 0 ? '▲' : '▼'} ${Math.abs(p)}% ${p > 0 ? 'יותר' : 'פחות'} מ${label}</div>`;
  }

  function kpis(list, scope, months) {
    const tot = A.total(scope), one = ui.month !== 'all', prev = one ? months[months.indexOf(ui.month) - 1] : null;
    const buys = scope.filter(t => t.ils > 0), top = buys.reduce((a, t) => (!a || t.ils > a.ils ? t : a), null);
    const avg = A.total(list) / Math.max(1, months.length);
    return `<section class="kpis" aria-label="סיכום">
      <div class="kpi"><div class="muted">${one ? `סך הכל ב${monthName(ui.month)}` : `סך הכל ב־${months.length} חודשים`}</div><div class="v">${money(tot)}</div>${prev ? delta(tot, A.total(list.filter(t => t.month === prev)), monthName(prev)) : ''}</div>
      <div class="kpi"><div class="muted">ממוצע לחודש</div><div class="v">${money(avg)}</div><div class="small muted">על פני ${months.length} חודשים</div></div>
      <div class="kpi"><div class="muted">עסקאות</div><div class="v">${scope.length}</div><div class="small muted">ממוצע ${money(buys.length ? A.total(buys) / buys.length : 0)} לעסקה</div></div>
      <div class="kpi"><div class="muted">העסקה הגדולה</div><div class="v">${top ? money(top.ils) : '–'}</div><div class="small muted">${top ? `<bdi>${esc(top.merchant)}</bdi>` : ''}</div></div>
    </section>`;
  }

  function categoryCard(list, scope, months) {
    const rows = A.byCategory(list, scope, months), max = Math.max(1, ...rows.map(r => r.total)), sumPos = rows.reduce((s, r) => s + Math.max(0, r.total), 0) || 1;
    const one = ui.month !== 'all';
    return `<section class="card"><header><h2>הוצאות לפי קטגוריה</h2><span class="small muted">לחיצה על קטגוריה מסננת את רשימת העסקאות</span></header>
      <div class="cat head"><span>קטגוריה</span><span></span><span class="n">סכום</span><span class="n">חלק</span><span class="n c-avg">ממוצע חודשי</span><span>תקציב חודשי</span></div>
      ${rows.map(r => {
        const b = Number(S.budgets[r.cat]) || 0, use = one ? r.total : r.average, over = b && use > b;
        return `<button class="cat" data-cat="${esc(r.cat)}" aria-pressed="${ui.cat === r.cat}" data-tip="${esc(`${catOf(r.cat).name}\n${plain(r.total)} ב־${r.count} עסקאות`)}">
          <span>${catLabel(r.cat)}</span><span class="track"><span class="bar" style="display:block;width:${Math.max(0, r.total) / max * 100}%"></span></span>
          <span class="n num"><b>${money(r.total)}</b></span><span class="n num muted">${Math.round(Math.max(0, r.total) / sumPos * 100)}%</span><span class="n num muted c-avg">${money(r.average)}</span>
          ${b ? `<span class="budget small ${over ? 'over' : ''}">${over ? `⚠ חריגה של ${money(use - b)}` : `נשארו ${money(b - use)}`}<i><b style="width:${Math.min(100, Math.max(0, use) / b * 100)}%"></b></i></span>` : '<span class="budget none small muted">–</span>'}</button>`;
      }).join('')}</section>`;
  }

  function niceMax(v) {
    const p = Math.pow(10, Math.floor(Math.log10(Math.max(v, 1))));
    return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map(x => x * p).find(x => x >= v);
  }

  function trendCard(list, months) {
    const items = ui.cat ? list.filter(t => t.cat === ui.cat) : list;
    const first = months[0], last = months[months.length - 1];
    const span = Math.min(12, A.monthDiff(first, last) + 1), axis = [...Array(span).keys()].map(i => A.addMonths(last, i - span + 1));
    const data = axis.map(m => ({ m, has: months.includes(m), v: A.total(items.filter(t => t.month === m)) }));
    const avg = A.total(items) / Math.max(1, months.length);
    const W = 520, H = 230, L = 52, R = 8, T = 34, B = 26, top = niceMax(Math.max(avg, ...data.map(d => d.v)));
    const y = v => T + (H - T - B) * (1 - Math.max(0, v) / top), bw = (W - L - R) / data.length, w = Math.min(24, bw - 4);
    const tick = v => (v && top >= 10000 ? `${+(v / 1000).toFixed(1)}K` : nf0.format(v));
    const peak = data.reduce((a, d) => (d.v > a.v ? d : a));
    return `<section class="card"><header><h2>לאורך החודשים${ui.cat ? `: ${esc(catOf(ui.cat).name)}` : ''}</h2><span class="small muted">- - ממוצע ${money(avg)}</span></header>
      <svg class="chart" viewBox="0 0 ${W} ${H}" direction="ltr" role="group" aria-label="הוצאות לפי חודש">
      ${[0, .5, 1].map(f => `<line class="grid-l" x1="${L}" x2="${W - R}" y1="${y(top * f)}" y2="${y(top * f)}"/><text x="${L - 8}" y="${y(top * f) + 4}" text-anchor="end">${tick(top * f)}</text>`).join('')}
      ${data.map((d, i) => {
        const x = L + bw * i + (bw - w) / 2, h = y(0) - y(d.v), r = Math.min(4, h), sel = ui.month === 'all' || d.m === ui.month;
        return `${h > 0 ? `<path class="col ${sel ? '' : 'dim'}" d="M${x} ${y(0)}v${-(h - r)}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>` : ''}
          <text x="${x + w / 2}" y="${H - 8}" text-anchor="middle" direction="rtl">${data.length > 8 ? SHORT[+d.m.slice(5) - 1] : monthShort(d.m)}</text>`;
      }).join('')}
      <line class="avg" x1="${L}" x2="${W - R}" y1="${y(avg)}" y2="${y(avg)}"/>
      ${data.map((d, i) => {
        const lab = d.v > 0 && (d === peak || d.m === ui.month) ? `<text class="strong" x="${L + bw * (i + .5)}" y="${y(d.v) - 6}" text-anchor="middle">${plain(d.v)}</text>` : '';
        const tip = d.has ? `${monthName(d.m)}\n${plain(d.v)} (ממוצע ${plain(avg)})` : `${monthName(d.m)}\nלא הועלה קובץ`;
        return `${lab}<rect class="hit" x="${L + bw * i}" y="${T}" width="${bw}" height="${H - T}" data-tip="${esc(tip)}" ${d.has ? `data-month="${d.m}" tabindex="0" role="button" aria-label="${esc(tip.replace('\n', ' '))}"` : ''}/>`;
      }).join('')}</svg>
      <details><summary>הצגה כטבלה</summary><table>${data.map(d => `<tr><td>${monthName(d.m)}</td><td class="n">${d.has ? money(d.v) : 'אין נתונים'}</td></tr>`).join('')}</table></details></section>`;
  }

  function insightsCard(list, scope) {
    const out = [];
    if (ui.month !== 'all') for (const s of A.spikes(list, ui.month).slice(0, 3))
      out.push(['📈', `<b>${esc(catOf(s.cat).name)}</b>: ${money(s.now)}, לעומת ממוצע של ${money(s.avg)} בחודשים הקודמים`]);
    for (const d of A.duplicates(scope).slice(0, 3)) out.push(['👀', `ייתכן חיוב כפול: <b><bdi>${esc(d.name)}</bdi></b>, ${d.count} פעמים ${exact(d.amount)} ב־${dateHe(d.date)}`]);
    for (const r of A.recurring(list).filter(x => x.raised).slice(0, 3)) out.push(['⬆️', `חיוב קבוע שהתייקר: <b><bdi>${esc(r.name)}</bdi></b>, מ־${exact(r.prev)} ל־${exact(r.amount)}`]);
    const fees = scope.filter(t => t.cat === 'fees' && t.ils > 0);
    if (fees.length) out.push(['🏦', `עמלות וריבית: ${exact(A.total(fees))}`]);
    const small = scope.filter(t => t.ils > 0 && t.ils < 50 && !t.isInst);
    if (small.length >= 10) out.push(['☕', `${small.length} קניות קטנות (עד ₪50) הצטברו ל־${money(A.total(small))}`]);
    const other = scope.filter(t => t.cat === 'other');
    if (other.length) out.push(['🏷️', `${other.length} עסקאות בלי קטגוריה. <button class="link" data-cat="other">שיוך עכשיו</button>`]);
    return `<section class="card"><header><h2>כדאי לשים לב</h2></header>${out.length ? `<ul class="list">${out.map(([i, h]) => `<li style="justify-content:flex-start"><span aria-hidden="true">${i}</span><span class="name">${h}</span></li>`).join('')}</ul>` : '<p class="muted">לא נמצא משהו חריג בתקופה הזו.</p>'}</section>`;
  }

  const listCard = (title, side, rows, empty) => `<section class="card"><header><h2>${title}</h2>${rows.length ? `<span class="small muted">${side}</span>` : ''}</header>${rows.length ? `<ul class="list">${rows.join('')}</ul>` : `<p class="muted">${empty}</p>`}</section>`;
  const li = (name, sub, amt, sub2) => `<li><span class="name"><bdi>${esc(name)}</bdi><br><span class="small muted">${sub}</span></span><span class="n num"><b>${amt}</b>${sub2 ? `<br><span class="small muted">${sub2}</span>` : ''}</span></li>`;

  function merchantsCard(scope) {
    return listCard('בתי העסק המובילים', '', A.byMerchant(scope).filter(m => m.total > 0).slice(0, 8).map(m => li(m.name, catLabel(m.cat), money(m.total), m.count > 1 ? `${m.count} עסקאות` : '')), 'אין עסקאות בתקופה.');
  }
  function recurringCard(list) {
    const r = A.recurring(list);
    return listCard('מנויים וחיובים קבועים', `${money(r.reduce((s, x) => s + x.amount, 0))} לחודש`, r.slice(0, 10).map(x => li(x.name, `${x.months} חודשים`, exact(x.amount), `${money(x.amount * 12)} בשנה`)), 'יופיעו אחרי שיועלו לפחות שלושה חודשים.');
  }
  function installmentsCard(list) {
    const r = A.installments(list);
    return listCard('תשלומים שעוד נשארו', `${money(r.reduce((s, x) => s + x.remaining, 0))} בסך הכל`, r.slice(0, 10).map(x => li(x.name, `שולמו ${x.paid} מתוך ${x.n}, עד ${monthName(x.ends)}`, money(x.remaining), `${money(x.monthly)} לחודש`)), 'אין תשלומים פתוחים.');
  }
  function weekdayCard(scope) {
    const d = A.byWeekday(scope), max = Math.max(1, ...d), names = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
    return `<section class="card"><header><h2>לפי יום בשבוע</h2><span class="small muted">ללא תשלומים</span></header>${d.map((v, i) => `<div style="display:grid;grid-template-columns:56px 1fr 80px;gap:10px;align-items:center;padding:4px 0" data-tip="${names[i]}: ${plain(v)}"><span>${names[i]}</span><span class="track"><span class="bar" style="display:block;width:${Math.max(0, v) / max * 100}%"></span></span><span class="num" style="text-align:end">${money(v)}</span></div>`).join('')}</section>`;
  }

  function drawTx(scope) {
    const q = ui.q.trim().toLowerCase();
    const rows = scope.filter(t => (!ui.cat || t.cat === ui.cat) && (!q || `${t.merchant} ${t.notes || ''} ${t.amount}`.toLowerCase().includes(q)));
    const get = { date: t => t.date, merchant: t => t.merchant, amount: t => (t.ils === null ? t.amount : t.ils) }[ui.sort];
    rows.sort((a, b) => { const x = get(a), y = get(b); return (typeof x === 'string' ? x.localeCompare(y, 'he') : x - y) * ui.dir; });
    const th = (k, label, cls = '') => `<th class="${cls}" aria-sort="${ui.sort === k ? (ui.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button class="link" data-sort="${k}">${label}${ui.sort === k ? (ui.dir > 0 ? ' ↑' : ' ↓') : ''}</button></th>`;
    const box = $('#txCard'), hadFocus = document.activeElement && document.activeElement.id === 'q';
    box.innerHTML = `<header><h2>עסקאות${ui.cat ? `: ${esc(catOf(ui.cat).name)}` : ''}</h2><span class="small muted">${rows.length} עסקאות, ${money(A.total(rows))}</span></header>
      <div class="row tx-tools" style="margin-bottom:8px"><input type="search" id="q" placeholder="חיפוש בית עסק, הערה או סכום" aria-label="חיפוש" value="${esc(ui.q)}" style="flex:1;min-width:200px">
      <select id="fCat" aria-label="קטגוריה"><option value="">כל הקטגוריות</option>${cats().map(c => `<option value="${esc(c.id)}" ${c.id === ui.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
      <p class="small muted">שינוי קטגוריה חל על כל העסקאות של אותו בית עסק, גם בקבצים הבאים.</p>
      <div class="tbl"><table><thead><tr>${th('date', 'תאריך')}${th('merchant', 'בית עסק')}<th>קטגוריה</th>${th('amount', 'סכום', 'n')}</tr></thead><tbody>
      ${rows.slice(0, ui.limit).map(t => `<tr><td class="num">${dateHe(t.date)}</td><td><bdi>${esc(t.merchant)}</bdi>${t.inst ? ` <span class="tag">תשלום ${t.inst.k} מתוך ${t.inst.n}</span>` : ''}${t.origCur && t.origCur !== t.cur && t.origAmount ? ` <span class="tag">${exact(t.origAmount, t.origCur)}</span>` : ''}</td>
        <td><select data-tx="${esc(t.id)}" aria-label="קטגוריה עבור ${esc(t.merchant)}">${cats().map(c => `<option value="${esc(c.id)}" ${c.id === t.cat ? 'selected' : ''}>${esc(c.icon || '🏷️')} ${esc(c.name)}</option>`).join('')}</select></td><td class="n num">${exact(t.amount, t.cur)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">אין עסקאות שמתאימות לסינון.</td></tr>'}
      </tbody></table></div>${rows.length > ui.limit ? `<p style="margin-top:12px"><button class="btn" id="more">הצגת עוד ${Math.min(100, rows.length - ui.limit)}</button></p>` : ''}`;
    const inp = $('#q');
    inp.oninput = () => { ui.q = inp.value; ui.limit = 50; drawTx(scope); };
    if (hadFocus) { inp.focus(); inp.setSelectionRange(ui.q.length, ui.q.length); }
    $('#fCat').onchange = e => { ui.cat = e.target.value; ui.limit = 50; render(); };
    if ($('#more')) $('#more').onclick = () => { ui.limit += 100; drawTx(scope); };
    box.querySelectorAll('[data-sort]').forEach(b => { b.onclick = () => { const k = b.dataset.sort; ui.dir = ui.sort === k ? -ui.dir : k === 'merchant' ? 1 : -1; ui.sort = k; drawTx(scope); }; });
    box.querySelectorAll('[data-tx]').forEach(s => { s.onchange = () => {
      const t = S.tx.find(x => x.id === s.dataset.tx), key = normalizeMerchant(t.merchant);
      S.merchantRules[key] = s.value; save(); keepScroll(render);
      toast(`${t.merchant} שויך ל${catOf(s.value).name}`);
    }; });
  }
  function keepScroll(fn) { const y = scrollY; fn(); scrollTo(0, y); }

  /* ---------- הגדרות, ייצוא וגיבוי ---------- */
  function settings() {
    const dlg = $('#dlg'), curs = [...new Set(['USD', 'EUR'].concat(S.tx.map(t => t.cur)))].filter(c => c !== 'ILS');
    dlg.innerHTML = `<h2>הגדרות</h2>
      <h3>תקציב חודשי לקטגוריה (₪)</h3><div class="fields">${cats().map(c => `<label><span>${catLabel(c.id)}</span><input type="number" min="0" step="50" data-budget="${esc(c.id)}" value="${esc(S.budgets[c.id] || '')}" placeholder="ללא"></label>`).join('')}</div>
      <h3>קטגוריה חדשה</h3><div class="row"><input type="text" id="newCat" maxlength="40" placeholder="למשל: חתונה" aria-label="שם הקטגוריה"><button class="btn" id="addCat">הוספה</button></div>
      <h3>שער המרה לחיובים במטבע זר</h3><p class="small muted">נדרש רק אם חברת האשראי חייבה אתכם במטבע זר ולא בשקלים.</p><div class="fields">${curs.map(c => `<label>₪ ל־1 ${esc(c)}<input type="number" min="0" step="0.01" data-rate="${esc(c)}" value="${esc(S.rates[c] || '')}"></label>`).join('')}</div>
      <h3>קבצים שהועלו</h3><ul class="list">${S.files.map(f => `<li><span class="name">${esc(f.name)}<br><span class="small muted">${esc(f.count)} עסקאות</span></span><button class="btn danger" data-del="${esc(f.id)}">הסרה</button></li>`).join('')}</ul>
      ${syncSection()}
      <h3>גיבוי</h3><p class="small muted">בלי סנכרון, הנתונים שמורים רק בדפדפן הזה וניקוי נתוני גלישה מוחק אותם. קובץ הגיבוי לא מוצפן ומכיל את כל העסקאות, אז שמרו אותו במקום פרטי.</p>
      <div class="row"><button class="btn" data-act="backup">הורדת גיבוי</button><button class="btn" data-act="restore">שחזור מגיבוי</button><button class="btn danger" data-act="wipe">מחיקת כל הנתונים</button></div>
      <div class="dlg-foot"><button class="btn primary" id="sClose">סגירה</button></div>`;
    dlg.querySelectorAll('[data-budget],[data-rate]').forEach(i => { i.onchange = () => {
      const [o, k] = i.dataset.budget ? [S.budgets, i.dataset.budget] : [S.rates, i.dataset.rate];
      if (Number(i.value) > 0) o[k] = Number(i.value); else delete o[k];
      save(); keepScroll(render);
    }; });
    $('#addCat').onclick = () => {
      const name = $('#newCat').value.trim();
      if (!name) return;
      if (cats().some(c => c.name === name)) return toast('כבר יש קטגוריה בשם הזה.');
      S.customCats.push({ id: `c${Date.now()}`, name, icon: '🏷️' }); save(); render(); settings();
    };
    dlg.querySelectorAll('[data-del]').forEach(b => { b.onclick = () => {
      const f = S.files.find(x => x.id === b.dataset.del);
      if (!confirm(`להסיר את ${f.name} ואת ${f.count} העסקאות שלו?`)) return;
      S.tx = S.tx.filter(t => t.file !== f.id); S.files = S.files.filter(x => x !== f); S.deleted[f.id] = 1;
      ui.month = null; save(); render(); if (S.tx.length) settings(); else dlg.close();
    }; });
    bindSync();
    $('#sClose').onclick = () => dlg.close();
    if (!dlg.open) dlg.showModal();
  }

  function exportXlsx() {
    const list = A.enrich(S.tx, S), months = A.monthsOf(list), wb = XLSX.utils.book_new(), r2 = n => Math.round(n * 100) / 100;
    const rows = A.byCategory(list, list, months).map(c => [catOf(c.cat).name, ...months.map(m => r2(A.total(list.filter(t => t.cat === c.cat && t.month === m)))), r2(c.total), r2(c.average)]);
    rows.push(['סה"כ', ...months.map(m => r2(A.total(list.filter(t => t.month === m)))), r2(A.total(list)), r2(A.total(list) / months.length)]);
    const s1 = XLSX.utils.aoa_to_sheet([['קטגוריה', ...months.map(monthName), 'סה"כ', 'ממוצע לחודש'], ...rows]);
    s1['!cols'] = [{ wch: 26 }, ...months.map(() => ({ wch: 14 })), { wch: 14 }, { wch: 14 }];
    const s2 = XLSX.utils.aoa_to_sheet([['תאריך', 'חודש', 'בית עסק', 'קטגוריה', 'סכום', 'מטבע', 'סכום בש"ח', 'כרטיס', 'תשלום', 'הערות'],
      ...list.sort((a, b) => b.date.localeCompare(a.date)).map(t => [t.date.split('-').reverse().join('/'), monthName(t.month), t.merchant, catOf(t.cat).name, t.amount, t.cur, t.ils === null ? '' : r2(t.ils), t.card, t.inst ? `${t.inst.k} מתוך ${t.inst.n}` : '', t.notes])]);
    s2['!cols'] = [12, 14, 32, 22, 11, 8, 11, 8, 12, 30].map(wch => ({ wch }));
    wb.Workbook = { Views: [{ RTL: true }] };
    XLSX.utils.book_append_sheet(wb, s1, 'סיכום'); XLSX.utils.book_append_sheet(wb, s2, 'עסקאות');
    download('סיכום הוצאות.xlsx', XLSX.write(wb, { type: 'array', bookType: 'xlsx' }), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }

  const ACTS = {
    pick: () => $('#file').click(),
    restore: () => $('#restore').click(),
    export: exportXlsx,
    settings,
    backup: () => download(`גיבוי הוצאות ${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(S), 'application/json'),
    demo: () => {
      S = fresh(); S.demo = true;
      for (const f of Demo.files()) addParsed(f.name, Parser.parseWorkbook(Parser.readWorkbook(f.bytes), f.name));
      ui.month = null; save(); render();
    },
    'reset-demo': () => { startOver(); persist(); render(); runSync(); },
    'sync-status': () => (status.bad ? settings() : runSync()),
    wipe: () => {
      if (!confirm('למחוק את כל העסקאות, הקטגוריות והתקציבים מהדפדפן הזה? אי אפשר לבטל את הפעולה.' + (sync ? ' הסנכרון ינותק, והעותק שבמאגר ב-GitHub לא יימחק.' : ''))) return;
      disconnectSync(); S = fresh(); localStorage.removeItem(KEY); $('#dlg').close(); render();
    }
  };

  $('#file').onchange = async e => { const f = [...e.target.files]; e.target.value = ''; await handleFiles(f); };
  $('#restore').onchange = async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    let o = null;
    try { o = JSON.parse(await f.text()); } catch (err) { /* מטופל למטה */ }
    if (!valid(o)) return toast('זה לא קובץ גיבוי תקין של האתר.');
    if (S.tx.length && !S.demo && !confirm('השחזור יחליף את כל הנתונים הקיימים. להמשיך?')) return;
    S = upgrade({ ...fresh(), ...o, parser: o.parser }); ui.month = null; if ($('#dlg').open) $('#dlg').close(); save(); render(); toast('הגיבוי שוחזר.');
  };

  document.addEventListener('click', e => {
    const act = e.target.closest('[data-act]'), cat = e.target.closest('[data-cat]'), mon = e.target.closest('[data-month]');
    hideTip();
    if (act) ACTS[act.dataset.act]();
    else if (cat) {
      const jump = !cat.classList.contains('cat');
      ui.cat = !jump && ui.cat === cat.dataset.cat ? '' : cat.dataset.cat; ui.limit = 50; keepScroll(render);
      if (jump) $('#txCard').scrollIntoView({ behavior: 'smooth' });
    } else if (mon) { ui.month = mon.dataset.month; ui.limit = 50; keepScroll(render); }
  });
  document.addEventListener('keydown', e => {
    const m = (e.key === 'Enter' || e.key === ' ') && e.target.closest('[data-month]');
    if (m) { e.preventDefault(); ui.month = m.dataset.month; keepScroll(render); }
  });

  const tip = $('#tip'), hideTip = () => { tip.hidden = true; };
  function showTip(el, x, y) {
    tip.textContent = el.dataset.tip; tip.hidden = false;
    const r = tip.getBoundingClientRect();
    tip.style.left = `${Math.max(6, Math.min(innerWidth - r.width - 6, x - r.width / 2))}px`;
    tip.style.top = `${y - r.height - 12 < 6 ? y + 18 : y - r.height - 12}px`;
  }
  document.addEventListener('pointermove', e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) showTip(el, e.clientX, e.clientY); else hideTip(); });
  document.addEventListener('focusin', e => { const el = e.target.closest('[data-tip]'); if (el && el.matches(':focus-visible')) { const r = el.getBoundingClientRect(); showTip(el, r.left + r.width / 2, r.top); } else hideTip(); });

  let depth = 0;
  const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  addEventListener('dragenter', e => { if (hasFiles(e)) { depth++; document.body.classList.add('dragging'); } });
  addEventListener('dragleave', e => { if (hasFiles(e) && --depth <= 0) { depth = 0; document.body.classList.remove('dragging'); } });
  addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
  addEventListener('drop', e => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; document.body.classList.remove('dragging'); if (!$('#dlg').open) handleFiles(e.dataTransfer.files); });

  addEventListener('online', runSync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) runSync(); });
  // לשונית אחרת של האתר שינתה משהו: טוענים מחדש כדי לא לדרוס אותה
  addEventListener('storage', e => {
    if (e.key === KEY) { S = load(); rev++; keepScroll(render); }
    if (e.key === SKEY) { const o = loadSync(); if (sync && o && o.repo === sync.repo && o.token === sync.token) Object.assign(sync, o); else { sync = o; setStatus(''); } }
  });

  addEventListener('hashchange', unlockDialog);

  render(); runSync(); unlockDialog();
})();
