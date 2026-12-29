/* קריאת קובצי פירוט של חברות אשראי (Max, Cal, ישראכרט, אמקס ודומיהם). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../vendor/xlsx.full.min.js'), require('./categories.js'));
  else root.Parser = factory(root.XLSX, root.Categories);
})(typeof self !== 'undefined' ? self : this, function (XLSX, Categories) {
  'use strict';

  const clean = s => String(s == null ? '' : s)
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[\s\u00a0]+/g, ' ').trim();
  const headerText = s => clean(s).replace(/["'״׳”“’‘:*]/g, '').toLowerCase();
  const pad = n => String(n).padStart(2, '0');

  const FIELDS = [
    ['bill', [/^(תאריך|מועד) ה?חיוב/, /^(billing|charge) date/]],
    ['date', [/^תאריך( ה?(עסקה|עיסקה|רכישה|קניה|קנייה|פעולה))?$/, /^(transaction |purchase )?date$/]],
    ['merchant', [/^(שם )?ה?(בית )?ה?עסק$/, /^(תיאור|תאור|פרטים)( .*)?$/, /^(merchant|description|business)( name)?$/]],
    ['chargeCur', [/^מטבע ה?חיוב/]],
    ['origCur', [/^מטבע( ה?(עסקה|מקור|מקורי)( מקורי)?)?$/, /^currency$/]],
    ['charge', [/^סכום ה?ל?חיוב/, /^חיוב (בשח|בש ח)/, /^סכום בשח/, /^charge amount/]],
    ['orig', [/^סכום (ה?עסקה|ה?עיסקה|ה?קניה|מקורי|ה?רכישה)/, /^original amount/]],
    ['amount', [/^(סכום|חובה|amount)( .*)?$/]],
    ['category', [/^(קטגוריה|ענף)/, /^category/]],
    ['card', [/4 ספרות/, /^(מספר |מס )?כרטיס/, /^card/]],
    ['type', [/^סוג ה?עסקה/, /^type$/]],
    ['notes', [/^(הערות|פירוט נוסף)/, /^notes?$/]]
  ];
  const HEB_MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
  const PENDING = /טרם נקלט|טרם אושר|בתהליך קליטה|ממתינות לקליטה|עסקאות בקליטה/;
  const TOTAL = /^(סה"?כ|סך הכל|סך|total)/i;

  function iso(y, m, d) {
    y = +y; m = +m; d = +d;
    if (y < 100) y += 2000;
    if (y < 1990 || y > 2100) return null;
    const t = new Date(Date.UTC(y, m - 1, d));
    if (t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
    return `${y}-${pad(m)}-${pad(d)}`;
  }

  function parseDate(v) {
    if (typeof v === 'number') {
      if (v < 32874 || v > 73050) return null; // 1990-2099 כמספר סידורי של אקסל
      const p = XLSX.SSF.parse_date_code(v);
      return p ? iso(p.y, p.m, p.d) : null;
    }
    const s = clean(v);
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/);
    if (m) return iso(m[1], m[2], m[3]);
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/);
    return m ? iso(m[3], m[2], m[1]) : null;
  }

  function parseAmount(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    let s = clean(v).replace(/[−–]/g, '-');
    if (!/\d/.test(s)) return null;
    const neg = /^\(.*\)$/.test(s) || /-/.test(s);
    s = s.replace(/[^\d.,]/g, '');
    if (/,\d{1,2}$/.test(s) && !s.includes('.')) s = s.replace(/,(\d{1,2})$/, '.$1');
    s = s.replace(/,/g, '').replace(/^\.+(?=\d+\.)|\.$/g, '');
    if (!/^\d*\.?\d+$/.test(s)) return null;
    return neg ? -Number(s) : Number(s);
  }

  function parseCurrency(v) {
    const s = clean(v);
    if (!s) return null;
    if (/₪|ש"?ח|שקל|\bILS\b|\bNIS\b/i.test(s)) return 'ILS';
    if (/€|\bEUR\b|אירו|יורו/i.test(s)) return 'EUR';
    if (/£|\bGBP\b|ליש"?ט/i.test(s)) return 'GBP';
    if (/\$|\bUSD\b|דולר/i.test(s)) return 'USD';
    const m = s.match(/^[A-Z]{3}$/);
    return m ? m[0] : null;
  }

  /* מטבע מתוך תבנית התא באקסל. בתוך [$...] סימן הדולר הוא תחביר ולא מטבע: [$₪], [$THB], [$$-409] */
  function formatCurrency(z) {
    const m = z.match(/\[\$([^\]-]+)(?:-[^\]]*)?\]/);
    if (m) return parseCurrency(m[1]);
    const rest = z.replace(/\[[^\]]*\]/g, '').match(/₪|\$|€|£/);
    return rest ? parseCurrency(rest[0]) : null;
  }

  function parseInstallment(text) {
    const m = text.match(/תשלום\s*(\d{1,3})\s*(?:מתוך|מ-?|\/)\s*(\d{1,3})/) || text.match(/(\d{1,3})\s*מתוך\s*(\d{1,3})\s*תשלומים/);
    if (!m) return null;
    const k = +m[1], n = +m[2];
    return k >= 1 && n >= 2 && k <= n ? { k, n } : null;
  }

  function mapHeader(row) {
    const map = {};
    row.forEach((cell, c) => {
      const h = headerText(cell.v);
      if (!h || h.length > 60) return;
      for (const [field, res] of FIELDS) {
        if (map[field] === undefined && res.some(re => re.test(h))) { map[field] = c; break; }
      }
    });
    if (map.date === undefined && map.bill !== undefined) map.date = map.bill;
    const ok = map.date !== undefined && map.merchant !== undefined &&
      (map.charge !== undefined || map.orig !== undefined || map.amount !== undefined);
    return ok ? map : null;
  }

  /* קובץ בינארי נקרא כמו שהוא; CSV ו-HTML שמתחזה ל-xls מפוענחים ידנית
     כדי לתמוך בקידוד עברי ישן וכדי שתאריכים לא יתפרשו בסדר אמריקאי. */
  function readWorkbook(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const zip = b[0] === 0x50 && b[1] === 0x4b, ole = b[0] === 0xd0 && b[1] === 0xcf;
    if (zip || ole) return XLSX.read(b, { type: 'array', cellNF: true });
    let text;
    if (b[0] === 0xff && b[1] === 0xfe) text = new TextDecoder('utf-16le').decode(b);
    else {
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(b); }
      catch (e) { text = new TextDecoder('windows-1255').decode(b); }
    }
    return XLSX.read(text.replace(/^\ufeff/, ''), { type: 'string', raw: true, cellNF: true });
  }

  function sheetRows(ws) {
    if (!ws || !ws['!ref']) return [];
    const range = XLSX.utils.decode_range(ws['!ref']);
    const rows = [], EMPTY = { v: '', text: '', z: '' };
    const lastCol = Math.min(range.e.c, 60);
    for (let r = range.s.r; r <= range.e.r; r++) {
      const row = [];
      for (let c = 0; c <= lastCol; c++) {
        const cell = ws[XLSX.utils.encode_cell({ r, c })];
        if (!cell || cell.v === undefined || cell.t === 'e') { row.push(EMPTY); continue; }
        const z = typeof cell.z === 'string' ? cell.z : '';
        let text = clean(cell.v);
        if (cell.t === 'n' && XLSX.SSF.is_date(z)) {
          const d = parseDate(cell.v);
          if (d) text = d.split('-').reverse().join('/');
        }
        row.push({ v: cell.v, text, z });
      }
      rows.push(row);
    }
    return rows;
  }

  function contextFromName(name) {
    const ctx = { bill: null, card: '' };
    let m = name.match(/^(\d{4})[_-](\d{1,2})[_-](20\d{2})/);
    if (m) { ctx.card = m[1]; ctx.bill = iso(m[3], m[2], 1); return ctx; }
    m = name.match(/(?:^|[^\d])(\d{1,2})[_-](20\d{2})(?!\d)/);
    if (m) ctx.bill = iso(m[2], m[1], 1);
    return ctx;
  }

  function readContext(cells, ctx) {
    const line = cells.map(c => c.text).filter(Boolean).join(' ');
    if (!line) return;
    if (PENDING.test(line)) ctx.pending = true;
    else if (/^עסקאות/.test(line)) ctx.pending = false;
    let m = line.match(/מסתיים ב[-\s]*(\d{4})(?!\d)/);
    if (m) ctx.card = m[1];
    else for (const c of cells) {
      m = c.text.match(/[א-תa-z].*[-–]\s*(\d{4})$/i);
      if (m && !/חיוב|תאריך/.test(c.text)) { ctx.card = m[1]; break; }
    }
    if (/חיוב/.test(line)) {
      m = line.match(/(?:^|[^\d])(\d{1,2}[/.-]\d{1,2}[/.-](?:\d{4}|\d{2}))(?!\d)/);
      const d = m && parseDate(m[1]);
      if (d) {
        ctx.bill = d; ctx.billFromName = false;
        const tot = line.match(/לחיוב ב.*?:\s*(-?[\d,]+(?:\.\d+)?)\s*₪/);
        ctx.check = tot ? { expected: parseAmount(tot[1]), sum: 0 } : null;
        if (ctx.check) ctx.checks.push(ctx.check);
        return;
      }
    }
    if (ctx.bill && !ctx.billFromName) return;
    for (const c of cells) {
      m = c.text.match(/^(\d{1,2})[/.](20\d{2})$/);
      if (m) { const d = iso(m[2], m[1], 1); if (d) { ctx.bill = d; ctx.billFromName = false; return; } }
    }
    m = line.match(new RegExp(`(${HEB_MONTHS.join('|')})\\s*(20\\d{2})`));
    if (m) { ctx.bill = iso(m[2], HEB_MONTHS.indexOf(m[1]) + 1, 1); ctx.billFromName = false; }
  }

  /* override: { sheet, headerRow, map } - מיפוי ידני כשהכותרות לא זוהו */
  function parseWorkbook(wb, fileName, override) {
    const named = contextFromName(fileName || '');
    const out = [], stats = { pending: 0, noDate: 0, internal: 0, headerFound: false, checks: [] };

    wb.SheetNames.forEach(sheetName => {
      if (override && override.sheet !== sheetName) return;
      const rows = sheetRows(wb.Sheets[sheetName]);
      const ctx = { bill: named.bill, billFromName: true, card: named.card, pending: PENDING.test(sheetName), checks: stats.checks, check: null };
      const sheetPending = ctx.pending;
      let map = null;
      rows.forEach((cells, r) => {
        if (override) {
          if (r <= override.headerRow) { if (r < override.headerRow) readContext(cells, ctx); return; }
          map = override.map;
        } else {
          const h = mapHeader(cells);
          if (h) { map = h; stats.headerFound = true; return; }
        }
        if (!map) { readContext(cells, ctx); return; }

        const at = f => (map[f] === undefined ? null : cells[map[f]] || null);
        const val = f => (at(f) ? at(f).v : '');
        const txt = f => (at(f) ? at(f).text : '');
        const date = parseDate(val('date'));
        const merchant = txt('merchant');
        const chargeField = map.charge !== undefined ? 'charge' : map.amount !== undefined ? 'amount' : 'orig';
        const amount = parseAmount(val(chargeField));

        if (!date) {
          if (merchant && amount && !TOTAL.test(merchant) && !cells.some(c => TOTAL.test(c.text))) stats.noDate++;
          readContext(cells, ctx);
          if (sheetPending) ctx.pending = true;
          return;
        }
        if (!merchant || TOTAL.test(merchant)) return;
        if (ctx.pending || amount === null) { stats.pending++; return; }
        if (amount === 0) return;

        const amtCell = at(chargeField);
        const curCell = chargeField === 'charge' ? txt('chargeCur') : txt('origCur') || txt('chargeCur');
        const cur = parseCurrency(curCell) || parseCurrency(amtCell.text.replace(/[\d.,\s-]/g, '')) ||
          formatCurrency(amtCell.z) || 'ILS';

        const origAmount = map.orig !== undefined ? parseAmount(val('orig')) : null;
        const origCur = parseCurrency(txt('origCur')) || (map.orig !== undefined ? parseCurrency(txt('orig').replace(/[\d.,\s-]/g, '')) || formatCurrency(at('orig') ? at('orig').z : '') : null);
        const rowText = cells.map(c => c.text).join(' | ');
        const inst = parseInstallment(rowText);
        const isInst = !!inst || /תשלומים/.test(txt('type'));
        const cardRaw = txt('card').match(/(\d{1,4})$/);

        if (ctx.check && cur === 'ILS') ctx.check.sum += amount;
        out.push({
          date, merchant: merchant.slice(0, 200),
          amount: Math.round(amount * 100) / 100, cur,
          origAmount, origCur,
          bill: (map.bill !== undefined && parseDate(val('bill'))) || ctx.bill || null,
          card: cardRaw ? cardRaw[1].padStart(4, '0') : ctx.card || '',
          issuerCat: txt('category'), inst, isInst,
          notes: txt('notes').slice(0, 200)
        });
      });
    });
    const tx = dropInternal(out, stats);
    finalize(tx);
    stats.checks.forEach(c => { c.sum = Math.round(c.sum * 100) / 100; c.ok = Math.abs(c.sum - c.expected) < 0.05; });
    return { tx, stats };
  }

  /* "העברת חיובים" בין חשבונות או מועדים: זוגות של פלוס ומינוס שמתקזזים ואינם הוצאה */
  function dropInternal(list, stats) {
    const drop = new Set(), isMove = t => /^העברת חיובים/.test(t.merchant);
    for (const neg of list.filter(t => isMove(t) && t.amount < 0)) {
      const pos = list.find(t => isMove(t) && !drop.has(t) && t.cur === neg.cur && t.amount === -neg.amount);
      if (pos) { drop.add(pos); drop.add(neg); }
    }
    stats.internal = drop.size;
    return list.filter(t => !drop.has(t));
  }

  function finalize(list) {
    // גיליון בלי מועד חיוב באותו קובץ שייך לאותו דף פירוט, אם יש בקובץ מועד אחד בלבד
    const bills = [...new Set(list.map(t => t.bill).filter(Boolean))];
    if (bills.length === 1) list.forEach(t => { t.bill = t.bill || bills[0]; });
    const lastMonth = list.reduce((a, t) => (t.date > a ? t.date : a), '').slice(0, 7);
    const seen = new Map();
    for (const t of list) {
      // בלי מועד חיוב: עסקה רגילה לפי תאריכה, ותשלומים לפי החודש האחרון בקובץ
      t.billMonth = t.bill ? t.bill.slice(0, 7) : t.isInst ? lastMonth : t.date.slice(0, 7);
      const part = t.inst ? `${t.inst.k}/${t.inst.n}` : t.isInst ? t.billMonth : '';
      const key = [t.date, Categories.normalizeMerchant(t.merchant), t.amount, t.cur, t.card, part].join('|');
      const n = (seen.get(key) || 0) + 1;
      seen.set(key, n);
      t.id = `${key}|${n}`; // המספור שומר על שתי קניות זהות אמיתיות באותו יום
    }
  }

  function preview(wb) {
    return wb.SheetNames.map(name => ({ name, rows: sheetRows(wb.Sheets[name]).slice(0, 30).map(r => r.map(c => c.text)) }))
      .filter(s => s.rows.some(r => r.some(Boolean)));
  }

  return { readWorkbook, parseWorkbook, preview, parseDate, parseAmount, parseCurrency, parseInstallment };
});
