# Практическая работа №8 — вариант 10

**Тема:** комплексная разработка и защита облачной информационной системы  
**Ресурс:** файловый каталог /api/files  
**Стек:** Node.js, Express, PostgreSQL, Render

Работа продолжает проект из папки practice-7. Код, сценарий API-проверок и конфигурация находятся в [practice-7](../practice-7/). Добавлена операция полного обновления записи PUT, реализованы чтение, создание и обновление, а база при запуске дополняется пятью демонстрационными объектами без дублирования.

- [Полный отчет и ответы для защиты](report-practical-work-8.md)
- [Исходный код сервера](../practice-7/server.js)
- [Сценарий API-проверок](../practice-7/check-api.ps1)
- [Публичное приложение](https://cloud-practice-7-variant-10.onrender.com)
- [Каталог API](https://cloud-practice-7-variant-10.onrender.com/api/files)
- [Проверка приложения](https://cloud-practice-7-variant-10.onrender.com/health)
- [Проверка PostgreSQL](https://cloud-practice-7-variant-10.onrender.com/health/db)

## Локальный запуск в Windows PowerShell

Из папки practice-7 выполните: npm.cmd install, затем задайте переменные окружения STUDENT_VARIANT='10' и DATABASE_URL='ваша строка подключения PostgreSQL', после чего выполните npm.cmd start.

Реальную строку подключения держите только в переменной окружения. Не добавляйте её в GitHub, README, отчет или скриншоты. В Render используется настроенный секрет DATABASE_URL.

Для проверки запустите powershell -ExecutionPolicy Bypass -File .\check-api.ps1 -BaseUrl http://localhost:3000. Сценарий проверяет список, поиск, 404, обновление PUT, неверный POST и обе проверки состояния. Корректный POST добавляет тестовую строку в базу.
