const bcrypt = require('bcryptjs');
const { randomBytes, randomUUID, createHash } = require('node:crypto');
const { rateLimit } = require('express-rate-limit');

const lifetime = 12 * 60 * 60 * 1000;
const digest = value => createHash('sha256').update(value).digest('hex');
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const throttle = (limit, minutes, skipSuccessfulRequests = false) => rateLimit({
  limit, windowMs: minutes * 60000, skipSuccessfulRequests,
  standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'Слишком много запросов. Повторите попытку позже.' }
});

function setupAuth(app, db, { secure, adminId }) {
  const name = secure ? '__Host-cloud_sid' : 'cloud_sid';
  const options = { httpOnly: true, secure, sameSite: 'lax', path: '/' };
  const fallback = bcrypt.hash(randomBytes(24).toString('hex'), 12);
  const profile = row => ({
    id: row.id, username: row.username, role: row.id === adminId ? 'admin' : 'user'
  });
  function sessionHash(req) {
    const part = (req.headers.cookie || '').split(';').map(s => s.trim())
      .find(s => s.startsWith(name + '='));
    const token = part?.slice(name.length + 1);
    return token && /^[0-9a-f]{64}$/.test(token) ? digest(token) : null;
  }

  async function signIn(req, res, user, status) {
    const token = randomBytes(32).toString('hex');
    await db.query('DELETE FROM cloud_sessions WHERE expires_at <= now() OR token_hash = $1', [sessionHash(req)]);
    await db.query("INSERT INTO cloud_sessions(token_hash,user_id,expires_at) VALUES ($1,$2,now()+interval '12 hours')",
      [digest(token), user.id]);
    res.cookie(name, token, { ...options, maxAge: lifetime });
    res.status(status).json(profile(user));
  }

  function credentials(req, res, next) {
    const { username, password } = req.body || {};
    const login = typeof username === 'string' ? username.trim().toLowerCase() : '';
    if (!/^[a-z0-9._-]{3,32}$/.test(login) || typeof password !== 'string' ||
        Array.from(password).length < 10 || Buffer.byteLength(password) > 72 ||
        !password.trim() || password.includes('\0')) {
      return res.status(400).json({ error: 'Проверьте логин и пароль. Пароль должен содержать от 10 символов и занимать до 72 байт.' });
    }
    req.login = login;
    next();
  }

  app.post('/api/auth/register', throttle(10, 15), credentials, wrap(async (req, res) => {
    const hash = await bcrypt.hash(req.body.password, 12);
    const result = await db.query(
      'INSERT INTO cloud_users(id,username,password_hash) VALUES ($1,$2,$3) ON CONFLICT (username) DO NOTHING RETURNING id,username',
      [randomUUID(), req.login, hash]);
    if (!result.rows.length) return res.status(409).json({ error: 'Выберите другой логин.' });
    await signIn(req, res, result.rows[0], 201);
  }));

  app.post('/api/auth/login', throttle(10, 15, true), credentials, wrap(async (req, res) => {
    const result = await db.query('SELECT id,username,password_hash FROM cloud_users WHERE username=$1', [req.login]);
    const user = result.rows[0];
    const matches = await bcrypt.compare(req.body.password, user?.password_hash || await fallback);
    if (!matches || !user) return res.status(401).json({ error: 'Неверный логин или пароль.' });
    await signIn(req, res, user, 200);
  }));

  app.post('/api/auth/logout', wrap(async (req, res) => {
    await db.query('DELETE FROM cloud_sessions WHERE token_hash=$1', [sessionHash(req)]);
    res.clearCookie(name, options);
    res.json({ status: 'ok' });
  }));

  // Only the endpoints above and health probes are public.
  app.use('/api', wrap(async (req, res, next) => {
    const hash = sessionHash(req);
    const result = hash && await db.query(
      'SELECT u.id,u.username FROM cloud_sessions s JOIN cloud_users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()',
      [hash]);
    if (!result?.rows[0]) return res.status(401).json({ error: 'Войдите в аккаунт.' });
    req.user = profile(result.rows[0]);
    next();
  }));
  app.get('/api/auth/me', (req, res) => res.json(req.user));
}

module.exports = { setupAuth, throttle, wrap };
