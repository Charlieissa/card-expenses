/* חישובים בלבד, בלי גישה לדף. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./categories.js'));
  else root.Analytics = factory(root.Categories);
})(typeof self !== 'undefined' ? self : this, function (Categories) {
  'use strict';
  const norm = Categories.normalizeMerchant;
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
  const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  function addMonths(ym, n) {
    const [y, m] = ym.split('-').map(Number), t = y * 12 + m - 1 + n;
    return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`;
  }
  const monthDiff = (a, b) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + m2 - m1; };

  /* מוסיף לכל עסקה חודש, קטגוריה וסכום בשקלים (null אם אין שער המרה) */
  function enrich(tx, { basis, merchantRules, rates }) {
    return tx.map(t => {
      const rate = t.cur === 'ILS' ? 1 : Number(rates && rates[t.cur]) || null;
      const month = basis === 'date'
        ? (t.inst ? addMonths(t.date.slice(0, 7), t.inst.k - 1) : t.isInst ? t.billMonth : t.date.slice(0, 7))
        : t.billMonth;
      return { ...t, month, cat: Categories.categorize(t, merchantRules), ils: rate === null ? null : t.amount * rate };
    });
  }

  const groupBy = (list, f) => { const m = new Map(); for (const x of list) { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };
  const monthsOf = list => [...new Set(list.map(t => t.month))].sort();
  const total = list => sum(list, t => t.ils || 0);

  function byCategory(list, scope, months) {
    const all = groupBy(list, t => t.cat), now = groupBy(scope, t => t.cat);
    return [...now].map(([cat, items]) => ({
      cat, total: total(items), count: items.length,
      average: total(all.get(cat) || []) / Math.max(1, months.length)
    })).sort((a, b) => b.total - a.total);
  }

  function byMerchant(scope) {
    return [...groupBy(scope, t => norm(t.merchant))].map(([key, items]) => ({
      key, name: items[0].merchant, cat: items[0].cat, total: total(items), count: items.length
    })).sort((a, b) => b.total - a.total);
  }

  function recurring(list) {
    const months = monthsOf(list), last = months[months.length - 1], out = [];
    for (const [, items] of groupBy(list.filter(t => !t.isInst && t.ils > 0), t => norm(t.merchant))) {
      const ms = groupBy(items, t => t.month);
      if (ms.size < 3 || items.length > ms.size * 1.25) continue;
      const seq = [...ms.keys()].sort();
      if (monthDiff(seq[0], seq[seq.length - 1]) + 1 > ms.size + 1 || monthDiff(seq[seq.length - 1], last) > 1) continue;
      const amounts = seq.map(m => total(ms.get(m)));
      const mid = median(amounts);
      if (amounts.some(a => Math.abs(a - mid) > mid * 0.3)) continue;
      const cur = amounts[amounts.length - 1], prev = amounts[amounts.length - 2];
      out.push({ name: items[0].merchant, cat: items[0].cat, amount: cur, prev, months: ms.size, raised: cur > prev * 1.03 && cur - prev >= 1 });
    }
    return out.sort((a, b) => b.amount - a.amount);
  }

  function installments(list) {
    if (!list.length) return [];
    const last = list.reduce((a, t) => (t.billMonth > a ? t.billMonth : a), '');
    const plans = groupBy(list.filter(t => t.inst && t.ils > 0), t => [t.date, norm(t.merchant), t.card, t.inst.n].join('|'));
    const out = [];
    for (const items of plans.values()) {
      const k = Math.max(...items.map(t => t.inst.k));
      for (const t of items.filter(x => x.inst.k === k)) {
        const left = t.inst.n - k - Math.max(0, monthDiff(t.billMonth, last));
        if (left > 0) out.push({ name: t.merchant, cat: t.cat, monthly: t.ils, paid: t.inst.n - left, n: t.inst.n, left, remaining: left * t.ils, ends: addMonths(last, left) });
      }
    }
    return out.sort((a, b) => b.remaining - a.remaining);
  }

  function duplicates(scope) {
    return [...groupBy(scope.filter(t => !t.isInst && t.ils >= 20 && t.cat !== 'transfers'), t => [t.date, norm(t.merchant), t.amount, t.cur, t.card].join('|')).values()]
      .filter(g => g.length > 1).map(g => ({ name: g[0].merchant, date: g[0].date, amount: g[0].ils, count: g.length }))
      .sort((a, b) => b.amount - a.amount);
  }

  /* קטגוריות שחרגו מהממוצע של החודשים הקודמים */
  function spikes(list, month) {
    const prev = monthsOf(list).filter(m => m < month).slice(-6);
    if (prev.length < 2) return [];
    const cats = groupBy(list, t => t.cat), out = [];
    for (const [cat, items] of cats) {
      const now = total(items.filter(t => t.month === month));
      const avg = total(items.filter(t => prev.includes(t.month))) / prev.length;
      if (now - avg >= 150 && now > avg * 1.3) out.push({ cat, now, avg, diff: now - avg });
    }
    return out.sort((a, b) => b.diff - a.diff);
  }

  function byWeekday(scope) {
    const days = Array(7).fill(0);
    for (const t of scope) if (!t.isInst) days[new Date(t.date + 'T00:00:00Z').getUTCDay()] += t.ils || 0;
    return days;
  }

  return { enrich, monthsOf, total, byCategory, byMerchant, recurring, installments, duplicates, spikes, byWeekday, addMonths, monthDiff };
});
