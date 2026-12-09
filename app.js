import express from 'express';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { postgres } from './server/db.js';
import { installAuth } from './server/auth.js';
import { installStore } from './server/store.js';
import { installStoreInfo } from './server/info.js';
import { installAdmin } from './server/admin.js';
import { problem } from './server/validation.js';

const publicPath = fileURLToPath(new URL('./public', import.meta.url));
const storefront = readFileSync(new URL('./public/index.html', import.meta.url), 'utf8');
const adminPage = readFileSync(new URL('./server/admin.html', import.meta.url), 'utf8');
const unavailable = {
  async query() { throw problem(503, 'اتصال قاعدة البيانات غير متاح مؤقتًا.'); }
};

export function createApp(db = unavailable, env = process.env) {
  const app = express();
  app.disable('x-powered-by');
  if (env.VERCEL) app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; form-action 'self'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
    });
    next();
  });
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!['GET','HEAD','OPTIONS'].includes(req.method)) {
      let origin;
      try { origin = new URL(req.get('origin')); } catch {}
      if (!origin || origin.host !== req.get('host') || env.VERCEL && origin.protocol !== 'https:') {
        throw problem(403, 'الطلب غير مسموح.');
      }
      if (!req.is('application/json')) throw problem(415, 'صيغة الطلب غير مدعومة.');
    }
    next();
  });
  app.use('/api', express.json({ limit: '720kb' }));
  const { limitOrder, canOpenPanel } = installAuth(app, db, env);
  installStore(app, db, limitOrder);
  installAdmin(app, db);
  app.use('/api', (req, res) => res.status(404).json({ message: 'الصفحة مش موجودة.' }));
  app.get('/', (req, res) => res.type('html').send(storefront));
  installStoreInfo(app, db);
  app.get(['/admin', '/admin.html'], (req, res) => {
    res.set('Cache-Control', 'no-store').redirect('/');
  });
  app.get('/admin/panel', async (req, res) => {
    res.set({ 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' });
    if (!await canOpenPanel(req)) return res.redirect('/');
    res.type('html').send(adminPage);
  });
  app.use(express.static(publicPath, { maxAge: '5m' }));
  app.use((req, res) => res.status(404).type('text').send('الصفحة مش موجودة.'));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.code === '23505') return res.status(409).json({ message: 'الاسم موجود بالفعل.' });
    if (error.code === '23503') return res.status(409).json({ message: 'راجع القسم المختار أو انقل المنتجات منه قبل حذفه.' });
    if (error.type === 'entity.too.large') return res.status(413).json({ message: 'حجم الطلب أو الصورة أكبر من المسموح.' });
    if (error.type === 'entity.parse.failed') return res.status(400).json({ message: 'صيغة الطلب غير صالحة.' });
    if (!error.status || error.status >= 500) console.error('Request failed', req.method, req.path, error.code ?? error.name);
    res.status(error.status ?? 500).json({ message: error.status ? error.message : 'حدث خطأ مؤقت. جرّب مرة تانية.' });
  });
  return app;
}

export default createApp(process.env.DATABASE_URL ? postgres(process.env.DATABASE_URL) : undefined);
