# Жауап — клиент (React)

React 19 + Vite + React Router. Клиент общается с сервером только через JSON-API `/api/...`
(описание API: [../backend/README.md](../backend/README.md)).

## Команды

```
npm install
npm run dev       # http://localhost:5173, запросы /api уходят на Flask :5000 (нужен python run.py)
npm run build     # сборка в dist/: её раздаёт Flask на :5000, Node.js для запуска не нужен
npm run lint      # oxlint
```

## Структура

```
src/main.jsx           точка входа
src/App.jsx            шапка и маршруты страниц
src/api.js             fetch-обёртка: JSON, cookie сессии, ошибки
src/auth.jsx           AuthProvider (сессия) и RequireRole (страница только для роли)
src/auth-context.js    useAuth() и стартовая страница для каждой роли
src/pages/             страницы: лента, вакансия, вход/регистрация, кабинеты, модерация, сводка
src/components/        общие элементы: поле формы, индекс доверия, гистограмма и др.
src/index.css          стили
```

Права доступа на клиенте нужны только для удобства. Настоящая проверка ролей выполняется на сервере.
