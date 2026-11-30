# Практическая работа №7 — вариант 10

Тема: безопасность, мониторинг и надёжность облачного каталога файлов. Проект продолжает практику №6 и использует Node.js, Express и PostgreSQL.

## Маршруты API

| Метод | Путь | Назначение |
|---|---|---|
| GET | /health | Проверяет, что HTTP-приложение запущено; БД не опрашивает |
| GET | /health/db | Проверяет соединение с PostgreSQL: 200 или 503 |
| GET | /api/files | Возвращает каталог из cloud_files |
| GET | /api/files/:id | Возвращает файл; некорректный id даёт 400, отсутствующий — 404 |
| POST | /api/files | Создаёт запись; проверяет name, contentType, sizeMb и owner; успех — 201 |

Таблица создаётся автоматически. Если она пуста, приложение добавляет три демонстрационные записи. SQL-параметры передаются отдельно от запроса. Ошибки записываются в журнал, а клиенту возвращается безопасное общее сообщение без строки подключения и деталей PostgreSQL.

## Локальный запуск в Windows PowerShell

Откройте PowerShell в папке `practice-7`:

```powershell
npm.cmd install
$env:STUDENT_VARIANT = '10'
$env:DATABASE_URL = 'ваша строка подключения PostgreSQL'
npm.cmd start
```

Секрет храните в переменной среды или в локальном `.env`, который исключён через `.gitignore`. Не добавляйте реальную строку подключения в GitHub или скриншоты. В Render задайте `DATABASE_URL` как Secret Environment Variable.

## Проверка маршрутов PowerShell

Приложение должно быть запущено на `http://localhost:3000`.

```powershell
Invoke-WebRequest http://localhost:3000/health
Invoke-WebRequest http://localhost:3000/health/db
Invoke-WebRequest http://localhost:3000/api/files
Invoke-WebRequest http://localhost:3000/api/files/1
Invoke-WebRequest http://localhost:3000/api/files/999999
```

Проверка корректного POST:

```powershell
$body = @{
  name = 'new-file.txt'
  contentType = 'text/plain'
  sizeMb = 0.2
  owner = 'student01'
} | ConvertTo-Json
Invoke-WebRequest -Method Post -Uri 'http://localhost:3000/api/files' -ContentType 'application/json' -Body $body
```

Проверка валидации (ожидается 400):

```powershell
Invoke-WebRequest -Method Post -Uri 'http://localhost:3000/api/files' -ContentType 'application/json' -Body '{"name":"missing-fields.txt"}'
```

## Проверка сбоя БД и восстановление

1. Запустите сервер с правильным `DATABASE_URL` и проверьте `/health` и `/health/db`.
2. Остановите сервер клавишами Ctrl+C.
3. Временно задайте неверное значение `$env:DATABASE_URL = 'postgres://invalid:invalid@127.0.0.1:1/notdb'` и снова запустите `npm.cmd start`.
4. Проверьте: `/health` остаётся 200, `/health/db` возвращает 503, в терминале появляется техническая ошибка. Клиентский ответ не раскрывает её.
5. Остановите сервер, восстановите правильный секрет из панели PostgreSQL Render и запустите сервер вновь. Убедитесь, что `/health/db` снова возвращает 200.

Не меняйте production-секрет БД ради теста. Сбой проверяется в локальной копии приложения.

## Публикация в Render

Создайте отдельный Web Service из этого репозитория и задайте Root Directory `practice-7`, Build Command `npm install`, Start Command `npm start`, Instance Type Free. Добавьте Environment Variables `STUDENT_VARIANT=10` и `DATABASE_URL` (Secret), используя подключение к PostgreSQL в том же регионе. Опубликуйте ссылку Web Service в отчёте.

## Конфиденциальность

Файл `.env` и папка `node_modules` находятся в `.gitignore`. В репозитории оставлен только безопасный шаблон `.env.example`; реальный пароль БД не коммитится.
