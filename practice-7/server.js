const express = require('express');
const { Pool } = require('pg');

const app = express();
const port = Number(process.env.PORT) || 3000;
const variant = process.env.STUDENT_VARIANT || '10';

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not configured.');
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
  connectionTimeoutMillis: 5000
});

pool.on('error', (error) => {
  console.error(new Date().toISOString(), 'Unexpected PostgreSQL pool error:', error.message);
});

app.use((req, res, next) => {
  const startedAt = new Date().toISOString();
  res.on('finish', () => {
    console.log(startedAt, req.method, req.originalUrl, res.statusCode);
  });
  next();
});

app.use(express.json({ limit: '32kb' }));

const demoFiles = [
  { name: 'lecture-cloud.pdf', contentType: 'application/pdf', sizeMb: 2.4, owner: 'student01' },
  { name: 'lab-notes.docx', contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', sizeMb: 0.8, owner: 'student01' },
  { name: 'diagram.png', contentType: 'image/png', sizeMb: 1.1, owner: 'student02' },
  { name: 'requirements.xlsx', contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', sizeMb: 0.6, owner: 'student02' },
  { name: 'presentation.pptx', contentType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', sizeMb: 3.2, owner: 'student03' }
];

async function initializeDatabase() {
  await pool.query(
    'CREATE TABLE IF NOT EXISTS cloud_files (id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, content_type TEXT NOT NULL, size_mb NUMERIC(10,2) NOT NULL CHECK (size_mb >= 0), owner TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())'
  );
  // Seed at least five sample rows in a fresh database. The name check makes
  // this safe to run again without creating duplicate demo rows.
  for (const file of demoFiles) {
    await pool.query(
      'INSERT INTO cloud_files (name, content_type, size_mb, owner) SELECT $1, $2, $3, $4 WHERE NOT EXISTS (SELECT 1 FROM cloud_files WHERE name = $1)',
      [file.name, file.contentType, file.sizeMb, file.owner]
    );
  }
}

function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

app.get('/', (_req, res) => {
  res.type('text').send('Cloud file catalog — practice 7, variant ' + variant);
});

// Liveness probe: reports that the HTTP application is running.
app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', variant, time: new Date().toISOString() });
});

// Readiness probe: checks the database separately from application liveness.
app.get('/health/db', asyncHandler(async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).json({ status: 'ok', database: 'connected' });
  } catch (error) {
    console.error(new Date().toISOString(), 'Database health check failed:', error.message);
    res.status(503).json({ status: 'degraded', database: 'unavailable' });
  }
}));

app.get('/api/files', asyncHandler(async (_req, res) => {
  const result = await pool.query(
    'SELECT id, name, content_type, size_mb, owner, created_at FROM cloud_files ORDER BY id'
  );
  res.status(200).json(result.rows);
}));

app.get('/api/files/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({ error: 'id должен быть положительным целым числом' });
  }

  const result = await pool.query(
    'SELECT id, name, content_type, size_mb, owner, created_at FROM cloud_files WHERE id = $1',
    [id]
  );
  if (result.rowCount === 0) {
    return res.status(404).json({ error: 'Файл не найден' });
  }
  res.status(200).json(result.rows[0]);
}));

app.put('/api/files/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({ error: 'id должен быть положительным целым числом' });
  }

  const { name, contentType, sizeMb, owner } = req.body || {};
  const normalizedSize = Number(sizeMb);
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 255 ||
      typeof contentType !== 'string' || !contentType.trim() || contentType.trim().length > 255 ||
      !Number.isFinite(normalizedSize) || normalizedSize < 0 ||
      typeof owner !== 'string' || !owner.trim() || owner.trim().length > 255) {
    return res.status(400).json({
      error: 'Для обновления требуются непустые name, contentType, owner и sizeMb не меньше 0'
    });
  }

  const result = await pool.query(
    'UPDATE cloud_files SET name = $1, content_type = $2, size_mb = $3, owner = $4 WHERE id = $5 RETURNING id, name, content_type, size_mb, owner, created_at',
    [name.trim(), contentType.trim(), normalizedSize, owner.trim(), id]
  );
  if (result.rowCount === 0) {
    return res.status(404).json({ error: 'Файл не найден' });
  }
  res.status(200).json(result.rows[0]);
}));

app.post('/api/files', asyncHandler(async (req, res) => {
  const { name, contentType, sizeMb, owner } = req.body || {};
  const normalizedSize = Number(sizeMb);

  if (typeof name !== 'string' || !name.trim() || name.trim().length > 255 ||
      typeof contentType !== 'string' || !contentType.trim() || contentType.trim().length > 255 ||
      !Number.isFinite(normalizedSize) || normalizedSize < 0 ||
      typeof owner !== 'string' || !owner.trim() || owner.trim().length > 255) {
    return res.status(400).json({
      error: 'Требуются непустые name, contentType, owner и sizeMb не меньше 0'
    });
  }

  const result = await pool.query(
    'INSERT INTO cloud_files (name, content_type, size_mb, owner) VALUES ($1, $2, $3, $4) RETURNING id, name, content_type, size_mb, owner, created_at',
    [name.trim(), contentType.trim(), normalizedSize, owner.trim()]
  );
  res.status(201).json(result.rows[0]);
}));

app.use((_req, res) => {
  res.status(404).json({ error: 'Маршрут не найден' });
});

app.use((error, req, res, _next) => {
  const status = error.type === 'entity.parse.failed'
    ? 400
    : error.type === 'entity.too.large'
      ? 413
      : Number.isInteger(error.status) && error.status >= 400 && error.status < 500
        ? error.status
        : 500;

  console.error(
    new Date().toISOString(),
    'Request error:',
    req.method,
    req.originalUrl,
    status,
    error.message
  );

  const message = status === 400
    ? 'Некорректный запрос или JSON'
    : status === 413
      ? 'Тело запроса слишком большое'
      : 'Внутренняя ошибка сервера';
  res.status(status).json({ error: message });
});

const server = app.listen(port, () => {
  console.log(new Date().toISOString(), 'HTTP server listening on port', port);
  initializeDatabase()
    .then(() => console.log(new Date().toISOString(), 'PostgreSQL schema is ready'))
    .catch((error) => {
      // Keep the HTTP server online so /health and /health/db remain useful during DB outages.
      console.error(new Date().toISOString(), 'Database initialization failed:', error.message);
    });
});

function shutdown() {
  server.close(() => {
    pool.end().finally(() => process.exit(0));
  });
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
