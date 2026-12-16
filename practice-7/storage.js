const express = require('express');
const { extname } = require('node:path');
const { throttle, wrap } = require('./auth');

const MiB = 1024 * 1024;
const maxBytes = 5 * MiB;
const types = new Map([
  ['pdf', ['application/pdf', '255044462d']],
  ['png', ['image/png', '89504e470d0a1a0a']],
  ['jpg', ['image/jpeg', 'ffd8ff']],
  ['jpeg', ['image/jpeg', 'ffd8ff']],
  ['webp', ['image/webp', '52494646']],
  ['txt', ['text/plain', '']],
  ['docx', ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', '504b0304', 'word/document.xml']],
  ['xlsx', ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '504b0304', 'xl/workbook.xml']],
  ['pptx', ['application/vnd.openxmlformats-officedocument.presentationml.presentation', '504b0304', 'ppt/presentation.xml']]
]);

function typeOf(name, bytes) {
  const extension = extname(name).slice(1).toLowerCase();
  const type = types.get(extension);
  if (!type || !bytes.subarray(0, 8).toString('hex').startsWith(type[1])) return null;
  if (extension === 'webp' && bytes.toString('ascii', 8, 12) !== 'WEBP') return null;
  if (extension === 'txt' && bytes.includes(0)) return null;
  // Basic Office package checks without unpacking untrusted archives.
  if (type[2] && (!bytes.includes(type[2]) || !bytes.includes('[Content_Types].xml') ||
      bytes.includes('vbaProject.bin'))) return null;
  return type[0];
}

async function save(db, user, name, mime, bytes) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    // Serialize quota checks and inserts, including across web instances.
    await client.query('SELECT pg_advisory_xact_lock(71009)');
    const { rows: [used] } = await client.query(
      'SELECT SUM(octet_length(payload)) AS total, SUM(octet_length(payload)) FILTER (WHERE user_id=$1) AS mine FROM private_files WHERE payload IS NOT NULL',
      [user.id]);
    if (Number(used.mine) + bytes.length > 20 * MiB || Number(used.total) + bytes.length > 100 * MiB) {
      await client.query('ROLLBACK');
      return null;
    }
    const { rows: [saved] } = await client.query(
      'INSERT INTO private_files(user_id,name,content_type,size_mb,payload) VALUES ($1,$2,$3,$4,$5) RETURNING id,name,content_type,size_mb,created_at,octet_length(payload) AS size_bytes',
      [user.id, name, mime, (bytes.length / MiB).toFixed(2), bytes]);
    await client.query('COMMIT');
    return { ...saved, owner: user.username };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

function storageRoutes(app, db, access) {
  const allowed = 'id=$3 AND (user_id=$1 OR $2::boolean)';
  const missing = res => res.status(404).json({ error: 'Файл не найден.' });
  app.post('/api/files/upload', throttle(12, 1),
    express.raw({ type: 'application/octet-stream', limit: maxBytes, inflate: false }),
    wrap(async (req, res) => {
      if (!Buffer.isBuffer(req.body) || !req.body.length) {
        return res.status(400).json({ error: 'Выберите непустой файл.' });
      }
      let name;
      try { name = decodeURIComponent(req.get('X-File-Name') || '').trim().normalize('NFC'); }
      catch { name = ''; }
      if (!name || name.length > 180 || /[\\/:*?"<>|\p{Cc}\p{Cf}]/u.test(name) || name.startsWith('.')) {
        return res.status(400).json({ error: 'Переименуйте файл. Используйте до 180 символов без служебных знаков.' });
      }
      const mime = typeOf(name, req.body);
      if (!mime) return res.status(415).json({ error: 'Формат не поддерживается или содержимое не соответствует расширению.' });
      const file = await save(db, req.user, name, mime, req.body);
      if (!file) return res.status(409).json({ error: 'Недостаточно места в хранилище. Освободите место или обратитесь к администратору.' });
      res.status(201).json(file);
    }));

  app.get('/api/files/:id/download', throttle(30, 1), wrap(async (req, res) => {
    const { rows: [file] } = await db.query(
      'SELECT name,payload FROM private_files WHERE ' + allowed + ' AND payload IS NOT NULL',
      [...access(req), req.params.id]);
    if (!file) return missing(res);
    res.attachment(file.name).type('application/octet-stream').send(Buffer.from(file.payload));
  }));

  app.delete('/api/files/:id', wrap(async (req, res) => {
    const result = await db.query('DELETE FROM private_files WHERE ' + allowed + ' RETURNING id',
      [...access(req), req.params.id]);
    if (!result.rows.length) return missing(res);
    res.json({ deleted: result.rows[0].id });
  }));
}

module.exports = { storageRoutes };
