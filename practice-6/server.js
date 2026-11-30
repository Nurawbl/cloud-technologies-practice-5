const express = require('express');
const { Pool } = require('pg');
const app = express();
app.use(express.json({ limit: '32kb' }));

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Add it to the service environment.');
  process.exit(1);
}
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false }
});
pool.on('error', (error) => console.error('Unexpected PostgreSQL pool error:', error.message));

const demoFiles = [
  { id: 1, name: 'lecture-cloud.pdf', type: 'application/pdf', sizeMb: 2.4, owner: 'student01' },
  { id: 2, name: 'lab-notes.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', sizeMb: 0.8, owner: 'student01' },
  { id: 3, name: 'diagram.png', type: 'image/png', sizeMb: 1.1, owner: 'student02' }
];

async function initializeDatabase() {
  await pool.query('CREATE TABLE IF NOT EXISTS cloud_files (id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, content_type TEXT NOT NULL, size_mb NUMERIC(10,2) NOT NULL CHECK (size_mb >= 0), owner TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())');
  const result = await pool.query('SELECT COUNT(*)::int AS count FROM cloud_files');
  if (result.rows[0].count === 0) {
    await pool.query(
      'INSERT INTO cloud_files (name, content_type, size_mb, owner) VALUES ($1,$2,$3,$4),($5,$6,$7,$8),($9,$10,$11,$12)',
      [
        'lecture-cloud.pdf', 'application/pdf', 2.4, 'student01',
        'lab-notes.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 0.8, 'student01',
        'diagram.png', 'image/png', 1.1, 'student02'
      ]
    );
  }
}

app.get('/', (_req, res) => res.type('text').send('Cloud file catalog is running'));
app.get('/info', (_req, res) => res.json({ status: 'ok', variant: process.env.STUDENT_VARIANT || '10' }));
app.get('/files', (_req, res) => res.json(demoFiles));

app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected', variant: process.env.STUDENT_VARIANT || '10' });
  } catch (error) {
    console.error('Database health check failed:', error.message);
    res.status(503).json({ status: 'error', database: 'unavailable' });
  }
});
app.get('/api/files', async (_req, res) => {
  try {
    const result = await pool.query('SELECT id, name, content_type, size_mb, owner, created_at FROM cloud_files ORDER BY id');
    res.json(result.rows);
  } catch (error) {
    console.error('GET /api/files failed:', error.message);
    res.status(500).json({ error: 'Не удалось получить список файлов' });
  }
});
app.get('/api/files/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({ error: 'id должен быть положительным целым числом' });
  }
  try {
    const result = await pool.query(
      'SELECT id, name, content_type, size_mb, owner, created_at FROM cloud_files WHERE id = $1',
      [id]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Файл не найден' });
    res.json(result.rows[0]);
  } catch (error) {
    console.error('GET /api/files/:id failed:', error.message);
    res.status(500).json({ error: 'Не удалось получить файл' });
  }
});
app.post('/api/files', async (req, res) => {
  const { name, contentType, sizeMb, owner } = req.body || {};
  if (typeof name !== 'string' || !name.trim() ||
      typeof contentType !== 'string' || !contentType.trim() ||
      !Number.isFinite(Number(sizeMb)) || Number(sizeMb) < 0 ||
      typeof owner !== 'string' || !owner.trim()) {
    return res.status(400).json({ error: 'Нужны непустые name, contentType, owner и sizeMb >= 0' });
  }
  try {
    const result = await pool.query(
      'INSERT INTO cloud_files (name, content_type, size_mb, owner) VALUES ($1,$2,$3,$4) RETURNING id, name, content_type, size_mb, owner, created_at',
      [name.trim(), contentType.trim(), Number(sizeMb), owner.trim()]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('POST /api/files failed:', error.message);
    res.status(500).json({ error: 'Не удалось добавить файл' });
  }
});

const port = Number(process.env.PORT) || 3000;
initializeDatabase()
  .then(() => app.listen(port, () => console.log('Server started on ' + port + '; PostgreSQL ready')))
  .catch((error) => {
    console.error('Database initialization failed:', error.message);
    process.exit(1);
  });
