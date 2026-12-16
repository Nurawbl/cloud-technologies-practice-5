const express = require('express');
const { Pool } = require('pg');
const path = require('node:path');
const { setupAuth, throttle, wrap } = require('./auth');

const { storageRoutes } = require('./storage');

const schema = [
  'CREATE TABLE IF NOT EXISTS cloud_files (id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, content_type TEXT NOT NULL, size_mb NUMERIC(10,2) NOT NULL CHECK (size_mb >= 0), owner TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())',
  'CREATE TABLE IF NOT EXISTS cloud_users (id UUID PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())',
  'CREATE TABLE IF NOT EXISTS cloud_sessions (token_hash TEXT PRIMARY KEY, user_id UUID NOT NULL REFERENCES cloud_users(id) ON DELETE CASCADE, expires_at TIMESTAMPTZ NOT NULL)',
  'CREATE INDEX IF NOT EXISTS session_expiry ON cloud_sessions(expires_at)',
  'CREATE TABLE IF NOT EXISTS private_files (id BIGSERIAL PRIMARY KEY, user_id UUID NOT NULL REFERENCES cloud_users(id), name TEXT NOT NULL, content_type TEXT NOT NULL, size_mb NUMERIC(10,2) NOT NULL CHECK (size_mb >= 0), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())',
  'ALTER TABLE private_files ADD COLUMN IF NOT EXISTS payload BYTEA CHECK (octet_length(payload) BETWEEN 1 AND 5242880)',
  'CREATE INDEX IF NOT EXISTS files_by_user ON private_files(user_id,id)'
];

function validateFile(req, res, next) {
  const { name, contentType, sizeMb } = req.body || {};
  const validText = s => typeof s === 'string' && s.trim() && s.trim().length <= 255 && !s.includes('\0');
  if (!validText(name) || !validText(contentType) || typeof sizeMb !== 'number' ||
      !/^\d{1,8}(\.\d{1,2})?$/.test(String(sizeMb))) {
    return res.status(400).json({ error: 'Укажите имя, тип и размер от 0 до 99 999 999,99 МБ с точностью до сотых.' });
  }
  req.fields = [name.trim(), contentType.trim(), sizeMb];
  next();
}

function createApp(db, env = process.env) {
  const app = express();
  const render = env.RENDER === 'true' || !!env.RENDER_EXTERNAL_HOSTNAME;
  const secure = render || env.NODE_ENV === 'production';
  if (render) app.set('trust proxy', 1);
  app.disable('x-powered-by');
  let ready;
  function init() {
    if (!ready) ready = (async () => {
      for (const sql of schema) await db.query(sql);
    })().catch(err => { ready = null; throw err; });
    return ready;
  }
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      'Cache-Control': 'no-store'
    });
    res.on('finish', () => console.log(new Date().toISOString(), req.method, Array.isArray(req.route?.path) ? req.path : req.route?.path || '-', res.statusCode));
    next();
  });
  app.get('/health', (_req, res) => res.json({ status: 'ok', variant: env.STUDENT_VARIANT || '10', time: new Date().toISOString() }));
  app.get(['/health/db', '/api/storage/status'], throttle(60, 1), wrap(async (_req, res) => {
    try {
      await init();
      await db.query('SELECT 1');
      res.json({ status: 'ok', database: 'connected' });
    } catch {
      res.status(503).json({ status: 'degraded', database: 'unavailable' });
    }
  }));

  app.use('/api', throttle(120, 1), (req, res, next) => {
    if (!['GET','HEAD'].includes(req.method)) {
      const origin = req.get('origin');
      const expected = (secure ? 'https' : req.protocol) + '://' + req.get('host');
      if ((origin && origin !== expected) || req.get('sec-fetch-site') === 'cross-site') {
        return res.status(403).json({ error: 'Запрос с другого сайта отклонён.' });
      }
      const upload = req.method === 'POST' && req.path === '/files/upload';
      if (upload && !req.is('application/octet-stream')) return res.status(415).json({ error: 'Ожидается файл.' });
      if (!upload && !req.is('application/json')) return res.status(415).json({ error: 'Требуется JSON.' });
    }
    next();
  }, express.json({ limit: '8kb' }), wrap(async (_req, res, next) => {
    try { await init(); } catch {
      return res.status(503).json({ error: 'База данных пока недоступна. Попробуйте ещё раз.' });
    }
    next();
  }));
  setupAuth(app, db, { secure, adminId: env.ADMIN_USER_ID?.trim().toLowerCase() });

  app.get('/api/admin/archive', wrap(async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Доступ только для администратора.' });
    const result = await db.query('SELECT id,name,content_type,size_mb,owner,created_at FROM cloud_files ORDER BY id');
    res.json(result.rows);
  }));

  const columns = 'f.id,f.name,f.content_type,f.size_mb,f.created_at,u.username AS owner,octet_length(f.payload) AS size_bytes';
  const scope = 'f.user_id=u.id AND (f.user_id=$1 OR $2::boolean)';
  const select = 'SELECT ' + columns + ' FROM private_files f, cloud_users u WHERE ' + scope;
  const access = req => [req.user.id, req.user.role === 'admin'];
  function sendOne(result, res) {
    if (!result.rows.length) return res.status(404).json({ error: 'Запись не найдена.' });
    res.json(result.rows[0]);
  }
  app.param('id', (req, res, next, id) => {
    if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
      return res.status(400).json({ error: 'Некорректный ID.' });
    }
    next();
  });
  storageRoutes(app, db, access);
  app.get('/api/files', wrap(async (req, res) => {
    const result = await db.query(select + ' ORDER BY f.id DESC', access(req));
    res.json(result.rows);
  }));
  app.get('/api/files/:id', wrap(async (req, res) => {
    sendOne(await db.query(select + ' AND f.id=$3', [...access(req), req.params.id]), res);
  }));
  app.post('/api/files', validateFile, wrap(async (req, res) => {
    const result = await db.query(
      'INSERT INTO private_files(user_id,name,content_type,size_mb) VALUES ($1,$2,$3,$4) RETURNING id,name,content_type,size_mb,created_at',
      [req.user.id, ...req.fields]);
    res.status(201).json({ ...result.rows[0], owner: req.user.username });
  }));
  app.put('/api/files/:id', validateFile, wrap(async (req, res) => {
    const sql = 'UPDATE private_files f SET name=$4,content_type=$5,size_mb=$6 FROM cloud_users u WHERE ' +
      scope + ' AND f.id=$3 AND f.payload IS NULL RETURNING ' + columns;
    sendOne(await db.query(sql, [...access(req), req.params.id, ...req.fields]), res);
  }));
  app.use(express.static(path.join(__dirname, 'public'), { cacheControl: false }));
  app.use((_req, res) => res.status(404).json({ error: 'Маршрут не найден.' }));
  app.use((err, _req, res, _next) => {
    const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 500 ? err.status : 500;
    console.error('Request failed', status, err.code || err.type || 'unknown');
    res.status(status).json({ error: status === 413 ? 'Превышен допустимый размер данных.' : status === 500 ? 'Ошибка сервера. Повторите попытку позже.' : 'Некорректный запрос.' });
  });
  init().catch(err => console.error('Database initialization failed', err.code));
  return app;
}

if (require.main === module) {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not configured.');
  const db = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
    connectionTimeoutMillis: 5000
  });
  db.on('error', err => console.error('Database connection error', err.code));
  const port = Number(process.env.PORT) || 3000;
  const server = createApp(db).listen(port, () => console.log('HTTP server on port', port));
  const shutdown = () => server.close(() => db.end().finally(() => process.exit(0)));
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

module.exports = { createApp };
