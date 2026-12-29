const test = require('node:test');
const assert = require('node:assert');
const XLSX = require('../vendor/xlsx.full.min.js');
const P = require('../js/parser.js');
const C = require('../js/categories.js');
const A = require('../js/analytics.js');
const Demo = require('../js/demo.js');

const book = (rows, name = 'גיליון1', type = 'xlsx') => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: type }));
};
const parse = (bytes, name = 'x.xlsx') => P.parseWorkbook(P.readWorkbook(bytes), name);
const enrich = (tx, o = {}) => A.enrich(tx, { basis: 'bill', merchantRules: {}, rates: {}, ...o });

test('פורמט Max: סכום חיוב, קטגוריה, כרטיס, מטבע', () => {
  const { tx } = parse(book([['לקוח'], ['כל הכרטיסים'], ['05/2025'],
    ['תאריך עסקה', 'שם בית העסק', 'קטגוריה', '4 ספרות אחרונות של כרטיס האשראי', 'סוג עסקה', 'סכום חיוב', 'מטבע חיוב', 'סכום עסקה מקורי', 'מטבע עסקה מקורי', 'תאריך חיוב', 'הערות'],
    ['03-04-2025', 'מאפה טוב', 'מסעדות, קפה וברים', 42, 'תשלומים', 100, '₪', 1200, '₪', '10-05-2025', 'תשלום 2 מתוך 12'],
    ['05-04-2025', 'SHOP LLC', 'שונות', 42, 'רגילה', 20, '$', 20, '$', '10-05-2025', ''],
    ['סך הכל', '', '', '', '', 120]]));
  assert.equal(tx.length, 2);
  assert.deepEqual([tx[0].date, tx[0].amount, tx[0].card, tx[0].billMonth, tx[0].inst], ['2025-04-03', 100, '0042', '2025-05', { k: 2, n: 12 }]);
  assert.equal(tx[1].cur, 'USD');
  const e = enrich(tx);
  assert.equal(e[0].cat, 'dining');
  assert.equal(e[1].ils, null);
  assert.equal(enrich(tx, { rates: { USD: 3.5 } })[1].ils, 70);
  assert.equal(enrich(tx, { basis: 'date' })[0].month, '2025-05');
});

test('פורמט Cal: כותרות עם ירידת שורה, תאריך חיוב וכרטיס מהכותרת, תאריכי אקסל', () => {
  const { tx } = parse(book([['פירוט עסקאות לחשבון 1 לכרטיס ויזה המסתיים ב-9876'], ['עסקאות לחיוב ב-02/06/2025: 1,234.50 ₪'],
    ['תאריך\nעסקה', 'שם בית עסק', 'סכום\nעסקה', 'סכום\nחיוב', 'סוג\nעסקה', 'ענף', 'הערות'],
    [45778, 'חנות א', '₪ 1,234.50', '₪ 1,234.50', 'רגילה', 'מזון ומשקאות', '']]));
  assert.equal(tx.length, 1);
  assert.deepEqual([tx[0].date, tx[0].amount, tx[0].card, tx[0].bill], ['2025-05-01', 1234.5, '9876', '2025-06-02']);
  assert.equal(enrich(tx)[0].cat, 'groceries');
});

test('Cal: מטבע מתבנית התא, גיליון בלי מועד חיוב, העברות פנימיות ובדיקת סכום', () => {
  const H = ['תאריך\nעסקה', 'שם בית עסק', 'סכום\nעסקה', 'סכום\nחיוב', 'סוג\nעסקה', 'ענף', 'הערות'];
  const ILS = '[$₪] #,##0.00', wb = XLSX.utils.book_new();
  const s1 = XLSX.utils.aoa_to_sheet([['פירוט לכרטיס המסתיים ב-9876'], [], ['עסקאות לחיוב ב-10/06/2025: 160.00 ₪'], H,
    [45778, 'חנות א', 100, 100, 'רגילה', '', ''], [45779, 'BKK SHOP', 95, 10, 'רגילה', '', ''], [45779, 'העברת חיובים מחשבון לחשבון', 50, 50, 'חיוב/זיכוי', '', '']]);
  const s2 = XLSX.utils.aoa_to_sheet([['פירוט לכרטיס המסתיים ב-9876'], [], H,
    [45779, 'העברת חיובים מחשבון לחשבון', 50, -50, 'חיוב/זיכוי', '', ''], [45750, 'עירית הדגמה', 150, 50, 'רכישה בקרדיט', 'מוסדות', 'תשלום 1 מתוך 3']]);
  for (const s of [s1, s2]) for (const k of Object.keys(s)) if (/^[CD]\d/.test(k) && s[k].t === 'n') s[k].z = ILS;
  s1.C6.z = '[$THB] #,##0.00';
  XLSX.utils.book_append_sheet(wb, s1, 'א'); XLSX.utils.book_append_sheet(wb, s2, 'ב');
  const { tx, stats } = parse(new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' })));
  assert.deepEqual(tx.map(t => [t.merchant, t.amount, t.cur, t.billMonth]), [['חנות א', 100, 'ILS', '2025-06'], ['BKK SHOP', 10, 'ILS', '2025-06'], ['עירית הדגמה', 50, 'ILS', '2025-06']]);
  assert.equal(tx[1].origCur, 'THB');
  assert.deepEqual([stats.internal, stats.checks], [2, [{ expected: 160, sum: 160, ok: true }]]);
});

test('תבנית דולר אמיתית עדיין מזוהה', () => {
  for (const [z, cur] of [['[$$-409]#,##0.00', 'USD'], ['"$"#,##0.00', 'USD'], ['#,##0.00 [$₪-40D]', 'ILS'], ['[$-1010000]#,##0', 'ILS']]) {
    const wb = XLSX.utils.book_new(), s = XLSX.utils.aoa_to_sheet([['תאריך עסקה', 'שם בית עסק', 'סכום חיוב'], ['01/04/2025', 'א', 10]]);
    s.C2.z = z; XLSX.utils.book_append_sheet(wb, s, 'a');
    assert.equal(P.parseWorkbook(wb, 'x').tx[0].cur, cur, z);
  }
});

test('פורמט ישראכרט: שני מקטעים באותו גיליון עם כותרות שונות', () => {
  const { tx } = parse(book([['גולד - מסטרקארד - 5555', '', 'מועד חיוב 10/05/25'], ['עסקאות בארץ'],
    ['תאריך רכישה', 'שם בית עסק', 'סכום עסקה', 'מטבע עסקה', 'סכום חיוב', 'מטבע חיוב', "מס' שובר", 'פירוט נוסף'],
    ['01.04.25', 'פז תחנה', 200, '₪', 200, '₪', 1, ''],
    ['', 'סה"כ חיוב בש"ח', '', '', 200, '₪', '', ''],
    ['עסקאות בחו"ל'],
    ['תאריך רכישה', 'תאריך חיוב', 'שם בית עסק', 'סכום מקורי', 'מטבע מקור', 'סכום חיוב', 'מטבע חיוב'],
    ['07.04.25', '09.05.25', 'AMAZON', 10, '$', 37.2, '₪']], 'g', 'biff8'), 'x.xls');
  assert.deepEqual(tx.map(t => [t.date, t.merchant, t.amount, t.cur, t.card, t.billMonth]), [
    ['2025-04-01', 'פז תחנה', 200, 'ILS', '5555', '2025-05'],
    ['2025-04-07', 'AMAZON', 37.2, 'ILS', '5555', '2025-05']]);
});

test('CSV בקידוד עברי ישן: יום/חודש לא מתהפכים', () => {
  const s = 'תאריך,שם בית עסק,סכום\n03/04/2025,קפה,"1,020.50"\n';
  const bytes = Uint8Array.from([...s].map(ch => { const c = ch.charCodeAt(0); return c >= 0x5d0 ? c - 0x5d0 + 0xe0 : c; }));
  const { tx } = parse(bytes, 'a.csv');
  assert.deepEqual([tx[0].date, tx[0].merchant, tx[0].amount], ['2025-04-03', 'קפה', 1020.5]);
});

test('קובץ HTML עם סיומת xls', () => {
  const html = '<html><body><table><tr><td>תאריך עסקה</td><td>שם בית עסק</td><td>סכום חיוב</td></tr><tr><td>03/04/2025</td><td>קפה</td><td>12.00</td></tr></table></body></html>';
  const { tx } = parse(new TextEncoder().encode(html), 'a.xls');
  assert.deepEqual([tx[0].date, tx[0].amount], ['2025-04-03', 12]);
});

test('עסקאות שטרם נקלטו לא נספרות, ושורה בלי תאריך מדווחת', () => {
  const H = ['תאריך עסקה', 'שם בית עסק', 'סכום חיוב'];
  const { tx, stats } = parse(book([H, ['01/04/2025', 'א', 10], ['', 'ב', 30], ['עסקאות שטרם נקלטו'], H, ['02/04/2025', 'ג', 20]]));
  assert.equal(tx.length, 1);
  assert.deepEqual([stats.pending, stats.noDate], [1, 1]);
});

test('שתי קניות זהות נשמרות, והעלאה חוזרת נותנת אותם מזהים', () => {
  const b = book([['תאריך עסקה', 'שם בית עסק', 'סכום חיוב'], ['01/04/2025', 'א', 10], ['01/04/2025', 'א', 10]]);
  const a = parse(b).tx.map(t => t.id);
  assert.equal(new Set(a).size, 2);
  assert.deepEqual(a, parse(b).tx.map(t => t.id));
});

test('סכומים ותאריכים בקצוות', () => {
  assert.equal(P.parseAmount('-₪ 1,234.5'), -1234.5);
  assert.equal(P.parseAmount('₪ 50.00-'), -50);
  assert.equal(P.parseAmount(''), null);
  assert.equal(P.parseDate('31/02/2025'), null);
  assert.equal(P.parseDate('2025-04-03 10:00'), '2025-04-03');
});

test('סיווג לפי מילים', () => {
  const cat = m => C.categorize({ merchant: m });
  const expected = { 'סופר פארם דיזנגוף': 'health', 'שופרסל דיל': 'groceries', 'רמי לוי תקשורת': 'bills', 'מחסני חשמל': 'shopping', 'פזית עיצובים': 'other', 'פז': 'transport', 'ביטוח לאומי': 'government', 'NETFLIX.COM': 'digital', 'וולט': 'dining' };
  for (const [m, c] of Object.entries(expected)) assert.equal(cat(m), c, m);
  assert.equal(C.categorize({ merchant: ' פז ' }, { 'פז': 'home' }), 'home');
  assert.equal(cat('constructor'), 'other');
});

test('הדגמה: מנויים, התייקרות, תשלומים וכפילויות', () => {
  const tx = enrich(Demo.files().flatMap(f => parse(f.bytes, f.name).tx));
  assert.equal(A.monthsOf(tx).length, 6);
  const rec = A.recurring(tx);
  assert.ok(rec.find(r => r.name === 'נטפליקס').raised);
  const [plan] = A.installments(tx);
  assert.deepEqual([plan.left, plan.remaining, plan.paid], [6, 2100, 6]);
  assert.ok(A.duplicates(tx).some(d => d.name === 'מסעדת הדגמה'));
  const cats = A.byCategory(tx, tx, A.monthsOf(tx));
  assert.ok(Math.abs(cats.reduce((s, c) => s + c.total, 0) - A.total(tx)) < 0.01);
});
