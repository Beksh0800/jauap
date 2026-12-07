"""Настройки приложения. Секреты и адрес базы берутся из переменных окружения."""
import os
from datetime import timedelta
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent  # корень проекта: здесь model/, data/ и frontend/


def database_url(url: str) -> str:
    """postgresql://… → postgresql+psycopg://…: SQLAlchemy по умолчанию ищет старый драйвер psycopg2,
    а в requirements.txt — psycopg 3. Адреса SQLite не меняются."""
    for prefix in ("postgresql://", "postgres://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY", "dev-only-secret-change-me")
    SQLALCHEMY_DATABASE_URI = database_url(os.environ.get(
        "DATABASE_URL", f"sqlite:///{BACKEND_DIR / 'instance' / 'jauap.db'}"))

    MODEL_DIR = Path(os.environ.get("MODEL_DIR", ROOT_DIR / "model"))
    DATA_CSV = ROOT_DIR / "data" / "fake_job_postings.csv"
    # Переводы демо-вакансий на ru/kk: по файлу на вакансию, оригинал рядом с переводом
    DEMO_TRANSLATIONS = ROOT_DIR / "tool" / "demo_translations"

    # Пороги вероятности фейка: ниже 0.3 — публикуем сразу, от 0.3 — на модерацию,
    # от 0.7 — «похожа на фейк»
    REVIEW_FROM = 0.3
    FAKE_FROM = 0.7
    GHOST_DAYS = 7  # «призрачная» вакансия: на отклики не отвечают дольше 7 дней

    # Cookie сессии: недоступна из JS (HttpOnly) и не уходит с чужих сайтов (SameSite)
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = False
    PERMANENT_SESSION_LIFETIME = timedelta(days=7)

    MAX_CONTENT_LENGTH = 64 * 1024  # запрос больше 64 КБ отклоняется (413)
    RATELIMIT_STORAGE_URI = "memory://"
    JSON_SORT_KEYS = False


class TestConfig(Config):
    TESTING = True
    SECRET_KEY = "test-secret"
    # По умолчанию — база в памяти, для каждого теста новая. TEST_DATABASE_URL=postgresql://…
    # запускает те же тесты на PostgreSQL (так делает CI); таблицы пересоздаются в каждом тесте.
    SQLALCHEMY_DATABASE_URI = database_url(os.environ.get("TEST_DATABASE_URL", "sqlite://"))
    RATELIMIT_ENABLED = False


class ProductionConfig(Config):
    SESSION_COOKIE_SECURE = True  # cookie только по HTTPS


def get_config(name: str | None = None):
    name = name or os.environ.get("JAUAP_ENV", "development")
    if name == "production":
        if not os.environ.get("SECRET_KEY"):
            raise RuntimeError("В production нужно задать переменную окружения SECRET_KEY")
        return ProductionConfig
    return {"testing": TestConfig}.get(name, Config)
