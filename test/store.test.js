import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { randomUUID, scryptSync } from 'node:crypto';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from '../app.js';

test('authenticated catalog and delivery workflow against an empty PostgreSQL database', async (t) => {
  const db = new PGlite();
  await db.exec(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'));
  t.after(() => db.close());
  const app = createApp(db, { ADMIN_INITIAL_PASSWORD: 'temporary-test-only' });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port;
  let cookie = '';
  async function request(path, method = 'GET', data, extraHeaders = {}) {
    const headers = { origin, 'content-type': 'application/json', cookie, ...extraHeaders };
    const response = await fetch(origin + '/api/' + path, { method, headers, body: JSON.stringify(data) });
    const session = response.headers.get('set-cookie');
    if (session) cookie = session.split(';')[0];
    return { status: response.status, body: await response.json(), session };
  }

  assert.equal((await fetch(origin)).status, 200);
  for (const path of ['/admin', '/admin.html', '/admin/panel']) {
    const response = await fetch(origin + path, { redirect: 'manual' });
    assert.equal(response.status, 302, path);
    assert.equal(response.headers.get('location'), '/');
  }
  assert.equal((await request('health')).body.database, 'connected');
  const first = await request('catalog');
  assert.deepEqual(first.body.products, []);
  assert.equal(first.body.categories.length, 3);
  assert.equal((await request('admin/data')).status, 401);
  assert.equal((await request('admin-entry', 'POST', {}, { origin: 'https://other.invalid' })).status, 403);
  assert.equal((await request('admin/login', 'POST', {})).status, 403);
  const entry = await request('admin-entry', 'POST', {});
  assert.equal(entry.body.path, '/admin/panel');
  assert.match(entry.session, /HttpOnly/);
  const panel = await fetch(origin + entry.body.path, { headers: { cookie }, redirect: 'manual' });
  assert.equal(panel.status, 200);
  assert.match(await panel.text(), /لوحة إدارة طابا/);
  assert.equal((await fetch(origin + '/admin', { headers: { cookie }, redirect: 'manual' })).status, 302);
  const login = await request('admin/login', 'POST', { username: 'طابا', password: 'temporary-test-only' });
  assert.equal(login.body.admin.must_change, true);
  assert.match(login.session, /HttpOnly/);
  assert.equal((await request('admin/data')).status, 403);
  const initialCookie = cookie;
  assert.equal((await request('admin/password', 'PUT', { current: 'temporary-test-only', next: 'new-test-password-long' })).status, 200);
  assert.equal((await request('admin/data', 'GET', undefined, { cookie: initialCookie })).status, 401);
  assert.equal((await request('admin/data')).body.orders.length, 0);
  assert.equal((await fetch(origin + '/admin/panel', { headers: { cookie }, redirect: 'manual' })).status, 200);

  const image = (await readFile(new URL('../public/assets/hero.webp', import.meta.url))).toString('base64');
  const record = await request('admin/products', 'POST', {
    category_id: first.body.categories[0].id, name: 'اختبار معزول', description: '', price: 1250, stock: 4, unit: 'عبوة', active: true, image
  });
  assert.equal(record.status, 200);
  const id = record.body.id;
  const listed = (await request('catalog')).body.products[0];
  assert.equal(listed.stock, 4);
  assert.equal((await fetch(origin + '/api/images/' + id + '/' + listed.image_version)).headers.get('content-type'), 'image/webp');
  assert.equal((await request('admin/zones/banha', 'PUT', { active: true, fee: 1500 })).status, 200);

  const order = {
    requestId: randomUUID(), name: 'اختبار', phone: '٠١٠١٢٣٤٥٦٧٨', zone: 'banha', address: 'عنوان لاختبار منفصل',
    notes: '', expectedDelivery: 1500, items: [{ id, qty: 2, price: 1250 }]
  };
  assert.equal((await request('orders', 'POST', { ...order, zone:'cairo' })).status, 400);
  assert.equal((await request('orders', 'POST', { ...order, items:[{ id, qty:2, price:1 }] })).status, 409);
  assert.equal((await request('orders', 'POST', { ...order, expectedDelivery:0 })).status, 409);
  const created = await request('orders','POST',order);
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.subtotal, 2500);
  assert.equal(created.body.delivery, 1500);
  assert.equal((await request('orders','POST',order)).body.id, created.body.id);
  assert.equal((await request('orders','POST',{ ...order, name:'تغيير' })).status, 409);
  assert.equal((await request('catalog')).body.products[0].stock, 2);
  assert.equal((await request('admin/products/' + id, 'PUT', {
    category_id: first.body.categories[0].id, name:'اختبار معزول', description:'', price:1250, stock:4, previousStock:4, unit:'عبوة', active:true
  })).status, 409);
  assert.equal((await request('orders','POST',{ ...order, requestId:randomUUID(),items:[{ id, qty:3, price:1250 }] })).status, 409);
  assert.equal((await request('admin/orders/' + created.body.id, 'PUT', { status: 'delivered' })).status, 409);
  assert.equal((await request('admin/orders/' + created.body.id, 'PUT', { status: 'cancelled' })).status, 200);
  assert.equal((await request('admin/orders/' + created.body.id, 'PUT', { status: 'cancelled' })).status, 200);
  assert.equal((await request('catalog')).body.products[0].stock, 4);
  const concurrentOrders = await Promise.all([
    request('orders', 'POST', { ...order, requestId:randomUUID(), items:[{ id, qty:3, price:1250 }] }),
    request('orders', 'POST', { ...order, requestId:randomUUID(), items:[{ id, qty:3, price:1250 }] })
  ]);
  assert.deepEqual(concurrentOrders.map(({status}) => status).sort(), [201,409]);
  assert.equal((await request('catalog')).body.products[0].stock, 1);
  assert.equal((await request('admin/products/' + id,'DELETE',{})).status, 200);
  assert.deepEqual((await request('catalog')).body.products, []);
  const activeCookie = cookie;
  assert.equal((await request('admin/logout', 'POST', {})).status, 200);
  assert.equal((await fetch(origin + '/admin/panel', { headers: { cookie: activeCookie }, redirect: 'manual' })).status, 302);
});

test('production admin setup works without a code and requires a private temporary password', async () => {
  const db = new PGlite();
  await db.exec(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'));

  async function withProduction(initialPassword, check) {
    const app = createApp(db, { NODE_ENV: 'production', ADMIN_INITIAL_PASSWORD: initialPassword });
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    async function request(path, method, data, cookie = '') {
      const response = await fetch(origin + '/api/' + path, {
        method,
        headers: { origin, 'content-type': 'application/json', cookie },
        body: JSON.stringify(data)
      });
      return {
        status: response.status,
        body: await response.json(),
        cookie: response.headers.get('set-cookie')?.split(';')[0]
      };
    }
    try {
      const entry = await request('admin-entry', 'POST', {});
      assert.equal(entry.status, 200);
      await check(request, entry.cookie);
    } finally {
      await new Promise(resolve => server.close(resolve));
    }
  }

  const credentials = (password) => ({ username: 'طابا', password });
  const temporary = 'private-bootstrap-passphrase';
  const chosen = 'replacement-private-passphrase';
  try {
    await withProduction('2012', async (request, entry) => {
      assert.equal((await request('admin/login', 'POST', credentials('2012'), entry)).status, 401);
    });
    const { rows } = await db.query('SELECT * FROM taba.admin');
    assert.equal(rows.length, 0);

    await withProduction(temporary, async (request, entry) => {
      const first = await request('admin/login', 'POST', credentials(temporary), entry);
      assert.equal(first.status, 200);
      assert.equal(first.body.admin.must_change, true);
      assert.equal((await request('admin/data', 'GET', undefined, first.cookie)).status, 403);
      const changed = await request('admin/password', 'PUT', { current: temporary, next: chosen }, first.cookie);
      assert.equal(changed.status, 200);
      const nextEntry = await request('admin-entry', 'POST', {});
      assert.equal(nextEntry.status, 200);
      assert.equal((await request('admin/login', 'POST', credentials(temporary), nextEntry.cookie)).status, 401);
      const login = await request('admin/login', 'POST', credentials(chosen), nextEntry.cookie);
      assert.equal(login.status, 200);
      assert.equal(login.body.admin.must_change, false);
      assert.equal((await request('admin/data', 'GET', undefined, login.cookie)).status, 200);
    });

    const legacySalt = 'old-admin-fixture';
    const legacyHash = legacySalt + ':' + scryptSync('2012', legacySalt, 64).toString('hex');
    await db.query('UPDATE taba.admin SET password = $1, must_change = true WHERE id', [legacyHash]);
    await withProduction(temporary, async (request, entry) => {
      assert.equal((await request('admin/login', 'POST', credentials('2012'), entry)).status, 401);
      const resumed = await request('admin/login', 'POST', credentials(temporary), entry);
      assert.equal(resumed.status, 200);
      assert.equal(resumed.body.admin.must_change, true);
      assert.equal((await request('admin/password', 'PUT', { current: temporary, next: chosen }, resumed.cookie)).status, 200);
    });
  } finally {
    await db.close();
  }
});
