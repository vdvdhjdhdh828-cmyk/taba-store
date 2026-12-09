import { problem } from './validation.js';

const contactLink = '<a href="/info/contact">تواصل معنا</a>';
const consumerGuide = 'https://cpa.gov.eg/ar-EG/%D8%A7%D8%B3%D8%A3%D9%84%D8%A9-%D9%85%D8%AA%D9%83%D8%B1%D8%B1%D8%A9';
const pages = {
  about: {
    title: 'عن طابا',
    intro: 'طابا معرض للمنظفات والورقيات وعلب التغليف ومستلزمات المطاعم.',
    sections: [
      ['تسوّق من المعرض', 'تقدر تتصفّح <a href="/#categories">أقسام المتجر</a> وتشوف الأصناف المتاحة وأسعارها من <a href="/#catalog">صفحة المنتجات</a>.'],
      ['نطاق الخدمة', 'التوصيل داخل محافظة القليوبية. شوف <a href="/info/delivery">تفاصيل التوصيل</a> عشان تعرف إزاي تختار منطقتك وتراجع الرسوم.']
    ]
  },
  delivery: {
    title: 'الشحن والتوصيل',
    intro: 'نوصل للمناطق المتاحة داخل محافظة القليوبية فقط.',
    sections: [
      ['المناطق المتاحة', 'القائمة الحالية للمناطق بتظهر في السلة عند إدخال بيانات التوصيل. اختار المركز أو المدينة واكتب العنوان بالتفصيل.'],
      ['رسوم التوصيل', 'لو رسوم منطقتك محددة، هتشوفها في الإجمالي قبل إرسال الطلب. ولو الرسوم محتاجة تأكيد، المعرض هيوضحها لك وقت تأكيد الطلب.'],
      ['تأكيد الطلب وموعد التسليم', 'بعد إرسال الطلب هيظهر رقم الطلب. احتفظ بيه، والمعرض هيتواصل معاك على رقم الموبايل اللي كتبته لتأكيد التفاصيل وموعد التوصيل. الدفع عند الاستلام.']
    ]
  },
  returns: {
    title: 'الاستبدال والاسترجاع',
    intro: 'لو محتاج ترجع منتج أو تستبدله، جهّز رقم الطلب واسم الصنف قبل التواصل مع المعرض.',
    sections: [
      ['إزاي تطلب الاستبدال أو الاسترجاع؟', `من صفحة ${contactLink} اختار وسيلة التواصل المتاحة ووضّح الصنف المطلوب وسبب الطلب لو فيه عيب أو مشكلة. احتفظ بإثبات الشراء وأي صور بتوضح حالة الصنف لو متاحة.`],
      ['المدد وحقوق المستهلك', 'في الحالات اللي ينطبق عليها قانون حماية المستهلك، يحق للمستهلك الرجوع في الشراء عن بُعد خلال ١٤ يوم من الاستلام وفق الشروط والاستثناءات القانونية. ولو السلعة فيها عيب، يحق للمستهلك طلب استبدالها أو ردّها خلال ٣٠ يوم من الاستلام وفقًا للقانون.'],
      ['رسوم الإعادة ورد المبلغ', `رسوم إعادة الشحن وطريقة رد المبلغ بتتحدد حسب سبب الإعادة والقواعد المطبقة. راجع <a href="${consumerGuide}">دليل جهاز حماية المستهلك</a> لتفاصيل الحقوق والاستثناءات.`]
    ]
  },
  contact: {
    title: 'تواصل معنا',
    intro: 'للاستفسار عن المنتجات والطلبات أو طلب المساعدة من معرض طابا.',
    sections: [
      ['استفسار عن طلب', 'جهّز رقم الطلب قبل التواصل. لو المعرض تواصل معاك لتأكيد الطلب، تقدر تستخدم نفس رقم التواصل لمتابعته.']
    ]
  },
  privacy: {
    title: 'سياسة الخصوصية',
    intro: 'الصفحة دي بتوضح البيانات اللي بيستخدمها متجر طابا وإزاي تتعامل مع بياناتك.',
    sections: [
      ['بيانات الطلب', 'وقت إرسال الطلب بنستلم اسمك، رقم موبايلك، منطقة وعنوان التوصيل، الأصناف والكميات، والملاحظات اللي بتضيفها. البيانات دي بتساعدنا نسجل طلبك، نتواصل معاك لتأكيده ونوصل الطلب.'],
      ['تشغيل المتجر والتوصيل', 'الموقع مستضاف على Vercel، وبيانات الطلبات بتتحفظ في قاعدة Neon. ممكن مشاركة بيانات التسليم اللازمة مع الشخص المسؤول عن توصيل الطلب. بنستخدم معلومات الاتصال التقنية للحد من إساءة استخدام الموقع.'],
      ['التخزين في المتصفح', 'المتصفح بيحفظ السلة على جهازك عشان تفضل موجودة لما ترجع للمتجر. لوحة الإدارة بتستخدم ملفات ارتباط لإدارة جلسات تسجيل الدخول. تقدر تمسح البيانات المحلية من إعدادات المتصفح.'],
      ['الاحتفاظ بالبيانات والتواصل', `بنحتفظ ببيانات الطلب في سجل المتجر لمتابعة الطلبات وخدمة العملاء والوفاء بالمتطلبات القانونية. لو عايز تستفسر عن بياناتك أو تطلب تصحيحها أو حذفها في الحالات المسموح بها، استخدم صفحة ${contactLink}.`]
    ]
  },
  security: {
    title: 'الأمان وطرق الدفع',
    intro: 'الدفع في طابا عند استلام الطلب.',
    sections: [
      ['طريقة الدفع', 'السلة بتطلب بيانات التواصل والتوصيل لإرسال الطلب. خلّي بيانات بطاقتك البنكية خاصة بيك وادفع عند الاستلام.'],
      ['حماية الاتصال والطلبات', 'الموقع بيستخدم اتصال HTTPS، والاطلاع على بيانات الطلبات في لوحة الإدارة بيتطلب تسجيل الدخول.'],
      ['تابع طلبك بأمان', `احتفظ برقم الطلب. لو وصلك رابط دفع أو طلب لبيانات بطاقة باسم طابا، راجع المعرض من صفحة ${contactLink} قبل ما تشارك أي بيانات.`]
    ]
  },
  terms: {
    title: 'شروط الطلب',
    intro: 'راجع السعر والوحدة والكمية وعنوان التوصيل قبل إرسال الطلب.',
    sections: [
      ['الأسعار والكميات', 'الأسعار معروضة بالجنيه المصري حسب وحدة البيع المكتوبة على كل منتج. لو السعر أو الكمية المتاحة اتغيرت قبل الإرسال، المتجر هيطلب منك تراجع السلة.'],
      ['إرسال الطلب والتأكيد', 'بعد إرسال الطلب بيظهر رقم للمتابعة. المعرض هيتواصل معاك لتأكيد التوفر ورسوم التوصيل وموعد التسليم. راجع <a href="/info/delivery">الشحن والتوصيل</a> و<a href="/info/security">الأمان وطرق الدفع</a>.'],
      ['تعديل الطلب أو الاستبدال', `لو محتاج تعدّل طلبك، استخدم صفحة ${contactLink} واذكر رقم الطلب. بعد الاستلام، شوف <a href="/info/returns">الاستبدال والاسترجاع</a> لمعرفة الخطوات والحقوق.`]
    ]
  }
};

function escapeText(text) {
  return String(text).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

async function contactDetails(db) {
  const { rows: [contact] } = await db.query('SELECT phone, address FROM taba.settings WHERE id');
  const phone = /^01[0125]\d{8}$/.test(contact?.phone) ? contact.phone : '';
  const address = contact?.address?.trim();
  const details = [
    phone && `<div><dt>موبايل المعرض</dt><dd><a href="tel:${phone}"><bdi>${phone}</bdi></a></dd></div>`,
    address && `<div><dt>عنوان المعرض</dt><dd>${escapeText(address)}</dd></div>`
  ].filter(Boolean);
  return details.length
    ? `<section><h2>بيانات المعرض</h2><dl class="contact-details">${details.join('')}</dl></section>`
    : '<section><h2>بيانات المعرض</h2><p>هنا هتظهر بيانات التواصل لما يضيفها المعرض.</p></section>';
}

export function installStoreInfo(app, db) {
  app.get('/info/:topic', async (req, res) => {
    const topic = req.params.topic;
    if (!Object.hasOwn(pages, topic)) throw problem(404, 'الصفحة مش موجودة.');
    const page = pages[topic];
    const details = topic === 'contact' ? await contactDetails(db) : '';
    const sections = page.sections.map(([title, body]) => `<section><h2>${title}</h2><p>${body}</p></section>`).join('');
    const nav = Object.entries(pages).map(([key, item]) =>
      `<a href="/info/${key}"${key === topic ? ' aria-current="page"' : ''}>${item.title}</a>`
    ).join('');
    res.type('html').send(`<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f8f7f2">
  <title>${page.title} | طابا</title>
  <link rel="icon" href="/assets/taba-logo.webp" type="image/webp">
  <link rel="stylesheet" href="/site.css">
</head>
<body class="info-page">
  <a class="skip-link" href="#main">انتقل للمحتوى</a>
  <header class="site-header">
    <div class="wrap header-inner info-header">
      <a class="brand" href="/"><span class="brand-logo"><img src="/assets/taba-logo.webp" width="983" height="983" alt=""></span><span class="brand-name">طابا</span></a>
      <a class="button secondary" href="/">الرجوع للمتجر</a>
    </div>
  </header>
  <main id="main" class="wrap info-layout">
    <article class="info-article" aria-labelledby="info-title">
      <header><h1 id="info-title">${page.title}</h1><p>${page.intro}</p></header>
      ${details}
      ${sections}
    </article>
    <nav class="info-nav" aria-label="معلومات المتجر">${nav}</nav>
  </main>
  <footer class="site-footer info-footer">
    <div class="wrap footer-bottom"><span>© طابا. جميع الحقوق محفوظة.</span><a href="/">متجر طابا</a></div>
  </footer>
</body>
</html>`);
  });
}
