import { $, $$, api, digits, egp, esc, hydrateIcons, icon } from './shared.js';

const editor = $('#editor');
const editorContent = $('#editor-content');
const views = {
  overview: 'نظرة عامة', orders: 'الطلبات', products: 'المنتجات',
  categories: 'الأقسام', zones: 'التوصيل', settings: 'إعدادات المعرض'
};
const statusLabels = { new: 'جديد', confirmed: 'تم التأكيد', out: 'خرج للتوصيل', delivered: 'تم التسليم', cancelled: 'ملغي' };
const transitions = { new: ['confirmed','cancelled'], confirmed: ['out','cancelled'], out: ['delivered','cancelled'], delivered: [], cancelled: [] };
const categoryIcons = { 'spray-can': 'منظفات', layers: 'ورقيات', 'package-open': 'تغليف', package: 'صندوق', 'shopping-basket': 'سلة' };
let admin;
let data;
let view = 'overview';
let busy = false;
let overlayHandler;
let timer;

hydrateIcons();

function toast(message) {
  const node = $('#admin-toast');
  node.textContent = message;
  node.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => { node.hidden = true; }, 4000);
}

function formError(form, error) {
  const node = $('.form-error', form);
  node.textContent = error.message;
  node.hidden = false;
}

function formValues(form) { return Object.fromEntries(new FormData(form)); }
function button(text, action, iconName, id = '', variant = 'secondary') {
  return '<button type="button" class="button ' + variant + '" data-action="' + action + '" data-id="' + id + '">' +
    (iconName ? icon(iconName, 17) : '') + esc(text) + '</button>';
}
function input(name, label, value = '', options = '') {
  return '<label>' + esc(label) + '<input name="' + name + '" value="' + esc(value) + '" ' + options + '></label>';
}
function textarea(name, label, value = '', attributes = '') {
  return '<label>' + esc(label) + '<textarea name="' + name + '" ' + attributes + '>' + esc(value) + '</textarea></label>';
}
function check(name, label, checked) {
  return '<label class="check"><input type="checkbox" name="' + name + '"' + (checked ? ' checked' : '') + '> ' + esc(label) + '</label>';
}
function submit(label = 'حفظ التغييرات') {
  return '<p class="form-error" role="alert" hidden></p><button type="submit" class="button primary">' + icon('check', 17) + esc(label) + '</button>';
}
function empty(text) { return '<div class="empty"><span>' + icon('package-open') + '</span><strong>' + esc(text) + '</strong></div>'; }
function select(name, label, options, value) {
  return '<label>' + esc(label) + '<select name="' + name + '" required>' +
    options.map(([id, name]) => '<option value="' + esc(id) + '"' + (id === value ? ' selected' : '') + '>' + esc(name) + '</option>').join('') + '</select></label>';
}
function unitPrice(piasters) { return piasters == null ? '' : (piasters / 100).toFixed(2); }
function parsePrice(raw) {
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) throw new Error('اكتب المبلغ بالجنيه بحد أقصى رقمين بعد العلامة العشرية.');
  const [units, fraction = ''] = raw.split('.');
  return Number(units) * 100 + Number(fraction.padEnd(2, '0'));
}
function date(value) {
  return new Intl.DateTimeFormat('ar-EG', { dateStyle:'medium', timeStyle:'short', timeZone:'Africa/Cairo' }).format(new Date(value));
}

function renderAccess(error) {
  $('#access').hidden = false;
  $('#dashboard').hidden = true;
  const node = $('#access-card');
  if (error) {
    node.innerHTML = '<h1>لوحة الإدارة</h1><p class="form-error">' + esc(error.message) + '</p>' + button('حاول تاني', 'retry', 'arrow-left');
    return;
  }
  const changing = admin?.must_change;
  const fields = changing ?
    input('current', 'كلمة المرور المؤقتة', '', 'type="password" required autocomplete="current-password" maxlength="128"') +
    input('next', 'كلمة مرور جديدة', '', 'type="password" required autocomplete="new-password" minlength="12" maxlength="128"') :
    input('username', 'اسم المستخدم', '', 'required autocomplete="username" maxlength="80"') +
    input('password', 'كلمة المرور', '', 'type="password" required autocomplete="current-password" maxlength="128"') +
    '<details class="setup-choice"><summary>أول مرة تفتح لوحة الإدارة؟</summary>' +
    input('activation', 'رمز التفعيل', '', 'type="password" autocomplete="off" maxlength="200"') + '</details>';
  node.innerHTML = '<div class="access-icon">' + icon(changing ? 'key' : 'lock') + '</div><h1>' +
    (changing ? 'تغيير كلمة المرور' : 'لوحة الإدارة') + '</h1><p>' +
    (changing ? 'اختار كلمة مرور جديدة من ١٢ حرف على الأقل لإكمال التفعيل.' : 'سجّل الدخول لإدارة معرض طابا.') +
    '</p><form class="form-stack" id="access-form">' + fields + submit(changing ? 'تفعيل لوحة الإدارة' : 'دخول') + '</form>';
}

async function start() {
  try {
    ({ admin } = await api('admin/session'));
    if (!admin || admin.must_change) renderAccess();
    else {
      await refresh();
      $('#access').hidden = true;
      $('#dashboard').hidden = false;
    }
  } catch (error) { renderAccess(error); }
}

async function refresh() {
  data = await api('admin/data');
  $('#admin-brand').textContent = data.settings.name;
  $('#signed-in').textContent = admin.username;
  renderView();
}

function table(columns, rows, fallback) {
  if (!rows.length) return empty(fallback);
  return '<div class="table-wrap"><table><thead><tr>' + columns.map(item => '<th scope="col">' + esc(item) + '</th>').join('') +
    '</tr></thead><tbody>' + rows.map(row => '<tr>' + row.map(cell => '<td>' + cell + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
}

function viewOverview() {
  return '<div class="stats-grid">' + [
    ['clipboard', 'الطلبات', digits(data.stats.orders)], ['shopping-bag', 'طلبات جديدة', digits(data.stats.pending)],
    ['package', 'المنتجات الظاهرة', digits(data.products.filter((row) => row.active && data.categories.some((cat) => cat.id === row.category_id && cat.active)).length)],
    ['check', 'إجمالي الطلبات المسلّمة', egp(data.stats.revenue)]
  ].map(([name, label, value]) => '<article class="admin-stat"><span>' + icon(name, 21) +
    '</span><div>' + esc(label) + '</div><strong>' + esc(value) + '</strong></article>').join('') +
    '</div><div class="subhead"><h2>أحدث الطلبات</h2>' + button('كل الطلبات', 'all-orders', 'arrow-left') + '</div>' +
    ordersTable(data.orders.slice(0, 5));
}

function ordersTable(rows) {
  return table(['الطلب', 'العميل', 'المنطقة', 'الإجمالي', 'الحالة', ''], rows.map((row) => [
    '<bdi>' + esc(row.id.slice(0, 8)) + '</bdi><br><small>' + esc(date(row.created_at)) + '</small>',
    esc(row.name), esc(row.zone), egp(row.subtotal + (row.delivery ?? 0)),
    '<span class="pill pill-' + row.status + '">' + statusLabels[row.status] + '</span>',
    button('عرض', 'order', 'eye', row.id)
  ]), 'مفيش طلبات لسه.');
}
function viewOrders() {
  return ordersTable(data.orders) + (data.next ? '<div class="load-more">' + button('عرض طلبات أقدم', 'more-orders', 'chevron-down') + '</div>' : '');
}
function viewProducts() {
  return table(['المنتج', 'القسم', 'السعر', 'المخزون', 'الحالة', ''], data.products.map((row) => [
    '<div class="table-product">' + (row.image_version ? '<img alt="" loading="lazy" src="/api/admin/images/' + row.id + '/' + row.image_version + '">' : icon('package', 21)) +
    '<b>' + esc(row.name) + '</b></div>', esc(row.category), egp(row.price), digits(row.stock) + ' ' + esc(row.unit),
    '<span class="pill">' + (row.active ? 'ظاهر' : 'مخفي') + '</span>', button('تعديل', 'product', 'edit', row.id)
  ]), 'مفيش منتجات لسه. أضف أول منتج للمعرض.');
}
function viewCategories() {
  return table(['القسم', 'المنتجات', 'الحالة', ''], data.categories.map((row) => [
    '<div class="table-product">' + icon(row.icon, 21) + '<b>' + esc(row.name) + '</b></div>',
    digits(data.products.filter((product) => product.category_id === row.id).length),
    '<span class="pill">' + (row.active ? 'ظاهر' : 'مخفي') + '</span>',
    button('تعديل', 'category', 'edit', row.id)
  ]), 'مفيش أقسام لسه.');
}
function viewZones() {
  return table(['المنطقة داخل القليوبية', 'الرسوم', 'الحالة', ''], data.zones.map((row) => [
    esc(row.name), row.fee == null ? 'عند التأكيد' : egp(row.fee),
    '<span class="pill">' + (row.active ? 'متاح' : 'موقوف') + '</span>',
    button('تعديل', 'zone', 'edit', row.key)
  ]), 'مفيش مناطق توصيل.');
}
function viewSettings() {
  const row = data.settings;
  return '<div class="settings-grid"><section class="admin-panel"><h2>بيانات المتجر</h2><form id="settings-form" class="form-stack">' +
    input('name', 'اسم المعرض', row.name, 'required minlength="2" maxlength="60"') + input('headline', 'العنوان الرئيسي', row.headline, 'required minlength="3" maxlength="100"') +
    textarea('description', 'وصف المعرض', row.description, 'required minlength="3" maxlength="300"') +
    input('phone', 'موبايل المعرض', row.phone, 'type="tel" maxlength="25" dir="ltr"') +
    input('address', 'عنوان المعرض', row.address, 'maxlength="200"') +
    check('accepting', 'استقبال الطلبات', row.accepting) + submit() + '</form></section>' +
    '<section class="admin-panel"><h2>كلمة المرور</h2><p class="subtle">استخدم ١٢ حرف على الأقل.</p><form id="password-form" class="form-stack">' +
    input('current', 'كلمة المرور الحالية', '', 'type="password" required autocomplete="current-password" maxlength="128"') +
    input('next', 'كلمة المرور الجديدة', '', 'type="password" required autocomplete="new-password" minlength="12" maxlength="128"') +
    submit('تغيير كلمة المرور') + '</form></section></div>';
}

function renderView() {
  for (const node of $$('#dashboard-nav button')) {
    if (node.dataset.view === view) node.setAttribute('aria-current', 'page');
    else node.removeAttribute('aria-current');
  }
  let action = '';
  if (view === 'products') action = button('إضافة منتج', 'product', 'plus', '', 'primary');
  if (view === 'categories') action = button('إضافة قسم', 'category', 'plus', '', 'primary');
  if (view === 'orders') action = button('تحديث الطلبات', 'refresh', 'clipboard');
  const renderers = { overview: viewOverview, orders: viewOrders, categories: viewCategories, zones: viewZones, products: viewProducts, settings: viewSettings };
  $('#view-content').innerHTML = '<div class="admin-heading"><h1>' + views[view] + '</h1>' + action + '</div>' + renderers[view]();
}

function showEditor(title, fields, handler, submitLabel) {
  $('#editor-title').textContent = title;
  editorContent.innerHTML = handler ? '<form class="form-stack">' + fields + submit(submitLabel) + '</form>' : fields;
  overlayHandler = handler;
  editor.showModal();
}

async function compress(file) {
  if (!file.type.startsWith('image/') || file.size > 15000000) throw new Error('اختار صورة بحجم أقل من ١٥ ميجابايت.');
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 960 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const encoded = canvas.toDataURL('image/webp', .74);
  if (!encoded.startsWith('data:image/webp;base64,') || encoded.length > 680000) throw new Error('حجم الصورة بعد الضغط كبير. اختار صورة أصغر.');
  return encoded.split(',')[1];
}

function editProduct(id) {
  if (!data.categories.length) { toast('أضف قسم الأول.'); return; }
  const row = data.products.find((item) => item.id === Number(id)) ?? {};
  const image = row.image_version ? '<img class="edit-photo" alt="صورة المنتج الحالية" src="/api/admin/images/' + row.id + '/' + row.image_version +
    '">' + check('removeImage', 'إزالة الصورة الحالية', false) : '';
  showEditor(id ? 'تعديل المنتج' : 'إضافة منتج', input('name', 'اسم المنتج', row.name, 'required minlength="2" maxlength="120"') +
    select('category_id', 'القسم', data.categories.map((item) => [item.id, item.name]), row.category_id) +
    textarea('description', 'الوصف', row.description, 'maxlength="600"') +
    '<div class="form-columns">' + input('price', 'السعر بالجنيه', unitPrice(row.price), 'type="number" min="0.01" max="500000" step=".01" required') +
    input('stock', 'الكمية بالمخزون', row.stock ?? 0, 'type="number" min="0" max="1000000" step="1" required') + '</div>' +
    input('unit', 'وحدة البيع', row.unit, 'required maxlength="50"') + '<label>صورة المنتج<input name="image" type="file" accept="image/*"></label>' +
    image + check('active', 'إظهار المنتج في المتجر', row.active ?? true), async (form) => {
      const values = formValues(form);
      const body = { ...values, category_id: Number(values.category_id), price: parsePrice(values.price), stock: Number(values.stock), active: Boolean(values.active) };
      if (id) body.previousStock = row.stock;
      delete body.image;
      if (values.image?.size) body.image = await compress(values.image);
      else if (values.removeImage) body.image = null;
      await api('admin/products' + (id ? '/' + id : ''), { method: id ? 'PUT' : 'POST', body });
    });
}

function editCategory(id) {
  const row = data.categories.find((item) => item.id === Number(id)) ?? {};
  showEditor(id ? 'تعديل القسم' : 'إضافة قسم', input('name', 'اسم القسم', row.name, 'required minlength="2" maxlength="80"') +
    select('icon', 'الأيقونة', Object.entries(categoryIcons), row.icon ?? 'package') +
    check('active', 'إظهار القسم في المتجر', row.active ?? true) +
    (row.id && !data.products.some((product) => product.category_id === row.id) ? button('حذف القسم', 'delete-category', 'archive', row.id) : ''),
  async (form) => {
    const body = formValues(form);
    body.active = Boolean(body.active);
    await api('admin/categories' + (id ? '/' + id : ''), { method: id ? 'PUT' : 'POST', body });
  });
}

function editZone(key) {
  const row = data.zones.find((item) => item.key === key);
  showEditor(row.name, input('fee', 'رسوم التوصيل بالجنيه', unitPrice(row.fee), 'type="number" min="0" max="10000" step=".01"') +
    '<p class="subtle">سيب الرسوم فاضية عشان تتحدد عند تأكيد الطلب. اكتب صفر لو التوصيل مجاني.</p>' +
    check('active', 'تفعيل التوصيل للمنطقة دي', row.active), async (form) => {
    const body = formValues(form);
    await api('admin/zones/' + key, { method: 'PUT', body: { fee: body.fee === '' ? null : parsePrice(body.fee), active: Boolean(body.active) } });
  });
}

function openOrder(id) {
  const row = data.orders.find((item) => item.id === id);
  if (!row) return;
  const statusOptions = transitions[row.status];
  const details = '<dl class="order-details"><dt>رقم الطلب</dt><dd><bdi>' + esc(row.id) +
    '</bdi></dd><dt>العميل</dt><dd>' + esc(row.name) + '</dd><dt>الموبايل</dt><dd><a href="tel:' + esc(row.phone) + '"><bdi>' +
    esc(row.phone) + '</bdi></a></dd><dt>المنطقة</dt><dd>' + esc(row.zone) + '</dd><dt>العنوان</dt><dd>' + esc(row.address) +
    '</dd><dt>الملاحظات</dt><dd>' + esc(row.notes || '—') + '</dd><dt>الحالة</dt><dd>' + statusLabels[row.status] +
    '</dd><dt>التوصيل</dt><dd>' + (row.delivery == null ? 'الرسوم عند التأكيد' : egp(row.delivery)) + '</dd></dl>' +
    table(['الصنف','الكمية','الإجمالي'], row.items.map((item) => [esc(item.name), digits(item.qty), egp(item.qty * item.price)]), '') +
    '<p class="checkout-total">إجمالي المنتجات ' + egp(row.subtotal) + '</p>';
  showEditor('تفاصيل الطلب', details + (statusOptions.length ?
    select('status', 'تحديث حالة الطلب', [['', 'اختار حالة'], ...statusOptions.map((status) => [status, statusLabels[status]])], '') : ''),
  statusOptions.length ? async (form) => {
    const { status } = formValues(form);
    await api('admin/orders/' + id, { method:'PUT', body:{ status } });
  } : null);
}

async function action(name, id) {
  if (busy) return;
  if (name === 'retry') { await start(); return; }
  if (name === 'all-orders') { view = 'orders'; renderView(); return; }
  if (name === 'product') { editProduct(id); return; }
  if (name === 'category') { editCategory(id); return; }
  if (name === 'zone') { editZone(id); return; }
  if (name === 'order') { openOrder(id); return; }
  busy = true;
  try {
    if (name === 'refresh') await refresh();
    if (name === 'more-orders' && data.next) {
      const next = await api('admin/data?before=' + data.next);
      data.orders.push(...next.orders);
      data.next = next.next;
      renderView();
    }
    if (name === 'delete-category') {
      if (!confirm('متأكد إنك عايز تحذف القسم؟')) return;
      await api('admin/categories/' + id, { method:'DELETE', body:{} });
      editor.close();
      await refresh();
      toast('اتحذف القسم.');
    }
  } catch (error) { toast(error.message); }
  finally { busy = false; }
}

document.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-action]');
  if (btn) action(btn.dataset.action, btn.dataset.id);
});
$('#dashboard-nav').addEventListener('click', (event) => {
  const btn = event.target.closest('[data-view]');
  if (!btn || busy) return;
  view = btn.dataset.view;
  renderView();
});
$('#close-editor').onclick = () => { if (!busy) editor.close(); };
editor.addEventListener('cancel', (event) => { if (busy) event.preventDefault(); });
$('#logout').onclick = async () => {
  if (busy) return;
  try {
    await api('admin/logout', { method:'POST', body:{} });
    window.location.replace('/');
  }
  catch (error) { toast(error.message); }
};
document.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy) return;
  const form = event.target;
  const values = formValues(form);
  const submitButton = $('button[type=submit]', form);
  const message = $('.form-error', form);
  message.hidden = true;
  submitButton.disabled = true;
  busy = true;
  let saved = false;
  try {
    if (form.id === 'access-form') {
      if (admin?.must_change) {
        await api('admin/password', { method:'PUT', body:values });
        await start();
      } else {
        ({ admin } = await api('admin/login', { method:'POST', body:values }));
        await start();
      }
      return;
    }
    if (form.id === 'settings-form') {
      values.accepting = Boolean(values.accepting);
      await api('admin/settings', { method:'PUT', body:values });
    }
    if (form.id === 'password-form') await api('admin/password', { method:'PUT', body:values });
    if (editor.contains(form)) await overlayHandler(form);
    saved = true;
    if (editor.open) editor.close();
    await refresh();
    toast('تم الحفظ.');
  } catch (error) {
    if (saved) toast('تم الحفظ، وتعذّر تحديث العرض. جرّب تحديث الصفحة.');
    else formError(form, error);
  }
  finally {
    busy = false;
    submitButton.disabled = false;
  }
});
await start();
