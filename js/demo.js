/* נתונים בדויים להדגמה בלבד. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../vendor/xlsx.full.min.js'));
  else root.Demo = factory(root.XLSX);
})(typeof self !== 'undefined' ? self : this, function (XLSX) {
  'use strict';
  const MERCHANTS = [
    ['שופרסל דיל', 180, 420, 5], ['רמי לוי שיווק השקמה', 220, 510, 2], ['וולט', 55, 160, 4], ['ארומה', 22, 68, 5],
    ['פז אפליקציית יילו', 160, 310, 3], ['פנגו', 12, 45, 3], ['סופר פארם', 40, 190, 2], ['זארה', 120, 380, 1],
    ['KSP', 90, 600, 1], ['יס פלאנט', 45, 110, 1], ['חנות השכונה', 30, 90, 2]
  ];
  const FIXED = [['נטפליקס', 54.9], ['סלקום', 89.9], ['הראל ביטוח', 212], ['הולמס פלייס', 279], ['חברת החשמל', 340]];

  function files() {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const now = new Date(), out = [];
    for (let i = 5; i >= 0; i--) {
      const bill = new Date(Date.UTC(now.getFullYear(), now.getMonth() - i, 10));
      const purchase = new Date(Date.UTC(bill.getUTCFullYear(), bill.getUTCMonth() - 1, 1));
      const y = purchase.getUTCFullYear(), m = purchase.getUTCMonth() + 1, p = n => String(n).padStart(2, '0');
      const billText = `10-${p(bill.getUTCMonth() + 1)}-${bill.getUTCFullYear()}`;
      const rows = [['נתוני הדגמה'], [], [], ['תאריך עסקה', 'שם בית העסק', 'קטגוריה', '4 ספרות אחרונות של כרטיס האשראי', 'סוג עסקה', 'סכום חיוב', 'מטבע חיוב', 'סכום עסקה מקורי', 'מטבע עסקה מקורי', 'תאריך חיוב', 'הערות']];
      const add = (day, name, amt, type = 'רגילה', note = '', orig = amt, date) =>
        rows.push([date || `${p(day)}-${p(m)}-${y}`, name, '', '1234', type, amt, '₪', orig, '₪', billText, note]);
      for (const [name, lo, hi, times] of MERCHANTS) for (let k = 0; k < times; k++)
        add(1 + Math.floor(rnd() * 28), name, Math.round((lo + rnd() * (hi - lo)) * 10) / 10);
      FIXED.forEach(([name, amt], j) => add(3 + j, name, name === 'נטפליקס' && i === 0 ? 69.9 : amt));
      if (i === 1) { add(14, 'ישראייר', 1890); add(16, 'Booking.com', 1240); }
      if (i === 0) { add(12, 'מסעדת הדגמה', 184); add(12, 'מסעדת הדגמה', 184); add(20, 'זארה', -120, 'זיכוי'); }
      const start = new Date(Date.UTC(now.getFullYear(), now.getMonth() - 6, 9));
      add(9, 'איקאה', 350, 'תשלומים', `תשלום ${6 - i} מתוך 12`, 4200, `09-${p(start.getUTCMonth() + 1)}-${start.getUTCFullYear()}`);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'עסקאות במועד החיוב');
      out.push({ name: `הדגמה ${p(bill.getUTCMonth() + 1)}-${bill.getUTCFullYear()}.xlsx`, bytes: new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' })) });
    }
    return out;
  }
  return { files };
});
