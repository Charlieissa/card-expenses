/* קטגוריות וכללי סיווג. כדי להוסיף בית עסק קבוע - הוסיפו מילת מפתח לרשימה המתאימה. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Categories = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CATEGORIES = [
    { id: 'groceries', name: 'סופר ומכולת', icon: '🛒' },
    { id: 'dining', name: 'מסעדות וקפה', icon: '🍽️' },
    { id: 'transport', name: 'רכב, דלק ותחבורה', icon: '🚗' },
    { id: 'bills', name: 'חשבונות ותקשורת', icon: '💡' },
    { id: 'insurance', name: 'ביטוח', icon: '🛡️' },
    { id: 'health', name: 'בריאות ופארם', icon: '💊' },
    { id: 'fashion', name: 'אופנה וטיפוח', icon: '👕' },
    { id: 'home', name: 'בית וגינה', icon: '🏠' },
    { id: 'shopping', name: 'קניות ואלקטרוניקה', icon: '🛍️' },
    { id: 'digital', name: 'מנויים ודיגיטל', icon: '📱' },
    { id: 'leisure', name: 'פנאי, תרבות וספורט', icon: '🎬' },
    { id: 'travel', name: 'טיסות וחופשות', icon: '✈️' },
    { id: 'kids', name: 'חינוך וילדים', icon: '🎒' },
    { id: 'pets', name: 'חיות מחמד', icon: '🐾' },
    { id: 'government', name: 'ממשלה, רשויות ותרומות', icon: '🏛️' },
    { id: 'transfers', name: 'העברות ומזומן', icon: '💸' },
    { id: 'fees', name: 'עמלות וריבית', icon: '🏦' },
    { id: 'other', name: 'אחר', icon: '❔' }
  ];

  // הסדר חשוב: הכלל הראשון שמתאים קובע.
  const KEYWORDS = [
    ['fees', ['דמי כרטיס', 'עמלת', 'עמלה', 'ריבית', 'דמי ניהול']],
    ['transfers', ['bit', 'ביט', 'paybox', 'פייבוקס', 'משיכת מזומן', 'משיכת מזומנים', 'כספומט', 'atm', 'העברה']],
    ['digital', ['netflix', 'נטפליקס', 'spotify', 'ספוטיפיי', 'apple.com', 'itunes', 'google', 'גוגל', 'youtube', 'openai', 'chatgpt', 'claude', 'anthropic', 'microsoft', 'adobe', 'dropbox', 'disney plus', 'disney+', 'github', 'canva', 'amazon prime', 'prime video', 'playstation', 'steam', 'steamgames', 'nintendo', 'xbox', 'wix']],
    ['dining', ['wolt', 'וולט', 'תן ביס', '10bis', 'סיבוס', 'cibus', 'מסעדה', 'מסעדת', 'קפה', 'cafe', 'coffee', 'ארומה', 'aroma', 'ארקפה', 'קופיקס', 'cofix', 'מקדונלדס', 'mcdonald', 'בורגר', 'burger', 'בורגרים', 'פיצה', 'pizza', 'דומינוס', 'סושי', 'sushi', 'פלאפל', 'שווארמה', 'חומוס', 'גלידה', 'גלידרי', 'לנדוור', 'ביגה', 'רולדין', 'restaurant', 'starbucks', 'kfc', 'ג\'פניקה', 'גפניקה', 'מאפיית', 'מאפייה', 'קונדיטוריה', 'פאב']],
    ['groceries', ['שופרסל', 'shufersal', 'רמי לוי', 'ויקטורי', 'יוחננוף', 'טיב טעם', 'יינות ביתן', 'קרפור', 'carrefour', 'אושר עד', 'חצי חינם', 'מגה בעיר', 'סופר יודה', 'סופרמרקט', 'סופר מרקט', 'supermarket', 'am:pm', 'am pm', 'מחסני השוק', 'סטופמרקט', 'סטופ מרקט', 'פרשמרקט', 'פרש מרקט', 'קשת טעמים', 'נתיב החסד', 'מכולת', 'מינימרקט', 'מיני מרקט', 'זול ובגדול', 'אטליז', 'ירקניה', 'סיטי מרקט', 'קינג סטור', 'סאלח דבאח']],
    ['health', ['סופר פארם', 'סופרפארם', 'סופר-פארם', 'super-pharm', 'super pharm', 'גוד פארם', 'be פארם', 'פארם', 'בית מרקחת', 'מרקחת', 'pharm', 'pharmacy', 'מכבי שירותי', 'מכבי בריאות', 'מכבידנט', 'כללית', 'מאוחדת', 'לאומית שירותי', 'קופת חולים', 'רופא', 'מרפאה', 'מרפאת', 'שיניים', 'אופטיקה', 'אופטיקנה', 'בית חולים', 'איכילוב', 'שיבא', 'iherb', 'משקפיים', 'פיזיותרפיה']],
    ['insurance', ['ביטוח', 'הראל', 'מגדל חברה', 'הפניקס', 'מנורה מבטחים', 'איי די איי', 'איידיאיי', 'aig', 'ליברה', 'שירביט', 'שלמה חברה לביטוח', 'insurance', 'wesure']],
    ['transport', ['פז', 'סונול', 'דלק', 'דור אלון', 'ten', 'yellow', 'פנגו', 'pango', 'סלופארק', 'cellopark', 'חניון', 'חניה', 'חנייה', 'אחוזות החוף', 'רב קו', 'רב-קו', 'רב קב', 'רכבת ישראל', 'אגד', 'דן חברה', 'מטרופולין', 'קווים', 'סופרבוס', 'hopon', 'moovit', 'gett', 'גט טקסי', 'uber', 'yango', 'יאנגו', 'מונית', 'מוניות', 'כביש 6', 'דרך ארץ', 'מנהרות הכרמל', 'נתיב מהיר', 'מוסך', 'צמיגי', 'צמיגים', 'טסט', 'שטיפת רכב', 'bird', 'lime', 'אוטותל', 'car2go', 'שלמה סיקסט', 'אלדן', 'מוביט', 'afconev', 'טסלה', 'tesla']],
    ['bills', ['חברת החשמל', 'חברת חשמל', 'חשמל', 'סלקום', 'cellcom', 'פרטנר', 'partner', 'פלאפון', 'בזק', 'bezeq', 'הוט', 'hot', 'yes', 'גולן טלקום', 'רמי לוי תקשורת', '012', '013', '019', 'we4g', 'מי אביבים', 'תאגיד מים', 'תאגיד המים', 'מים', 'הגיחון', 'מיתב', 'אמישראגז', 'סופרגז', 'פזגז', 'אלקטרה פאוור', 'סלקום אנרג', 'ועד בית', 'ארנונה', 'אינטרנט', 'exphone', 'אקספון', 'stingtv']],
    ['government', ['עיריית', 'עירית', 'מועצה', 'משרד ה', 'רשות ה', 'רשות מקרקעי', 'רשות המסים', 'ביטוח לאומי', 'ממשל זמין', 'דואר ישראל', 'בנק הדואר', 'משטרת', 'קנס', 'תרומה', 'תרומות', 'עמותת', 'עמותה', 'עזר מציון', 'יד שרה', 'agra', 'jgive']],
    ['pets', ['וטרינר', 'וטרינרית', 'פט', 'petshop', 'pet shop', 'אניפט', 'חיות', 'zooplus']],
    ['kids', ['גן ילדים', 'צהרון', 'צהרונים', 'בית ספר', 'אוניברסיטה', 'אוניברסיטת', 'מכללה', 'מכללת', 'חוג', 'חוגים', 'מתנ"ס', 'מתנס', 'צעצוע', 'צעצועים', 'טויס', 'toys', 'כפר השעשועים', 'שילב', 'מוצצים', 'udemy', 'coursera', 'סטימצקי', 'צומת ספרים', 'קייטנה', 'בייבי']],
    ['travel', ['אל על', 'el al', 'elal', 'ישראייר', 'israir', 'ארקיע', 'arkia', 'ryanair', 'wizz', 'wizzair', 'easyjet', 'lufthansa', 'airlines', 'airways', 'booking.com', 'booking', 'airbnb', 'agoda', 'expedia', 'hotels', 'hotel', 'מלון', 'מלונות', 'צימר', 'פתאל', 'ישרוטל', 'איסתא', 'issta', 'גוליבר', 'דיוטי פרי', 'duty free', 'james richardson', 'גיימס ריצ']],
    ['leisure', ['סינמה', 'cinema', 'יס פלאנט', 'yes planet', 'קולנוע', 'תיאטרון', 'הבימה', 'הקאמרי', 'מוזיאון', 'לאן', 'leaan', 'eventim', 'איוונטים', 'כרטיס', 'tickchak', 'הולמס פלייס', 'holmes place', 'גו אקטיב', 'go active', 'חדר כושר', 'כושר', 'דקטלון', 'decathlon', 'ספייס', 'קאנטרי', 'קאונטרי', 'מגה ספורט', 'בריכה', 'פילאטיס', 'יוגה', 'מפעל הפיס', 'לוטו', 'טוטו']],
    ['fashion', ['zara', 'זארה', 'h&m', 'קסטרו', 'castro', 'פוקס', 'fox', 'רנואר', 'renuar', 'גולף', 'תמנון', 'טרמינל', 'terminal x', 'נעלי', 'נעליים', 'shein', 'שיין', 'asos', 'next', 'נקסט', 'מנגו', 'mango', 'uniqlo', 'adidas', 'nike', 'אדידס', 'נייקי', 'american eagle', 'אמריקן איגל', 'דלתא', 'delta', 'אינטימה', 'מספרה', 'מספרת', 'קוסמטיקה', 'קוסמטיקס', 'ללין', 'סבון של', 'תכשיט', 'תכשיטים', 'פנדורה', 'ספרינג', 'סטרדיווריוס', 'bershka', 'pull&bear', 'factory 54', 'איל מקיאג', 'ספורה', 'sephora', 'mac cosmetics']],
    ['home', ['איקאה', 'ikea', 'הום סנטר', 'home center', 'אייס', 'ace', 'פוקס הום', 'fox home', 'כיתן', 'נעמן', 'ורדינון', 'סולתם', 'רהיטי', 'רהיטים', 'טמבור', 'טמבוריה', 'חומרי בניין', 'משתלה', 'משתלת', 'גולף אנד קו', 'מקס סטוק', 'max stock', 'מכבסה', 'אורבניקה', 'urbanica', 'ביתילי', 'עצמל', 'הכל לבית', 'זארה הום']],
    ['shopping', ['ksp', 'קיי אס פי', 'באג', 'bug', 'איווורי', 'אייבורי', 'ivory', 'מחסני חשמל', 'שקם אלקטריק', 'אלקטריק', 'אמזון', 'amazon', 'amzn', 'aliexpress', 'עליאקספרס', 'ebay', 'איביי', 'temu', 'etsy', 'idigital', 'איי דיגיטל', 'לאסט פרייס', 'last price', 'זאפ', 'גרו', 'paypal', 'פייפאל', 'המשביר', 'קרביץ', 'אופיס דיפו', 'דיונון', 'מתנה', 'מתנות', 'פרחי', 'פרחים', 'buyme', 'אלי אקספרס']]
  ];

  // כללים ספציפיים שחייבים לנצח כלל כללי יותר
  const OVERRIDES = [
    ['transfers', ['העברת חיובים']],
    ['bills', ['רמי לוי תקשורת', 'סלקום אנרג', 'פרטנר']],
    ['groceries', ['wolt market', 'וולט מרקט']],
    ['home', ['גולף אנד קו', 'פוקס הום', 'fox home', 'זארה הום', 'zara home']],
    ['government', ['ביטוח לאומי', 'המוסד לביטוח']],
    ['bills', ['מחסני חשמל תקשורת', 'פזגז', 'hot mobile']],
    ['travel', ['שלמה סיקסט חול', 'google flights']],
    ['shopping', ['מחסני חשמל']],
    ['transport', ['חניון']]
  ];

  // מיפוי של הקטגוריה/ענף שמופיעים בקובץ של חברת האשראי
  const ISSUER_MAP = [
    [/מזון וצריכה|מזון ומשקאות|^מזון|סופרמרקט|מכולת|רשתות שיווק/, 'groceries'],
    [/מסעד|קפה|ברים|אוכל/, 'dining'],
    [/חיות/, 'pets'],
    [/ביטוח/, 'insurance'],
    [/דלק|תחבורה|רכב|אנרגיה|חניה/, 'transport'],
    [/רפואה|בריאות|פארם|קוסמטיקה/, 'health'],
    [/אופנה|הלבשה|ביגוד|הנעלה|טיפוח/, 'fashion'],
    [/עיצוב הבית|ריהוט|בית וגן|לבית|ציוד ביתי|חומרי בנין/, 'home'],
    [/חשמל ומחשבים|מחשבים|אלקטרוניקה|כלבו|מתנות|ציוד משרדי/, 'shopping'],
    [/תקשורת|תקשורת ומחשב|שירותי תקשורת|חשמל|מים|גז/, 'bills'],
    [/טיסות|תיירות|מלונ|נופש|תעופה/, 'travel'],
    [/פנאי|בידור|ספורט|תרבות/, 'leisure'],
    [/חינוך|ספרים|דפוס|ילדים|צעצועים|לימוד/, 'kids'],
    [/עירייה|עיריה|ממשל|מוסדות|תרומ|מסים/, 'government'],
    [/העברת כספים|מזומן/, 'transfers'],
    [/פיננס|עמלות|בנק/, 'fees']
  ];

  function normalizeMerchant(s) {
    return String(s == null ? '' : s)
      .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
      .replace(/[״”“]/g, '"').replace(/[׳’‘]/g, "'")
      .replace(/\s+/g, ' ').trim().toLowerCase();
  }

  const WORD = 'א-תa-z0-9';
  const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function compile(list) {
    return list.map(([cat, words]) => {
      const parts = words.map(w => {
        w = normalizeMerchant(w);
        // מילים קצרות חייבות להיות מילה שלמה, כדי ש"פז" לא יתאים ל"פזית"
        const end = w.length <= 5 ? `(?![${WORD}])` : '';
        return escapeRe(w) + end;
      });
      return [cat, new RegExp(`(?:^|[^${WORD}])(?:${parts.join('|')})`)];
    });
  }
  const RULES = compile(OVERRIDES).concat(compile(KEYWORDS));

  function categorize(tx, merchantRules) {
    const m = normalizeMerchant(tx.merchant);
    if (merchantRules && Object.prototype.hasOwnProperty.call(merchantRules, m)) return merchantRules[m];
    for (const [cat, re] of RULES) if (re.test(m)) return cat;
    if (tx.issuerCat) for (const [re, cat] of ISSUER_MAP) if (re.test(tx.issuerCat)) return cat;
    // מטבע שאינו נפוץ בקניות ברשת מעיד בדרך כלל על קנייה בזמן נסיעה
    if (tx.origCur && !['ILS', 'USD', 'EUR', 'GBP'].includes(tx.origCur)) return 'travel';
    return 'other';
  }

  return { CATEGORIES, normalizeMerchant, categorize };
});
