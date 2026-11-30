# Практическая работа №5 — облачное развертывание

Вариант 10: файловое хранилище (`/files`). Минимальное приложение Node.js/Express для публикации на Render или другой PaaS, указанный преподавателем.

## Запуск локально

```powershell
npm install
$env:STUDENT_VARIANT = '10'
npm start
```

Откройте `http://localhost:3000/`, `http://localhost:3000/info` и `http://localhost:3000/files`.

## Данные endpoint

`GET /files` возвращает три демонстрационные записи с полями `id`, `name`, `type`, `sizeMb`, `owner`. Каталог демонстрационный: файлы физически в облачное хранилище не загружаются.

## Развертывание

Создайте публичный GitHub-репозиторий, отправьте туда файлы проекта. В Render выберите New → Web Service и подключите репозиторий. Значения:

- Branch: `main`
- Runtime: `Node`
- Build Command: `npm install`
- Start Command: `npm start`
- Plan: доступный бесплатный план
- Environment: `STUDENT_VARIANT=10`

После успешной публикации проверьте `https://<имя-сервиса>.onrender.com/`, `/info` и `/files`. Подставьте фактическую ссылку в отчет. Не добавляйте пароли и токены в код или GitHub.

## Файлы

- `package.json` — метаданные, зависимость Express и команда запуска.
- `server.js` — HTTP-сервер, маршруты и пример ответа JSON.
- `.gitignore` — исключает зависимости и локальные секреты.
- `.env.example` — пример локальной конфигурации; не содержит секретов.
