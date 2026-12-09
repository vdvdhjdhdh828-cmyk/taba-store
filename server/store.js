import { randomUUID } from 'node:crypto';
import { field, hash, integer, phone, problem, uuid } from './validation.js';

const activeProducts = `
  FROM taba.products p JOIN taba.categories c ON c.id = p.category_id
  WHERE p.active AND c.active`;

export function installStore(app, db, limitOrder) {
  app.get('/api/health', async (req, res) => {
    await db.query('SELECT id FROM taba.settings WHERE id');
    res.json({ status: 'ok', database: 'connected' });
  });

  app.get('/api/catalog', async (req, res) => {
    const [settings, categories, products, zones] = await Promise.all([
      db.query('SELECT name, headline, description, phone, address, accepting FROM taba.settings WHERE id'),
      db.query('SELECT id, name, icon FROM taba.categories WHERE active ORDER BY id'),
      db.query('SELECT p.id,p.category_id,p.name,p.description,p.price,p.stock,p.unit,p.image_version,c.name AS category ' + activeProducts + ' ORDER BY p.id DESC'),
      db.query('SELECT key,name,fee FROM taba.zones WHERE active ORDER BY name')
    ]);
    res.json({ settings: settings.rows[0], categories: categories.rows, products: products.rows, zones: zones.rows });
  });

  app.get('/api/images/:id/:version', async (req, res) => {
    const id = integer(Number(req.params.id), 'المنتج', 2147483647, 1);
    if (!uuid(req.params.version)) throw problem(404, 'الصورة مش موجودة.');
    const { rows: [product] } = await db.query('SELECT p.image ' + activeProducts + ' AND p.id = $1 AND p.image_version = $2', [id, req.params.version]);
    if (!product?.image) throw problem(404, 'الصورة مش موجودة.');
    res.set('Cache-Control', 'public, max-age=300').type('image/webp').send(Buffer.from(product.image));
  });

  app.post('/api/orders', async (req, res) => {
    await limitOrder(req);
    const input = req.body ?? {};
    if (!uuid(input.requestId)) throw problem(400, 'حدّث الصفحة وحاول تاني.');
    const name = field(input.name, 'الاسم', 100, 2);
    const mobile = phone(input.phone);
    const zone = field(input.zone, 'منطقة التوصيل', 40, 1);
    const address = field(input.address, 'العنوان', 300, 8);
    const notes = field(input.notes, 'الملاحظات', 500);
    const expectedDelivery = input.expectedDelivery === null ? null : integer(input.expectedDelivery, 'رسوم التوصيل', 1000000);
    if (!Array.isArray(input.items) || !input.items.length || input.items.length > 30) {
      throw problem(400, 'ضيف المنتجات للسلة الأول. الحد الأقصى ٣٠ صنف في الطلب.');
    }
    const items = input.items.map((item) => ({
      id: integer(item?.id, 'المنتج', 2147483647, 1),
      qty: integer(item?.qty, 'الكمية', 99, 1),
      price: integer(item?.price, 'السعر', 50000000, 1)
    })).sort((a, b) => a.id - b.id);
    if (new Set(items.map((item) => item.id)).size !== items.length) throw problem(400, 'فيه أصناف مكررة في الطلب.');
    const stamp = hash(JSON.stringify({ name, mobile, zone, address, notes, items, expectedDelivery }));
    const result = await db.transaction(async (tx) => {
      await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [input.requestId]);
      const { rows: [prior] } = await tx.query('SELECT id, request_hash, subtotal, delivery FROM taba.orders WHERE request_id = $1', [input.requestId]);
      if (prior) {
        if (prior.request_hash !== stamp) throw problem(409, 'الطلب اتغير. راجع السلة وحاول تاني.');
        return { id: prior.id, subtotal: prior.subtotal, delivery: prior.delivery };
      }
      const { rows: [settings] } = await tx.query('SELECT accepting FROM taba.settings WHERE id FOR SHARE');
      if (!settings?.accepting) throw problem(409, 'المعرض موقف استقبال الطلبات مؤقتًا.');
      const { rows: [delivery] } = await tx.query('SELECT name, fee FROM taba.zones WHERE key = $1 AND active FOR SHARE', [zone]);
      if (!delivery) throw problem(400, 'التوصيل للمناطق المتاحة داخل محافظة القليوبية فقط.');
      if (expectedDelivery !== delivery.fee) throw problem(409, 'رسوم التوصيل اتغيرت. راجع الإجمالي قبل التأكيد.');
      const { rows } = await tx.query(`SELECT p.id,p.name,p.price,p.stock,p.unit ${activeProducts}
        AND p.id = ANY($1::int[]) ORDER BY p.id FOR UPDATE OF p FOR SHARE OF c`, [items.map((item) => item.id)]);
      const catalog = new Map(rows.map((product) => [product.id, product]));
      let subtotal = 0;
      const snapshots = [];
      for (const item of items) {
        const product = catalog.get(item.id);
        if (!product || product.stock < item.qty) throw problem(409, 'كمية بعض الأصناف اتغيرت. راجع السلة وحاول تاني.');
        if (product.price !== item.price) throw problem(409, 'سعر أحد الأصناف اتغير. راجع السعر الجديد قبل التأكيد.');
        subtotal += product.price * item.qty;
        snapshots.push({ id: item.id, qty: item.qty, price: product.price, name: product.name, unit: product.unit });
        await tx.query('UPDATE taba.products SET stock = stock - $1 WHERE id = $2', [item.qty, item.id]);
      }
      if (subtotal > 2000000000) throw problem(400, 'إجمالي الطلب أكبر من الحد المسموح.');
      const id = randomUUID();
      await tx.query(`INSERT INTO taba.orders
        (id, request_id, request_hash, name, phone, zone, address, notes, items, subtotal, delivery)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [id, input.requestId, stamp, name, mobile, delivery.name, address, notes, JSON.stringify(snapshots), subtotal, delivery.fee]);
      return { id, subtotal, delivery: delivery.fee };
    });
    res.status(201).json(result);
  });
}
