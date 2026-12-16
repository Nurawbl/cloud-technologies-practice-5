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

function renderFiles() {
  countLabel.textContent = String(files.length);
  resultCount.textContent = String(files.length);
  const total = files.reduce(function (sum, file) { return sum + Number(file.size_mb || 0); }, 0);
  totalSizeLabel.textContent = formatSize(total) + ' MB';

  if (!files.length) {
    fileList.innerHTML = '';
    setListMessage(archive ? 'Архив пуст.' : 'Каталог пока пуст. Добавьте первую запись через форму ниже.');
    return;
  }

  hideListMessage();
  fileList.innerHTML = files.map(function (file) {
    const id = Number(file.id);
    const safeId = Number.isSafeInteger(id) ? id : 0;
    const date = file.created_at ? new Date(file.created_at).toLocaleDateString('ru-RU') : '—';
    return '<article class="file-card">' +
      '<div class="file-type" aria-hidden="true">' + escapeHtml(fileExtension(file.name)) + '</div>' +
      '<div class="file-main">' +
        '<h3 class="file-name">' + escapeHtml(file.name) + '</h3>' +
        '<div class="file-meta">' + escapeHtml(file.content_type) + '<br>' + formatSize(file.size_mb) + ' MB · добавлен ' + escapeHtml(date) + '</div>' +
        '<span class="file-owner">Владелец · ' + escapeHtml(file.owner) + '</span>' +
      '</div>' +
      (archive ? '' : '<div class="file-actions"><button class="icon-button edit-button" type="button" data-id="' + safeId + '" aria-label="Изменить ' + escapeHtml(file.name) + '" title="Изменить">✎</button></div>') +
    '</article>';
  }).join('');
}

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
    files = data;
    renderFiles();
  } catch (error) {
    if (current !== revision) return;
    files = [];
    renderFiles();
    setListMessage('Не удалось загрузить каталог: ' + error.message + '. Попробуйте обновить страницу.', true);
  }
}

async function checkDatabase() {
  const dot = document.getElementById('healthDot');
  const dbDot = document.getElementById('dbDot');
  const label = document.getElementById('healthLabel');
  const dbLabel = document.getElementById('dbLabel');
  try {
    const result = await requestJson('/health/db');
    dot.className = 'status-dot online';
    dbDot.className = 'mini-status online';
    label.textContent = 'API и база доступны';
    dbLabel.textContent = result.database === 'connected' ? 'Подключено' : 'Доступно';
  } catch (_error) {
    dot.className = 'status-dot offline';
    dbDot.className = 'mini-status offline';
    label.textContent = 'Проблема соединения';
    dbLabel.textContent = 'Недоступно';
  }
}

function clearForm() {
  form.reset();
  el('fileOwner').textContent = user ? 'Владелец · ' + user.username : '';
  document.getElementById('editingId').value = '';
  document.getElementById('formHeading').textContent = 'Добавить в каталог';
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

fileList.addEventListener('click', function (event) {
  const button = event.target.closest('.edit-button');
  if (button && !archive) beginEdit(Number(button.dataset.id));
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
  checkDatabase();
});

function showCatalog(inArchive) {
  archive = inArchive;
  const admin = user.role === 'admin';
  el('catalogTitle').textContent = archive ? 'Архив' : admin ? 'Все каталоги' : 'Мой каталог';
  el('catalogInfo').textContent = archive ? 'Старые записи доступны только для чтения. Имена владельцев не подтверждены.'
    : admin ? 'Вы видите записи всех пользователей.' : 'Ваши записи доступны вам и администратору.';
  el('archive').hidden = !admin;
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
restore();
checkDatabase();
setInterval(() => { if (!document.hidden) checkDatabase(); }, 60000);
