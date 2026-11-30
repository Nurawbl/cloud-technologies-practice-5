# Облачные технологии — практические работы 5–9

**Вариант 10: файловый каталог метаданных.** Репозиторий содержит последовательные работы по облачной публикации, REST API, PostgreSQL, мониторингу и пользовательскому интерфейсу.

## Итоговый проект

Код накопленного приложения находится в [practice-7](practice-7/); интерфейс практики №9 лежит в [practice-7/public](practice-7/public/). Статические HTML/CSS/JavaScript обслуживаются Express, а каталог API и база PostgreSQL используются совместно с предыдущими работами.

- [Отчет и инструкция №9](practice-9/)
- [Отчет №8](practice-8/report-practical-work-8.md)
- [Отчет №7](practice-7/report-practical-work-7.md)
- [Публичный веб-интерфейс](https://cloud-practice-7-variant-10.onrender.com)
- [API: список файлов](https://cloud-practice-7-variant-10.onrender.com/api/files)
- [Health приложения](https://cloud-practice-7-variant-10.onrender.com/health)
- [Health PostgreSQL](https://cloud-practice-7-variant-10.onrender.com/health/db)

## Локальный запуск

В Windows PowerShell откройте папку practice-7 и выполните:

```powershell
npm.cmd install
$env:STUDENT_VARIANT = '10'
$env:DATABASE_URL = 'ваша строка подключения PostgreSQL'
npm.cmd start
```

Затем откройте http://localhost:3000/. Строку DATABASE_URL не публикуйте и не добавляйте в GitHub.

## Основные маршруты

| Метод | Путь | Действие |
|---|---|---|
| GET | /api/files | Список файлов |
| GET | /api/files/:id | Запись по ID |
| POST | /api/files | Создать запись |
| PUT | /api/files/:id | Обновить запись |
| GET | /health | Проверить HTTP-приложение |
| GET | /health/db | Проверить PostgreSQL |

Учебный каталог хранит метаданные файлов (название, MIME-тип, размер и владелец); физическая загрузка бинарных файлов не реализована.
