"""Расширения Flask создаются здесь один раз и подключаются в create_app()."""
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()
limiter = Limiter(get_remote_address)  # ограничение частоты запросов по IP
