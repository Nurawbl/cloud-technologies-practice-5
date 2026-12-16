const form = document.getElementById('fileForm');
const fileList = document.getElementById('fileList');
const listState = document.getElementById('listState');
const countLabel = document.getElementById('fileCount');
const totalSizeLabel = document.getElementById('totalSize');
const resultCount = document.getElementById('resultCount');
const submitButton = document.getElementById('submitButton');
const formError = document.getElementById('formError');
const toast = document.getElementById('toast');
const el = id => document.getElementById(id);
let user = null;
let archive = false;
let register = false;
let revision = 0;
let files = [];
let toastTimer;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, function (character) {
    return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[character];
  });
}

function showToast(message, isError) {
  toast.textContent = message;
  toast.className = 'toast show' + (isError ? ' error' : '');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(function () {
    toast.className = 'toast';
  }, 3600);
}

function setListMessage(message, isError) {
  listState.textContent = message;
  listState.className = 'state-message visible' + (isError ? ' error' : '');
}

function hideListMessage() {
  listState.className = 'state-message';
}

function formatSize(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString('ru-RU', { maximumFractionDigits: 2 }) : '0';
}

function fileExtension(name) {
  const ext = String(name || '').split('.').pop();
  return ext && ext.length <= 5 ? ext.toUpperCase() : 'FILE';
}

const MiB = 1024 * 1024;
function displayBytes(value) {
  if (value >= MiB) return formatSize(value / MiB) + ' МБ';
  if (value >= 1024) return formatSize(value / 1024) + ' КБ';
  return value + ' Б';
}

function renderFiles() {
  const owner = el('ownerFilter').value;
  const search = el('search').value.trim().toLowerCase();
  const visible = files.filter(f => (!owner || f.owner === owner) && f.name.toLowerCase().includes(search));
  countLabel.textContent = String(files.length);
  resultCount.textContent = String(visible.length);
  const total = files.reduce((sum, file) => sum + Number(file.size_bytes || 0), 0);
  totalSizeLabel.textContent = archive ? '—' : displayBytes(total);
  el('spaceNote').textContent = archive ? 'описания без вложений' :
    user?.role === 'admin' ? 'из 100 МБ всего · по 20 МБ на аккаунт' : 'из 20 МБ на аккаунт';
  if (!visible.length) {
    fileList.replaceChildren();
    setListMessage(search || owner ? 'Ничего не найдено. Измените условия поиска.' :
      archive ? 'Архив пуст.' : 'Каталог пока пуст. Выберите первый файл для загрузки.');
    return;
  }
  hideListMessage();
  fileList.innerHTML = visible.map(file => {
    const id = Number(file.id);
    const date = new Date(file.created_at).toLocaleDateString('ru-RU');
    const ext = fileExtension(file.name);
    const color = ['PDF','DOCX','XLSX'].includes(ext) ? ext.toLowerCase() : '';
    const size = file.size_bytes ? displayBytes(file.size_bytes) : formatSize(file.size_mb) + ' МБ · Без вложения';
    const primary = file.size_bytes
      ? '<a download href="/api/files/' + id + '/download">↓ Скачать</a>'
      : '<button type="button" class="edit-button" data-id="' + id + '">Изменить</button>';
    return '<article class="file-card">' +
      '<div class="file-type ' + color + '" aria-hidden="true">' + escapeHtml(ext) + '</div>' +
      '<div class="file-main"><h3 class="file-name">' + escapeHtml(file.name) + '</h3>' +
      '<div class="file-meta">' + (file.size_bytes ? '' : escapeHtml(file.content_type) + '<br>') +
      size + ' · ' + escapeHtml(date) + '</div>' +
      '<span class="file-owner">Владелец · ' + escapeHtml(file.owner) + '</span></div>' +
      (archive ? '' : '<div class="file-actions">' + primary +
      '<button type="button" class="remove" data-id="' + id + '">Удалить</button></div>') + '</article>';
  }).join('');
}

function updateOwners() {
  const select = el('ownerFilter');
  const current = select.value;
  select.replaceChildren(new Option('Все владельцы', ''));
  if (user?.role !== 'admin') return;
  const names = [...new Set(files.map(f => f.owner))].sort();
  for (const name of names) select.add(new Option(name, name));
  if (names.includes(current)) select.value = current;
}

el('search').oninput = renderFiles;
el('ownerFilter').onchange = renderFiles;
let selectedFile = null;
function resetUpload() {
  selectedFile = null;
  el('filePicker').value = '';
  el('uploadName').textContent = 'Перетащите файл сюда';
  el('chooseFile').hidden = false;
  el('uploadButton').hidden = el('clearUpload').hidden = el('uploadStatus').hidden = true;
}

function uploadMessage(message, error = false) {
  el('uploadStatus').hidden = false;
  el('uploadStatus').className = error ? 'error' : '';
  el('uploadStatus').textContent = message;
}

function choose(list) {
  if (el('uploadButton').disabled || !list?.length) return;
  const file = list[0];
  const count = list.length;
  resetUpload();
  if (count !== 1) return uploadMessage('Загружайте по одному файлу.', true);
  if (!file.size || file.size > 5 * MiB) return uploadMessage('Выберите непустой файл до 5 МБ.', true);
  if (!/\.(pdf|docx|xlsx|pptx|txt|png|jpe?g|webp)$/i.test(file.name)) return uploadMessage('Выберите один из указанных форматов.', true);
  selectedFile = file;
  el('uploadName').textContent = file.name + ' · ' + displayBytes(file.size);
  el('chooseFile').hidden = true;
  el('uploadButton').hidden = el('clearUpload').hidden = false;
  el('uploadButton').focus();
}
el('chooseFile').onclick = () => el('filePicker').click();
el('filePicker').onchange = event => choose(event.target.files);
el('clearUpload').onclick = resetUpload;
el('dropZone').ondragover = event => {
  event.preventDefault();
  el('dropZone').classList.add('dragging');
};
el('dropZone').ondragleave = () => el('dropZone').classList.remove('dragging');
el('dropZone').ondrop = event => {
  event.preventDefault();
  el('dropZone').classList.remove('dragging');
  choose(event.dataTransfer.files);
};
el('uploadButton').onclick = async () => {
  const file = selectedFile;
  const account = user;
  if (!file || !account || archive) return;
  el('uploadButton').disabled = el('clearUpload').disabled = true;
  uploadMessage('Загружаем файл…');
  try {
    await requestJson('/api/files/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) },
      body: file
    });
    if (account !== user || archive) return;
    resetUpload();
    el('search').value = el('ownerFilter').value = '';
    uploadMessage('Файл «' + file.name + '» загружен.');
    await loadFiles(false);
  } catch (error) {
    if (account === user) uploadMessage(error.message, true);
  } finally {
    el('uploadButton').disabled = el('clearUpload').disabled = false;
  }
};

async function requestJson(url, options) {
  const response = await fetch(url, options || {});
  let data = null;
  try {
    data = await response.json();
  } catch (_error) {
    data = null;
  }
  if (!response.ok) {
    const message = data && data.error ? data.error : 'Сервер ответил с кодом ' + response.status;
    if (response.status === 401 && user) {
      showSession(null);
      showToast('Сеанс завершён. Войдите снова.', true);
    }
    throw Object.assign(new Error(message), { status: response.status });
  }
  return data;
}

async function loadFiles(showLoading) {
  if (!user) return;
  const current = ++revision;
  if (showLoading !== false) setListMessage('Загружаем каталог…');
  try {
    const data = await requestJson(archive ? '/api/admin/archive' : '/api/files');
    if (current !== revision) return;
    if (!Array.isArray(data)) throw new Error('Сервер вернул неожиданный формат списка');
    // A catalog response is itself a successful PostgreSQL read, even for an empty list.
    setStorageStatus('online');
    files = data;
    updateOwners();
    renderFiles();
  } catch (error) {
    if (current !== revision) return;
    files = [];
    renderFiles();
    checkDatabase();
    setListMessage('Не удалось загрузить каталог: ' + error.message + '. Попробуйте обновить страницу.', true);
  }
}

const storageStates = {
  online: ['API и база доступны', 'Подключено'],
  offline: ['База недоступна', 'Недоступно'],
  unknown: ['Статус не подтверждён', 'Нет данных'],
  disconnected: ['Нет соединения с сетью', 'Нет сети']
};
let storageRevision = 0;

function setStorageStatus(state) {
  // Invalidate older probes so a late failure cannot overwrite a newer read.
  storageRevision++;
  const [label, detail] = storageStates[state];
  el('healthDot').className = 'status-dot ' + state;
  el('dbDot').className = 'mini-status ' + state;
  el('healthLabel').textContent = label;
  el('dbLabel').textContent = detail;
}

async function checkDatabase() {
  const current = ++storageRevision;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  let state = 'unknown';
  try {
    const response = await fetch('/api/storage/status', {
      signal: controller.signal, cache: 'no-store'
    });
    const result = await response.json();
    if (response.ok && result?.status === 'ok' && result.database === 'connected') {
      state = 'online';
    } else if (response.status === 503 && result?.status === 'degraded' && result.database === 'unavailable') {
      state = 'offline';
    }
  } catch {
    // A blocked request, timeout or unexpected response says nothing about PostgreSQL.
    if (navigator.onLine === false) state = 'disconnected';
  } finally {
    clearTimeout(timeout);
  }
  if (current === storageRevision) setStorageStatus(state);
}

function clearForm() {
  form.reset();
  el('fileOwner').textContent = user ? 'Владелец · ' + user.username : '';
  document.getElementById('editingId').value = '';
  document.getElementById('formHeading').textContent = 'Описание без вложения';
  document.getElementById('formMode').textContent = 'НОВАЯ ЗАПИСЬ';
  submitButton.innerHTML = 'Сохранить запись <span aria-hidden="true">↗</span>';
  document.getElementById('cancelEditButton').hidden = true;
  formError.hidden = true;
  formError.textContent = '';
}

function beginEdit(id) {
  const file = files.find(function (item) { return Number(item.id) === id; });
  if (!file) {
    showToast('Запись уже отсутствует в списке. Обновите каталог.', true);
    return;
  }
  document.getElementById('editingId').value = String(file.id);
  document.getElementById('name').value = file.name || '';
  document.getElementById('contentType').value = file.content_type || '';
  document.getElementById('sizeMb').value = file.size_mb || 0;
  el('fileOwner').textContent = 'Владелец · ' + file.owner;
  document.getElementById('formHeading').textContent = 'Изменить запись';
  document.getElementById('formMode').textContent = 'РЕДАКТИРОВАНИЕ · ID ' + file.id;
  submitButton.innerHTML = 'Сохранить изменения <span aria-hidden="true">↗</span>';
  document.getElementById('cancelEditButton').hidden = false;
  formError.hidden = true;
  formError.textContent = '';
  document.getElementById('editor').scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.getElementById('name').focus({ preventScroll: true });
}

fileList.addEventListener('click', async function (event) {
  const button = event.target.closest('button[data-id]');
  if (!button || archive) return;
  const id = Number(button.dataset.id);
  if (button.classList.contains('edit-button')) return beginEdit(id);
  const file = files.find(f => Number(f.id) === id);
  if (!file || !window.confirm('Удалить «' + file.name + '» из каталога ' + file.owner + '? Восстановить через сайт будет нельзя.')) return;
  button.disabled = true;
  try {
    await requestJson('/api/files/' + id, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (el('editingId').value === String(id)) clearForm();
    resetUpload();
    showToast('Удалено.');
    await loadFiles(false);
  } catch (error) {
    showToast(error.message, true);
  } finally {
    button.disabled = false;
  }
});

form.addEventListener('submit', async function (event) {
  event.preventDefault();
  formError.hidden = true;
  formError.textContent = '';

  if (!form.reportValidity()) return;

  const sizeMb = Number(document.getElementById('sizeMb').value);
  if (!Number.isFinite(sizeMb) || sizeMb < 0) {
    formError.textContent = 'Размер должен быть числом не меньше нуля.';
    formError.hidden = false;
    return;
  }

  const body = {
    name: document.getElementById('name').value.trim(),
    contentType: document.getElementById('contentType').value.trim(),
    sizeMb
  };
  if (!body.name || !body.contentType) {
    formError.textContent = 'Заполните все обязательные поля.';
    formError.hidden = false;
    return;
  }

  const id = document.getElementById('editingId').value;
  const method = id ? 'PUT' : 'POST';
  const url = id ? '/api/files/' + encodeURIComponent(id) : '/api/files';
  submitButton.disabled = true;
  submitButton.textContent = id ? 'Сохраняем изменения…' : 'Добавляем запись…';

  try {
    await requestJson(url, {
      method: method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    clearForm();
    showToast(id ? 'Изменения сохранены.' : 'Запись добавлена.', false);
    await loadFiles(false);
  } catch (error) {
    formError.textContent = 'Не удалось сохранить запись: ' + error.message;
    formError.hidden = false;
    showToast('Сохранение не выполнено.', true);
  } finally {
    submitButton.disabled = false;
    if (document.getElementById('editingId').value) {
      submitButton.innerHTML = 'Сохранить изменения <span aria-hidden="true">↗</span>';
    } else {
      submitButton.innerHTML = 'Сохранить запись <span aria-hidden="true">↗</span>';
    }
  }
});

document.getElementById('cancelEditButton').addEventListener('click', clearForm);
document.getElementById('newFileButton').addEventListener('click', function () {
  clearForm();
  document.getElementById('editor').scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.getElementById('name').focus({ preventScroll: true });
});
document.getElementById('refreshButton').addEventListener('click', function () {
  loadFiles(true);
});

function showCatalog(inArchive) {
  archive = inArchive;
  const admin = user.role === 'admin';
  el('catalogTitle').textContent = archive ? 'Архив' : admin ? 'Панель администратора' : 'Мой каталог';
  el('catalogInfo').textContent = archive ? 'Старые записи доступны только для чтения. Имена владельцев не подтверждены.'
    : admin ? 'Все каталоги · Выберите владельца, чтобы посмотреть его файлы.' : 'Файлы доступны вам и администратору. Используйте учебные материалы.';
  el('archive').hidden = !admin;
  el('uploadPanel').hidden = archive;
  el('ownerFilter').hidden = !admin;
  el('search').value = el('ownerFilter').value = '';
  resetUpload();
  el('archive').textContent = archive ? 'Вернуться к каталогам' : 'Открыть архив';
  el('editor').hidden = archive;
  el('newFileButton').hidden = archive;
  el('nav').querySelector('a[href="#editor"]').hidden = archive;
  clearForm();
  files = [];
  renderFiles();
  loadFiles(true);
}

function showSession(profile) {
  revision++;
  user = profile;
  archive = false;
  files = [];
  resetUpload();
  el('search').value = '';
  updateOwners();
  renderFiles();
  clearForm();
  el('accountDetails').open = false;
  el('userId').textContent = user?.id || '';
  el('identity').textContent = user ? user.username + (user.role === 'admin' ? ' · Администратор' : ' · Личный кабинет') : '';
  el('welcome').hidden = !!user;
  for (const id of ['nav','account','catalog','editor']) el(id).hidden = !user;
  el('authForm').reset();
  setMode(false);
  if (user) showCatalog(false);
}

function setMode(create) {
  register = create;
  el('authTitle').textContent = register ? 'Регистрация' : 'Вход в CloudFiles';
  el('switchMode').textContent = register ? 'Уже есть аккаунт? Войти' : 'Создать аккаунт';
  el('signIn').textContent = register ? 'Зарегистрироваться' : 'Войти';
  el('password').autocomplete = register ? 'new-password' : 'current-password';
  el('password').value = '';
  el('authError').hidden = true;
}

function authError(message) {
  el('authError').textContent = message;
  el('authError').hidden = false;
}

const tabs = 'BroadcastChannel' in window ? new BroadcastChannel('cloud-session') : null;
if (tabs) tabs.onmessage = () => location.reload();
window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
el('archive').onclick = () => showCatalog(!archive);
el('switchMode').onclick = () => {
  setMode(!register);
  el('username').focus();
};
el('authForm').onsubmit = async event => {
  event.preventDefault();
  const username = el('username').value.trim();
  const password = el('password').value;
  if (!/^[a-z0-9._-]{3,32}$/i.test(username)) return authError('Проверьте символы в логине.');
  if (new TextEncoder().encode(password).length > 72) return authError('Пароль длиннее 72 байт. Сократите его.');
  el('signIn').disabled = el('switchMode').disabled = true;
  el('authError').hidden = true;
  try {
    const profile = await requestJson('/api/auth/' + (register ? 'register' : 'login'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    showSession(profile);
    tabs?.postMessage('changed');
    window.scrollTo(0, 0);
  } catch (error) {
    authError(error.message);
  } finally {
    el('signIn').disabled = el('switchMode').disabled = false;
  }
};

el('logout').onclick = async () => {
  el('logout').disabled = true;
  try {
    await requestJson('/api/auth/logout', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}'
    });
    showSession(null);
    tabs?.postMessage('changed');
    window.scrollTo(0, 0);
  } catch {
    showToast('Не удалось завершить сеанс. Проверьте подключение и повторите выход.', true);
  } finally {
    el('logout').disabled = false;
  }
};

async function restore() {
  try {
    const profile = await requestJson('/api/auth/me');
    showSession(profile);
  } catch (err) {
    if (err.status !== 401) authError('Не удалось проверить сеанс. Обновите страницу или войдите снова.');
  } finally {
    el('signIn').disabled = false;
  }
}
window.addEventListener('offline', () => setStorageStatus('disconnected'));
window.addEventListener('online', checkDatabase);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) checkDatabase();
});
restore();
checkDatabase();
setInterval(() => { if (!document.hidden) checkDatabase(); }, 60000);
