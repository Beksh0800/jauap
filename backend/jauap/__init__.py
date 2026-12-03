"""Жауап — фабрика приложения Flask (REST API для React-клиента)."""
import logging

from flask import Flask

from .config import BACKEND_DIR, get_config
from .errors import register_error_handlers
from .extensions import db, limiter
from .ml.predictor import Predictor
from .security import set_security_headers


def create_app(config_name: str | None = None) -> Flask:
    app = Flask(__name__, instance_path=str(BACKEND_DIR / "instance"))
    app.config.from_object(get_config(config_name))
    app.json.ensure_ascii = False  # русский текст в JSON без \u-кодов
    app.json.sort_keys = False
    logging.basicConfig(level=logging.INFO)

    db.init_app(app)
    limiter.init_app(app)
    app.extensions["predictor"] = Predictor(
        app.config["MODEL_DIR"], app.config["REVIEW_FROM"], app.config["FAKE_FROM"])

    from .api import api
    app.register_blueprint(api)
    register_error_handlers(app)
    app.after_request(set_security_headers)

    from .seed import register_commands
    register_commands(app)

    from .spa import register_spa
    register_spa(app)  # собранный React-клиент, если есть frontend/dist

    with app.app_context():
        if not app.testing:
            BACKEND_DIR.joinpath("instance").mkdir(exist_ok=True)
        db.create_all()
    return app
