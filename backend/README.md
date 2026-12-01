# Жауап — бэкенд (REST API)

Flask + SQLAlchemy + XGBoost. Клиент (React) общается с сервером только через JSON-API `/api/...`.

## Запуск

```
pip install -r requirements.txt
flask --app run seed      # демо-данные: 3 пользователя и 32 вакансии (нужен ../data/fake_job_postings.csv)
python run.py             # http://127.0.0.1:5000/api/health
python -m pytest -q       # тесты
```

Демо-пользователи (пароль `demo12345`): `moderator@jauap.kz`, `employer@jauap.kz`, `seeker@jauap.kz`.
Пересоздать базу: `flask --app run seed --reset`.

Переменные окружения: `SECRET_KEY` (обязательна при `JAUAP_ENV=production`), `DATABASE_URL`
(по умолчанию SQLite `instance/jauap.db`; для PostgreSQL — `postgresql://user:pass@host/db`).

## Структура

```
run.py                 точка входа
jauap/__init__.py      create_app(): собирает приложение
jauap/config.py        настройки (dev / testing / production)
jauap/models.py        таблицы: User, Vacancy, Application
jauap/security.py      сессия, роли (@login_required), защита от CSRF, заголовки
jauap/validation.py    проверка входных данных
jauap/errors.py        единый формат ошибок {"error": "..."}
jauap/ml/              признаки и модель XGBoost (Predictor)
jauap/api/             маршруты API по модулям
jauap/seed.py          команда заполнения демо-данными
tests/                 pytest
```

## API

| Метод и адрес | Кто | Что делает |
|---|---|---|
| `POST /api/auth/register` | все | регистрация соискателя или работодателя |
| `POST /api/auth/login` · `logout` · `GET /me` | все | вход, выход, текущий пользователь |
| `GET /api/vacancies?q=&employment_type=&remote=1&sort=new\|trust&page=` | все | лента опубликованных вакансий |
| `GET /api/vacancies/<id>` | все* | карточка + «почему модель так решила» |
| `POST /api/vacancies` | работодатель | создать вакансию; модель решает: публиковать или на модерацию |
| `DELETE /api/vacancies/<id>` | автор | удалить свою вакансию |
| `GET /api/vacancies/mine` | работодатель | свои вакансии со счётчиками откликов |
| `POST /api/predict` | работодатель | проверить вакансию до публикации (не сохраняет) |
| `GET /api/examples/real\|fake` | работодатель | пример вакансии из тестовой выборки (для демонстрации) |
| `POST /api/vacancies/<id>/applications` | соискатель | откликнуться |
| `GET /api/applications/mine` | соискатель | мои отклики и ответы |
| `GET /api/vacancies/<id>/applications` | автор вакансии | отклики на вакансию |
| `PATCH /api/applications/<id>` | автор вакансии | ответить: `invited` / `declined` + текст |
| `GET /api/moderation?status=review\|rejected\|approved` | модератор | очередь модерации |
| `PATCH /api/moderation/<id>` | модератор | `approved` / `rejected` (с причиной) |
| `GET /api/stats` · `GET /api/health` | все | счётчики, метрики модели · проверка сервера |

\* вакансию на модерации видят только её автор и модератор.

Коды ответов: 200/201/204 — успех, 401 — не вошёл, 403 — нет прав, 404 — не найдено,
409 — конфликт (e-mail занят, повторный отклик), 415 — не JSON, 422 — ошибки в полях, 429 — слишком часто.

## Безопасность

- Пароли хранятся только как хеш (scrypt с солью, `werkzeug.security`).
- Сессия — подписанная cookie `HttpOnly` + `SameSite=Lax` (+ `Secure` в production).
- CSRF: изменяющие запросы принимаются только как JSON; CORS не включён.
- Роли и владение проверяются на сервере (чужую вакансию или отклик не увидеть и не изменить).
- SQL-инъекции исключены: запросы строит ORM с параметрами.
- Ограничение частоты: вход 10/мин, регистрация 5/мин, проверка моделью 30/мин, отклики 20/час.
- Проверка всех полей (длина, допустимые значения), лимит тела запроса 64 КБ.
- Заголовки: `X-Content-Type-Options`, `X-Frame-Options`, `Content-Security-Policy`, `Cache-Control: no-store`.
- Ошибки сервера не раскрывают подробности клиенту (только в лог).

## Фронтенд (React + Vite)

```
cd ../frontend
npm install
npm run dev               # http://localhost:5173 (запросы /api уходят на Flask :5000)
```
Бэкенд (`python run.py`) должен быть запущен.
