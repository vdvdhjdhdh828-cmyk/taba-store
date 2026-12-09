import { randomUUID } from 'node:crypto';
import { enabled, field, imageBytes, integer, phone, problem, uuid } from './validation.js';

const icons = ['spray-can', 'layers', 'package-open', 'package', 'shopping-basket'];
const transitions = {
  new: ['confirmed','cancelled'],
  confirmed: ['out','cancelled'],
  out: ['delivered','cancelled'],
  delivered: [],
  cancelled: []
};
const numberId = (value) => integer(Number(value), 'المعرّف', 2147483647, 1);

function updated(result) {
  if (!result.rows.length) throw problem(404, 'العنصر مش موجود.');
  return result.rows[0];
}

export function installAdmin(app, db) {
  app.get('/api/admin/data', async (req, res) => {
    const cursor = req.query.before;
    if (cursor !== undefined && !uuid(cursor)) throw problem(400, 'الصفحة غير صالحة.');
    const [settings, categories, products, zones, orders, stats] = await Promise.all([
      db.query('SELECT * FROM taba.settings WHERE id'),
      db.query('SELECT * FROM taba.categories ORDER BY id'),
      db.query('SELECT p.id,p.category_id,p.name,p.description,p.price,p.stock,p.unit,p.active,p.image_version,c.name AS category FROM taba.products p JOIN taba.categories c ON p.category_id=c.id ORDER BY p.id DESC'),
      db.query('SELECT * FROM taba.zones ORDER BY name'),
      db.query(`SELECT id,name,phone,zone,address,notes,items,subtotal,delivery,status,created_at
        FROM taba.orders WHERE $1::uuid IS NULL OR (created_at,id) < (SELECT created_at,id FROM taba.orders WHERE id=$1)
        ORDER BY created_at DESC,id DESC LIMIT 51`, [cursor ?? null]),
      db.query(`SELECT count(*)::int AS orders, count(*) FILTER (WHERE status='new')::int AS pending,
        COALESCE(sum(subtotal + COALESCE(delivery,0)) FILTER (WHERE status='delivered'),0)::text AS revenue FROM taba.orders`)
    ]);
    const page = orders.rows.slice(0, 50);
    res.json({
      settings: settings.rows[0], categories: categories.rows, products: products.rows, zones: zones.rows,
      orders: page, next: orders.rows.length > page.length ? page.at(-1).id : null, stats: stats.rows[0]
    });
  });

  app.get('/api/admin/images/:id/:version', async (req, res) => {
    if (!uuid(req.params.version)) throw problem(404, 'الصورة مش موجودة.');
    const { rows: [row] } = await db.query('SELECT image FROM taba.products WHERE id=$1 AND image_version=$2',
      [numberId(req.params.id), req.params.version]);
    if (!row?.image) throw problem(404, 'الصورة مش موجودة.');
    res.type('image/webp').send(Buffer.from(row.image));
  });

  const category = async (req, res) => {
    const body = req.body ?? {};
    const name = field(body.name, 'اسم القسم', 80, 2);
    if (!icons.includes(body.icon)) throw problem(400, 'اختار أيقونة للقسم.');
    const values = [name, body.icon, enabled(body.active)];
    const result = req.params.id
      ? await db.query('UPDATE taba.categories SET name=$1,icon=$2,active=$3 WHERE id=$4 RETURNING id', [...values, numberId(req.params.id)])
      : await db.query('INSERT INTO taba.categories (name,icon,active) VALUES ($1,$2,$3) RETURNING id', values);
    res.json(updated(result));
  };
  app.post('/api/admin/categories', category);
  app.put('/api/admin/categories/:id', category);
  app.delete('/api/admin/categories/:id', async (req, res) => {
    const id = numberId(req.params.id);
    res.json(updated(await db.query('DELETE FROM taba.categories WHERE id=$1 RETURNING id', [id])));
  });

  const product = async (req, res) => {
    const body = req.body ?? {};
    const changesImage = Object.hasOwn(body, 'image');
    const image = changesImage ? imageBytes(body.image) : null;
    const values = [
      integer(body.category_id, 'القسم', 2147483647, 1),
      field(body.name, 'اسم المنتج', 120, 2), field(body.description, 'الوصف', 600),
      integer(body.price, 'السعر', 50000000, 1), integer(body.stock, 'المخزون', 1000000),
      field(body.unit, 'وحدة البيع', 50, 1), enabled(body.active), image, image ? randomUUID() : null
    ];
    const result = req.params.id
      ? await db.query(`UPDATE taba.products SET category_id=$1,name=$2,description=$3,price=$4,stock=$5,unit=$6,active=$7,
          image=CASE WHEN $10 THEN $8 ELSE image END,image_version=CASE WHEN $10 THEN $9 ELSE image_version END
          WHERE id=$11 AND stock=$12 RETURNING id`, [...values, changesImage, numberId(req.params.id), integer(body.previousStock, 'المخزون السابق', 1000000)])
      : await db.query(`INSERT INTO taba.products (category_id,name,description,price,stock,unit,active,image,image_version)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`, values);
    if (req.params.id && !result.rows.length) throw problem(409, 'المخزون اتحدث أثناء التعديل. حدّث الصفحة وراجع الكمية قبل الحفظ.');
    res.json(updated(result));
  };
  app.post('/api/admin/products', product);
  app.put('/api/admin/products/:id', product);
  app.delete('/api/admin/products/:id', async (req, res) => {
    res.json(updated(await db.query('UPDATE taba.products SET active=false WHERE id=$1 RETURNING id', [numberId(req.params.id)])));
  });

  app.put('/api/admin/zones/:key', async (req, res) => {
    const body = req.body ?? {};
    const fee = body.fee === null ? null : integer(body.fee, 'رسوم التوصيل', 1000000);
    const key = field(req.params.key, 'المنطقة', 40, 1);
    const result = await db.query('UPDATE taba.zones SET fee=$1,active=$2 WHERE key=$3 RETURNING key', [fee, enabled(body.active), key]);
    res.json(updated(result));
  });
  app.put('/api/admin/settings', async (req, res) => {
    const body = req.body ?? {};
    const values = [field(body.name, 'اسم المعرض', 60, 2), field(body.headline, 'عنوان الواجهة', 100, 3),
      field(body.description, 'وصف المعرض', 300, 3), phone(body.phone, true), field(body.address, 'عنوان المعرض', 200),
      enabled(body.accepting)];
    await db.query('UPDATE taba.settings SET name=$1,headline=$2,description=$3,phone=$4,address=$5,accepting=$6 WHERE id', values);
    res.json({ ok: true });
  });

  app.put('/api/admin/orders/:id', async (req, res) => {
    const id = req.params.id;
    const status = req.body?.status;
    if (!uuid(id) || !Object.hasOwn(transitions, status)) throw problem(400, 'الطلب أو الحالة مش صالحين.');
    await db.transaction(async (tx) => {
      const order = updated(await tx.query('SELECT status, items FROM taba.orders WHERE id=$1 FOR UPDATE', [id]));
      if (order.status === status) return;
      if (!transitions[order.status].includes(status)) throw problem(409, 'تغيير حالة الطلب بالطريقة دي مش متاح.');
      if (status === 'cancelled') {
        for (const item of [...order.items].sort((a, b) => a.id - b.id)) {
          await tx.query('UPDATE taba.products SET stock=stock+$1 WHERE id=$2', [item.qty, item.id]);
        }
      }
      await tx.query('UPDATE taba.orders SET status=$1 WHERE id=$2', [status, id]);
    });
    res.json({ ok: true });
  });
}
