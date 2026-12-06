"""Выгрузка демо-вакансий для перевода: python tool/export_demo.py
Пишет tool/demo_source.json: job_id и текстовые поля 110 демо-вакансий (той же выборкой, что seed)."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from jauap import create_app  # noqa: E402
from jauap.seed import demo_sample  # noqa: E402

TEXT = ("title", "description", "requirements", "benefits", "company_profile")

app = create_app()
with app.app_context():
    real, fake = demo_sample(app.config)
    rows = []
    for part, kind in ((real, "real"), (fake, "fake")):
        for _, row in part.iterrows():
            item = {"job_id": int(row["job_id"]), "kind": kind}
            for f in TEXT:
                value = row.get(f)
                item[f] = "" if value is None or value != value else str(value)  # NaN → ""
            rows.append(item)

out = ROOT / "tool" / "demo_source.json"
out.write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
chars = sum(len(r[f]) for r in rows for f in TEXT)
print(f"{len(rows)} вакансий, {chars} символов текста → {out}")
