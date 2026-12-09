import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { field, hash, problem } from './validation.js';

const derive = promisify(scrypt);
const maxAge = 8 * 60 * 60 * 1000;
const entryAge = 10 * 60 * 1000;
const minProductionInitialPassword = 15;

async function passwordHash(value) {
  const salt = randomBytes(16).toString('hex');
  const key = await derive(value, salt, 64);
  return `${salt}:${key.toString('hex')}`;
}

async function matches(value, encoded) {
  const [salt, key] = (encoded ?? 'not-a-user:' + '00'.repeat(64)).split(':');
  return timingSafeEqual(await derive(value, salt, 64), Buffer.from(key, 'hex'));
}

function secretEqual(value, expected) {
  return timingSafeEqual(Buffer.from(hash(value)), Buffer.from(hash(expected)));
}

async function limit(db, identity, count, minutes) {
  const { rows: [row] } = await db.query(`
    INSERT INTO taba.limits (identity, window_end, count) VALUES ($1, now() + $3 * interval '1 minute', 1)
    ON CONFLICT (identity) DO UPDATE SET
      count = CASE WHEN taba.limits.window_end <= now() THEN 1 ELSE LEAST(taba.limits.count + 1, $2 + 1) END,
      window_end = CASE WHEN taba.limits.window_end <= now() THEN EXCLUDED.window_end ELSE taba.limits.window_end END
    RETURNING count`, [identity, count, minutes]);
  if (row.count > count) throw problem(429, 'محاولات كتير. جرّب بعد شوية.');
}

export function installAuth(app, db, env) {
  const production = Boolean(env.VERCEL || env.NODE_ENV === 'production');
  const cookie = production ? '__Host-taba-session' : 'taba-session';
  const entryCookie = production ? '__Host-taba-entry' : 'taba-entry';
  const options = { httpOnly: true, secure: production, sameSite: 'strict', path: '/' };
  const initialUser = env.ADMIN_USERNAME || 'طابا';
  const initialPassword = env.ADMIN_INITIAL_PASSWORD || '';
  const readToken = (req, name = cookie) => {
    const raw = req.headers.cookie?.match(new RegExp(`(?:^|; *)${name}=([0-9a-f]{64})(?:;|$)`))?.[1];
    return raw ? hash(raw) : null;
  };
  const readEntry = (req) => {
    const token = readToken(req, entryCookie);
    return token ? 'entry:' + token : null;
  };
  const hasEntry = async (req) => {
    const token = readEntry(req);
    if (!token) return false;
    const { rows } = await db.query('SELECT 1 FROM taba.sessions WHERE token = $1 AND expires > now()', [token]);
    return rows.length > 0;
  };
  const readAdmin = async (req) => {
    const token = readToken(req);
    if (!token) return null;
    const { rows: [admin] } = await db.query(`
      SELECT a.username, a.must_change FROM taba.admin a JOIN taba.sessions s
        ON s.token = $1 AND s.expires > now()`, [token]);
    return admin ?? null;
  };
  async function createSession(client, lifetime = maxAge, prefix = '') {
    const secret = randomBytes(32).toString('hex');
    await client.query('DELETE FROM taba.sessions WHERE expires <= now()');
    await client.query('INSERT INTO taba.sessions VALUES ($1, $2)', [prefix + hash(secret), new Date(Date.now() + lifetime).toISOString()]);
    return secret;
  }

  const client = (req) => hash(req.ip ?? 'local');
  app.post('/api/admin-entry', async (req, res) => {
    if (await readAdmin(req)) return res.json({ path: '/admin/panel' });
    await limit(db, 'admin-entry:' + client(req), 20, 10);
    const secret = await db.transaction(async (tx) => {
      const previous = readEntry(req);
      if (previous) await tx.query('DELETE FROM taba.sessions WHERE token = $1', [previous]);
      return createSession(tx, entryAge, 'entry:');
    });
    res.cookie(entryCookie, secret, { ...options, maxAge: entryAge }).json({ path: '/admin/panel' });
  });

  app.get('/api/admin/session', async (req, res) => {
    res.json({ admin: await readAdmin(req) });
  });
  app.post('/api/admin/login', async (req, res) => {
    if (!await hasEntry(req)) throw problem(403, 'افتح لوحة الإدارة من المتجر وحاول تاني.');
    await limit(db, 'login:' + client(req), 7, 15);
    await limit(db, 'login:global', 40, 15);
    const username = field(req.body?.username, 'اسم المستخدم', 80, 1).normalize('NFC');
    const password = field(req.body?.password, 'كلمة المرور', 128, 1);
    const { rows: [account] } = await db.query('SELECT * FROM taba.admin');
    const pendingProductionSetup = production && (!account || account.must_change);
    const validStoredPassword = account &&
      (!pendingProductionSetup || password.length >= minProductionInitialPassword) &&
      await matches(password, account.password);
    const validInitialPassword = (!account || pendingProductionSetup) && initialPassword &&
      (!pendingProductionSetup || initialPassword.length >= minProductionInitialPassword) &&
      secretEqual(password, initialPassword);
    const accountName = account?.username ?? initialUser;
    if (username !== accountName || (!validStoredPassword && !validInitialPassword)) {
      throw problem(401, 'راجع اسم المستخدم وكلمة المرور.');
    }

    const encoded = validStoredPassword ? null : await passwordHash(password);
    const secret = await db.transaction(async (tx) => {
      if (!account) {
        const { rows } = await tx.query(
          'INSERT INTO taba.admin (username, password) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING id',
          [initialUser, encoded]
        );
        if (!rows.length) throw problem(409, 'حاول تسجيل الدخول مرة تانية.');
      } else if (encoded) {
        const { rows } = await tx.query(
          'UPDATE taba.admin SET password = $1 WHERE password = $2 AND must_change RETURNING id',
          [encoded, account.password]
        );
        if (!rows.length) throw problem(401, 'حاول تسجيل الدخول مرة تانية.');
        await tx.query("DELETE FROM taba.sessions WHERE token NOT LIKE 'entry:%'");
      } else {
        const { rows } = await tx.query('SELECT id FROM taba.admin WHERE password = $1 FOR SHARE', [account.password]);
        if (!rows.length) throw problem(401, 'حاول تسجيل الدخول مرة تانية.');
      }
      return createSession(tx);
    });
    res.cookie(cookie, secret, { ...options, maxAge }).json({
      admin: { username: accountName, must_change: account?.must_change ?? true }
    });
  });
  app.post('/api/admin/logout', async (req, res) => {
    const tokens = [readToken(req), readEntry(req)].filter(Boolean);
    if (tokens.length) await db.query('DELETE FROM taba.sessions WHERE token = ANY($1::text[])', [tokens]);
    res.clearCookie(cookie, options).clearCookie(entryCookie, options).json({ ok: true });
  });
  app.put('/api/admin/password', async (req, res) => {
    const account = await readAdmin(req);
    if (!account) throw problem(401, 'سجّل الدخول أولاً.');
    await limit(db, 'password:' + client(req), 8, 15);
    const current = field(req.body?.current, 'كلمة المرور الحالية', 128, 1);
    const next = field(req.body?.next, 'كلمة المرور الجديدة', 128, 12);
    if (next === current || initialPassword && secretEqual(next, initialPassword)) throw problem(400, 'اختار كلمة مرور جديدة ومختلفة.');
    const { rows: [record] } = await db.query('SELECT password FROM taba.admin');
    if (!await matches(current, record.password)) throw problem(401, 'كلمة المرور الحالية غير صحيحة.');
    const encoded = await passwordHash(next);
    const secret = await db.transaction(async (tx) => {
      const changed = await tx.query('UPDATE taba.admin SET password = $1, must_change = false WHERE password = $2 RETURNING id', [encoded, record.password]);
      if (!changed.rows.length) throw problem(409, 'جرّب مرة تانية.');
      await tx.query('DELETE FROM taba.sessions');
      return createSession(tx);
    });
    res.cookie(cookie, secret, { ...options, maxAge }).json({ ok: true });
  });
  app.use('/api/admin', async (req, res, next) => {
    const admin = await readAdmin(req);
    if (!admin) throw problem(401, 'سجّل الدخول أولاً.');
    if (admin.must_change) throw problem(403, 'غيّر كلمة المرور المؤقتة أولاً.');
    next();
  });

  return {
    async canOpenPanel(req) {
      return Boolean(await readAdmin(req)) || await hasEntry(req);
    },
    async limitOrder(req) {
      await db.query('DELETE FROM taba.limits WHERE window_end < now() - interval \'1 day\'');
      await limit(db, 'order:' + client(req), 20, 15);
    }
  };
}
