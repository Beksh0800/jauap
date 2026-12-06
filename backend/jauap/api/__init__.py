"""REST API. Все адреса начинаются с /api, все ответы — JSON."""
from flask import Blueprint

from ..security import require_json_for_writes
from . import applications, auth, complaints, meta, moderation, vacancies

api = Blueprint("api", __name__, url_prefix="/api")
api.before_request(require_json_for_writes)

for module in (auth, vacancies, applications, complaints, moderation, meta):
    api.register_blueprint(module.bp)
