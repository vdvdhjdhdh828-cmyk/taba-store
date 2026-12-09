import { $, $$, api, digits, egp, esc, hydrateIcons, icon } from './shared.js';

const dialog = $('#cart');
const content = $('#cart-content');
const search = $('#product-search');
let catalog;
let selected = 'all';
let mode = 'cart';
let cart = Object.create(null);
let draft = {};
let requestId;
let confirmation;
let sending = false;
let noticeTimer;
try {
  const saved = JSON.parse(localStorage.getItem('taba-cart') ?? '{}');
  for (const [key, value] of Object.entries(saved)) {
    if (/^[1-9]\d*$/.test(key) && Number.isInteger(value) && value > 0 && value <= 99) cart[key] = value;
  }
} catch {}

hydrateIcons();

function showNotice(message) {
  const toast = $('#notice');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { toast.hidden = true; }, 2800);
}

let logoPresses = 0;
let openingAdmin = false;

window.addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  openingAdmin = false;
  logoPresses = 0;
});

async function openAdmin() {
  if (openingAdmin) return;
  openingAdmin = true;
  try {
    const { path } = await api('admin-entry', { method: 'POST', body: {} });
    window.location.assign(path);
  } catch (error) {
    openingAdmin = false;
    showNotice(error.message);
  }
}

document.addEventListener('click', (event) => {
  if (!event.target.closest('[data-admin-logo]')) {
    logoPresses = 0;
    return;
  }
  if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
  event.preventDefault();
  logoPresses += 1;
  if (logoPresses < 5) {
    window.scrollTo({ top: 0 });
    return;
  }
  logoPresses = 0;
  openAdmin();
});

document.addEventListener('keydown', (event) => {
  if (!event.ctrlKey || !event.shiftKey || event.altKey || event.metaKey || event.isComposing) return;
  if (event.code !== 'KeyA' && event.key.toLowerCase() !== 'a') return;
  event.preventDefault();
  if (!event.repeat) openAdmin();
}, { capture: true });

function updateCount() {
  const count = Object.values(cart).reduce((sum, qty) => sum + qty, 0);
  $('#cart-count').textContent = digits(count);
}

function saveCart() {
  try { localStorage.setItem('taba-cart', JSON.stringify(cart)); } catch {}
  requestId = undefined;
  updateCount();
}

function selectedProducts() {
  return (catalog?.products ?? []).filter((product) => cart[product.id]);
}

function matchable(value) {
  return value.trim().toLowerCase().normalize('NFKD').replace(/\p{Mark}/gu, '').replace(/[ـ]/g, '').replace(/ى/g, 'ي');
}

function empty(text, iconName = 'package-open', details = '') {
  return '<div class="empty"><span>' + icon(iconName) + '</span><strong>' + esc(text) + '</strong>' + (details ? '<div>' + esc(details) + '</div>' : '') + '</div>';
}

function renderCatalog() {
  if (!catalog) return;
  const term = matchable(search.value);
  const products = catalog.products.filter((product) =>
    (selected === 'all' || String(product.category_id) === selected) &&
    (!term || matchable([product.name, product.category, product.description].join(' ')).includes(term))
  );
  $('#filters').innerHTML = [{ id: 'all', name: 'الكل' }, ...catalog.categories].map((category) =>
    '<button type="button" data-filter="' + category.id + '" aria-pressed="' + (String(category.id) === selected) + '">' + esc(category.name) + '</button>'
  ).join('');
  $('#catalog-message').textContent = products.length ? digits(products.length) + ' منتج' : 'تصفّح مستلزمات المطاعم والنظافة';
  $('#products').innerHTML = products.map((product) => {
    const photo = product.image_version
      ? '<img loading="lazy" class="product-photo" src="/api/images/' + product.id + '/' + product.image_version + '" alt="' + esc(product.name) + '">'
      : '<div class="product-photo product-placeholder">' + icon('package', 36) + '</div>';
    const available = product.stock > 0 && catalog.settings.accepting;
    const label = !catalog.settings.accepting ? 'الطلبات متوقفة' : product.stock ? 'أضف للسلة' : 'غير متوفر';
    return '<article class="product-card">' + photo + '<div class="product-details"><small>' + esc(product.category) +
      '</small><h3>' + esc(product.name) + '</h3>' + (product.description ? '<p>' + esc(product.description) + '</p>' : '') +
      '<div><b>' + egp(product.price) + '</b> <small> / ' + esc(product.unit) + '</small></div><button type="button" class="button primary" data-add="' +
      product.id + '"' + (available ? '' : ' disabled') + '>' + icon('plus', 17) + esc(label) + '</button></div></article>';
  }).join('') || empty(term || selected !== 'all' ? 'مفيش منتجات مطابقة حاليًا' : 'المنتجات هتظهر هنا قريب', term ? 'search' : 'package-open');
}

async function load() {
  try {
    catalog = await api('catalog');
    const { settings, categories } = catalog;
    for (const label of $$('[data-name]')) label.textContent = settings.name;
    document.title = settings.name + ' | مستلزمات المطاعم والنظافة';
    if (settings.headline !== 'كل اللي تحتاجه لمطعمك ومكان شغلك.') $('#hero-title').textContent = settings.headline;
    $('#hero-description').textContent = settings.description;
    if (settings.phone) {
      $('#store-phone').href = 'tel:' + settings.phone;
      $('#store-phone').textContent = settings.phone;
      $('#store-phone').hidden = false;
    }
    if (settings.address) {
      $('#store-address').textContent = settings.address;
      $('#store-address').hidden = false;
    }
    if (selected !== 'all' && !categories.some((category) => String(category.id) === selected)) selected = 'all';
    $('#category-grid').innerHTML = categories.map((category) => '<button type="button" class="category-card" data-category="' + category.id +
      '"><span class="category-symbol">' + icon(category.icon, 28) + '</span><strong>' + esc(category.name) +
      '</strong><span class="category-arrow">' + icon('arrow-up-left', 20) + '</span></button>').join('') || empty('الأقسام هتظهر هنا قريب');
    const nextCart = Object.create(null);
    for (const product of selectedProducts()) {
      if (product.stock) nextCart[product.id] = Math.min(product.stock, cart[product.id]);
    }
    if (JSON.stringify(nextCart) !== JSON.stringify(cart)) {
      cart = nextCart;
      saveCart();
      showNotice('تم تحديث السلة حسب الكميات المتاحة.');
    }
    renderCatalog();
  } catch (error) {
    $('#catalog-message').textContent = error.message;
    $('#products').innerHTML = empty('تعذّر تحميل المنتجات', 'alert') + '<button class="button secondary" type="button" data-reload>حاول تاني</button>';
    $('#category-grid').innerHTML = '';
  }
}

function setQuantity(id, value) {
  const product = catalog?.products.find((row) => row.id === id);
  if (!product) return;
  if (value <= 0) delete cart[id];
  else if (value <= product.stock && value <= 99) {
    if (!cart[id] && Object.keys(cart).length >= 30) {
      showNotice('الحد الأقصى ٣٠ صنف في الطلب.');
      return;
    }
    cart[id] = value;
  } else {
    showNotice('دي أقصى كمية متاحة للمنتج.');
    return;
  }
  saveCart();
}

function renderCart() {
  if (mode === 'done') {
    content.innerHTML = empty('استلمنا طلبك', 'check', 'هنراجع الطلب ونتواصل معاك لتأكيد التوصيل.') +
      '<p class="order-number">رقم الطلب <bdi>' + esc(confirmation.id) + '</bdi></p><button type="button" class="button primary" data-close>متابعة التسوق</button>';
    return;
  }
  const products = selectedProducts();
  if (!catalog) {
    content.innerHTML = empty('جاري تحميل المنتجات…', 'shopping-basket');
    return;
  }
  if (!products.length) {
    content.innerHTML = empty('السلة فاضية', 'shopping-basket', 'ضيف المنتجات اللي محتاجها عشان تبدأ طلبك.');
    return;
  }
  const subtotal = products.reduce((sum, row) => sum + row.price * cart[row.id], 0);
  if (mode === 'checkout') {
    content.innerHTML = '<button type="button" class="text-button" data-back>رجوع للسلة</button><h3>بيانات التوصيل</h3>' +
      '<form id="checkout-form" class="form-stack"><label>اسمك<input name="name" autocomplete="name" maxlength="100" minlength="2" required value="' + esc(draft.name) + '"></label>' +
      '<label>رقم الموبايل<input name="phone" type="tel" autocomplete="tel" maxlength="25" dir="ltr" required value="' + esc(draft.phone) + '"></label>' +
      '<label>المحافظة<input value="القليوبية" readonly></label><label>المدينة أو المركز<select name="zone" required><option value="">اختار المنطقة</option>' +
      catalog.zones.map((row) => '<option value="' + row.key + '"' + (draft.zone === row.key ? ' selected' : '') + '>' + esc(row.name) + '</option>').join('') +
      '</select></label><label>العنوان بالتفصيل<textarea name="address" minlength="8" maxlength="300" required autocomplete="street-address">' + esc(draft.address) +
      '</textarea></label><label>ملاحظات <small>(اختياري)</small><textarea name="notes" maxlength="500">' + esc(draft.notes) +
      '</textarea></label><label class="check"><input type="checkbox" name="inside" required' + (draft.inside ? ' checked' : '') + '>العنوان داخل محافظة القليوبية.</label>' +
      '<p id="checkout-total" class="checkout-total"></p><p class="subtle">الدفع عند الاستلام.</p><p class="form-error" role="alert" hidden></p>' +
      '<button class="button primary" type="submit">إرسال الطلب ' + icon('arrow-left', 18) + '</button></form>';
    const total = () => {
      const zone = catalog.zones.find((row) => row.key === $('#checkout-form').elements.zone.value);
      $('#checkout-total').textContent = zone?.fee != null ? 'الإجمالي شامل التوصيل ' + egp(subtotal + zone.fee)
        : 'المنتجات ' + egp(subtotal) + ' · تكلفة التوصيل عند التأكيد';
    };
    total();
    $('#checkout-form').addEventListener('input', (event) => {
      const field = event.target;
      draft[field.name] = field.type === 'checkbox' ? field.checked : field.value;
      requestId = undefined;
      total();
    });
    return;
  }
  content.innerHTML = products.map((row) => '<div class="cart-item"><div><strong>' + esc(row.name) + '</strong><p>' +
    egp(row.price) + ' / ' + esc(row.unit) + '</p></div><div class="quantity"><button class="icon-button" type="button" data-quantity="-1" data-id="' + row.id +
    '" aria-label="قلل الكمية">' + icon('minus', 17) + '</button><b>' + digits(cart[row.id]) + '</b><button class="icon-button" type="button" data-quantity="1" data-id="' +
    row.id + '" aria-label="زوّد الكمية">' + icon('plus', 17) + '</button></div></div>').join('') + '<div class="cart-total"><b>إجمالي المنتجات</b><b>' +
    egp(subtotal) + '</b></div><button type="button" class="button primary" data-checkout' + (!catalog.settings.accepting || !catalog.zones.length ? ' disabled' : '') +
    '>بيانات التوصيل ' + icon('arrow-left', 17) + '</button>' + (!catalog.settings.accepting || !catalog.zones.length ? '<p class="form-error">استقبال طلبات التوصيل متوقف حاليًا.</p>' : '');
}

search.addEventListener('input', renderCatalog);
$('#go-search').onclick = () => { $('#catalog').scrollIntoView(); search.focus({ preventScroll: true }); };
$('#category-grid').onclick = (event) => {
  const button = event.target.closest('[data-category]');
  if (!button) return;
  selected = button.dataset.category;
  search.value = '';
  renderCatalog();
  $('#catalog').scrollIntoView();
};
$('#filters').onclick = (event) => {
  const button = event.target.closest('[data-filter]');
  if (!button) return;
  selected = button.dataset.filter;
  renderCatalog();
  $('#filters [aria-pressed=true]')?.focus({ preventScroll: true });
};
$('#products').onclick = (event) => {
  if (event.target.closest('[data-reload]')) { load(); return; }
  const button = event.target.closest('[data-add]');
  if (!button) return;
  const id = Number(button.dataset.add);
  const previous = cart[id] ?? 0;
  setQuantity(id, previous + 1);
  if (cart[id] > previous) showNotice('اتضاف المنتج للسلة');
};
$('#open-cart').onclick = () => {
  if (!dialog.open) dialog.showModal();
  renderCart();
};
$('#close-cart').onclick = () => { if (!sending) dialog.close(); };
dialog.addEventListener('cancel', (event) => { if (sending) event.preventDefault(); });
dialog.addEventListener('click', (event) => { if (event.target === dialog && !sending) dialog.close(); });
dialog.addEventListener('close', () => { if (mode === 'done') mode = 'cart'; });
content.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button || sending) return;
  if (button.hasAttribute('data-close')) dialog.close();
  if (button.hasAttribute('data-checkout')) { mode = 'checkout'; renderCart(); $('#checkout-form input')?.focus(); }
  if (button.hasAttribute('data-back')) { mode = 'cart'; renderCart(); }
  if (button.dataset.quantity) {
    const id = Number(button.dataset.id);
    setQuantity(id, cart[id] + Number(button.dataset.quantity));
    renderCart();
    content.querySelector('[data-id="' + id + '"][data-quantity="' + button.dataset.quantity + '"]')?.focus();
  }
});
content.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (sending) return;
  const form = event.target;
  const data = Object.fromEntries(new FormData(form));
  const submit = form.querySelector('button[type=submit]');
  const errorBox = form.querySelector('.form-error');
  errorBox.hidden = true;
  requestId ??= crypto.randomUUID();
  sending = true;
  submit.disabled = true;
  try {
    const items = selectedProducts().map((row) => ({ id: row.id, qty: cart[row.id], price: row.price }));
    const expectedDelivery = catalog.zones.find((row) => row.key === data.zone)?.fee ?? null;
    confirmation = await api('orders', { method: 'POST', body: { ...data, items, requestId, expectedDelivery } });
    cart = Object.create(null);
    saveCart();
    draft = {};
    mode = 'done';
    renderCart();
    await load();
  } catch (error) {
    errorBox.textContent = error.message;
    errorBox.hidden = false;
    if (error.status === 409) {
      requestId = undefined;
      await load();
      renderCart();
      const refreshedError = content.querySelector('.form-error');
      if (refreshedError) { refreshedError.textContent = error.message; refreshedError.hidden = false; }
    }
  } finally {
    sending = false;
    submit.disabled = false;
  }
});
updateCount();
await load();
if (dialog.open) renderCart();
