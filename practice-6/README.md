# Практическая работа №6 — вариант 10

REST API каталога файлов на Node.js, Express и PostgreSQL. Приложение сохраняет маршруты проекта практической №5 и добавляет API, использующее облачную базу.

## Маршруты

- GET / и /info — прежние проверки приложения и варианта.
- GET /files — прежний демонстрационный каталог файлов из практической №5.
- GET /health — проверка соединения приложения с PostgreSQL.
- GET /api/files — все записи из cloud_files.
- GET /api/files/:id — запись по идентификатору.
- POST /api/files — добавление записи в базу.

API базы хранит метаданные, не бинарное содержимое файлов. Таблица cloud_files создаётся при запуске; если она пуста, приложение добавляет три начальные записи.

## Локальный запуск в Windows PowerShell

После установки Node.js откройте PowerShell в каталоге проекта:

    npm.cmd install
    $env:STUDENT_VARIANT = '10'
    $env:DATABASE_URL = 'ваша строка подключения PostgreSQL'
    npm.cmd start

Откройте http://localhost:3000/health, http://localhost:3000/api/files и http://localhost:3000/api/files/1.

Пример добавления записи:

    $body = @{
      name = 'new-file.txt'
      contentType = 'text/plain'
      sizeMb = 0.2
      owner = 'student01'
    } | ConvertTo-Json
    Invoke-RestMethod -Method Post -Uri 'http://localhost:3000/api/files' -ContentType 'application/json' -Body $body

Успешный POST возвращает HTTP 201 и созданную запись.

## Развертывание

Задайте DATABASE_URL в настройках Web Service и STUDENT_VARIANT=10. Не загружайте .env или реальный DATABASE_URL в репозиторий. Пример конфигурации находится в .env.example. После deployment проверьте /health, GET-маршруты и POST.

Параметры SQL передаются через $1, $2 и т. д. SSL включён по умолчанию для облачной базы. Для локальной базы при необходимости задайте PGSSLMODE=disable.

Если PowerShell блокирует npm.ps1, используйте npm.cmd.
