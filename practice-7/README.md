# Практические работы №7–8 — вариант 10

Тема №7: безопасность, мониторинг и надёжность. Практика №8 расширяет проект полным CRUD API и итоговой защитой облачной информационной системы. Проект продолжает практику №6 и использует Node.js, Express и PostgreSQL.

## Публичный сервис

Сервис опубликован на Render и имеет статус Live:

- Приложение: https://cloud-practice-7-variant-10.onrender.com
- Liveness: https://cloud-practice-7-variant-10.onrender.com/health
- Проверка PostgreSQL: https://cloud-practice-7-variant-10.onrender.com/health/db
- Каталог файлов: https://cloud-practice-7-variant-10.onrender.com/api/files

У бесплатного Web Service возможен режим сна после бездействия, поэтому первый запрос иногда запускается с задержкой.

## Маршруты API

| Метод | Путь | Назначение |
|---|---|---|
| GET | /health | Проверяет, что HTTP-приложение запущено; БД не опрашивает |
| GET | /health/db | Проверяет соединение с PostgreSQL: 200 или 503 |
| GET | /api/files | Возвращает каталог из cloud_files |
| GET | /api/files/:id | Возвращает файл; неверный id даёт 400, отсутствующий — 404 |
| POST | /api/files | Создаёт запись; проверяет name, contentType, sizeMb и owner; успех — 201 |\n| PUT | /api/files/:id | Полностью обновляет запись с повторной валидацией; успех — 200, отсутствие — 404 |

Таблица создаётся автоматически. При старте приложение проверяет и при необходимости добавляет пять демонстрационных записей; повторный запуск не создаёт дубликаты. SQL-параметры передаются отдельно от запроса. Технические ошибки записываются в журнал Render, а клиент получает безопасный ответ без строки подключения и внутренних деталей PostgreSQL.

## Локальный запуск в Windows PowerShell

Откройте PowerShell в папке проекта:

```powershell
npm.cmd install
$env:STUDENT_VARIANT = '10'
$env:DATABASE_URL = 'ваша строка подключения PostgreSQL'
npm.cmd start
```

Секрет задаётся только в переменной окружения. Не добавляйте реальную строку подключения в GitHub, отчёт или скриншоты. Для Render переменная `DATABASE_URL` задана как секретная Environment Variable; в репозитории находятся только шаблон `.env.example` и `.gitignore`.

## Проверка

Для быстрой облачной проверки откройте публичные адреса из раздела выше. Для локальной проверки замените домен на `http://localhost:3000`. Наличие всех маршрутов можно проверить командами:

```powershell
Invoke-WebRequest http://localhost:3000/health
Invoke-WebRequest http://localhost:3000/health/db
Invoke-WebRequest http://localhost:3000/api/files
Invoke-WebRequest http://localhost:3000/api/files/1
Invoke-WebRequest http://localhost:3000/api/files/999999\n$update = @{ name = 'lecture-cloud.pdf'; contentType = 'application/pdf'; sizeMb = 2.4; owner = 'student01' } | ConvertTo-Json\nInvoke-WebRequest -Method Put -Uri 'http://localhost:3000/api/files/1' -ContentType 'application/json' -Body $update
```

Корректный POST-запрос:

```powershell
$body = @{
  name = 'new-file.txt'
  contentType = 'text/plain'
  sizeMb = 0.2
  owner = 'student01'
} | ConvertTo-Json
Invoke-WebRequest -Method Post -Uri 'http://localhost:3000/api/files' -ContentType 'application/json' -Body $body
```

Запрос с пропущенными полями должен вернуть HTTP 400, а успешный POST — HTTP 201. Скрипт `check-api.ps1` автоматизирует проверки и может быть запущен в среде, где политика PowerShell разрешает выполнение локальных сценариев.

## Проверка сбоя БД и восстановление

Для проверки не меняйте секрет работающей БД Render. В отчёте описан отдельный локальный эксперимент с заведомо неверным адресом PostgreSQL: `/health` продолжает отвечать 200, а `/health/db` отвечает 503. После эксперимента временный процесс остановлен, а публичный `/health/db` снова проверен с ответом 200 и статусом `connected`.

## Конфиденциальность

Файл `.env` и папка `node_modules` указаны в `.gitignore`. В репозитории оставлен безопасный шаблон `.env.example`; реальная строка подключения хранится в переменных окружения Render и не коммитится.
\n## Практическая работа №8\n\nИтоговый отчет и ответы для защиты находятся в [practice-8/report-practical-work-8.md](../practice-8/report-practical-work-8.md). Практика №8 использует этот же опубликованный сервис и добавляет полный цикл CRUD: получение списка и записи, создание и обновление.\n

## Практическая работа №9 — веб-интерфейс

Код адаптивного интерфейса находится в папке public: index.html, style.css и script.js. Главная страница использует существующий REST API: GET загружает каталог, POST добавляет запись, PUT обновляет запись. Браузер не подключается к PostgreSQL напрямую.

Отчет и инструкция: [папка practice-9](../practice-9/). После добавления файлов нужно запустить Deploy latest commit в Render, затем проверить публичную главную страницу и статические файлы.
