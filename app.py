"""Жауап — веб-приложение для проверки вакансий. Запуск: python app.py → http://127.0.0.1:5000"""
import html
import json
import sqlite3
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from flask import Flask, abort, redirect, render_template, request, url_for
from scipy.sparse import csr_matrix, hstack
from xgboost import DMatrix

from features import CATEGORIES, feature_label, meta_features, text_of

HERE = Path(__file__).parent
DB_PATH = HERE / "jauap.db"
bundle = joblib.load(HERE / "model" / "model.joblib")
INFO = json.loads((HERE / "model" / "metrics.json").read_text(encoding="utf-8"))

# Пороги вероятности фейка: ниже 0.3 — публикуем сразу, выше — на проверку модератору
REVIEW_FROM, FAKE_FROM = 0.3, 0.7

FIELDS = ["title", "company", "location", "salary_range", "company_profile", "description",
          "requirements", "benefits", "employment_type", "required_experience",
          "required_education", "has_company_logo", "has_questions", "telecommuting"]

app = Flask(__name__)


# ---------- База данных ----------
def db():
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    return con


def init_db():
    with db() as con:
        con.execute(f"""CREATE TABLE IF NOT EXISTS vacancies (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            {', '.join(f + ' TEXT' for f in FIELDS)},
            fake_prob REAL, status TEXT,
            created_at TEXT DEFAULT (datetime('now', 'localtime')))""")
        if con.execute("SELECT COUNT(*) FROM vacancies").fetchone()[0] == 0:
            seed(con)


def seed(con):
    """Демо-данные: вакансии из тестовой выборки (модель их не видела при обучении)."""
    df = pd.read_csv(HERE / "data" / "fake_job_postings.csv")
    test = df[df["job_id"].isin(json.loads((HERE / "model" / "test_ids.json").read_text()))]
    sample = pd.concat([test[test.fraudulent == 0].sample(24, random_state=1),
                        test[test.fraudulent == 1].sample(8, random_state=1)]).sample(frac=1, random_state=2)
    for _, row in sample.iterrows():
        v = {f: ("" if pd.isna(row.get(f)) else str(row.get(f))) for f in FIELDS}
        v["company"] = ""
        save(con, v)


def save(con, v):
    p = predict(v)[0]
    status = "published" if p < REVIEW_FROM else "review"
    cur = con.execute(
        f"INSERT INTO vacancies ({', '.join(FIELDS)}, fake_prob, status) "
        f"VALUES ({', '.join('?' * (len(FIELDS) + 2))})",
        [v[f] for f in FIELDS] + [p, status])
    return cur.lastrowid


# ---------- Модель ----------
def to_frame(v):
    """Словарь с полями формы → DataFrame в формате датасета."""
    row = {f: v.get(f, "") for f in FIELDS}
    for f in ["has_company_logo", "has_questions", "telecommuting"]:
        row[f] = int(str(row[f]) in ("1", "on", "True"))
    for f in CATEGORIES:
        row[f] = row[f] or None
    return pd.DataFrame([row])


def predict(v):
    """Вероятность фейка и матрица признаков."""
    df = to_frame(v)
    meta = meta_features(df).reindex(columns=bundle["meta_columns"], fill_value=0)
    X = hstack([csr_matrix(meta.values.astype(float)),
                bundle["vectorizer"].transform(text_of(df))]).tocsr()
    return float(bundle["model"].predict_proba(X)[0, 1]), X


def explain(v, top=6):
    """Вклад признаков в решение (SHAP-значения, встроенные в XGBoost)."""
    _, X = predict(v)
    contrib = bundle["model"].get_booster().predict(DMatrix(X), pred_contribs=True)[0][:-1]
    order = np.argsort(-np.abs(contrib))[:top]
    return [{"label": feature_label(bundle["feature_names"][i]), "value": float(contrib[i])}
            for i in order if abs(contrib[i]) > 0.01]


def level(p):
    if p >= FAKE_FROM:
        return {"text": "Похожа на фейк", "color": "danger"}
    if p >= REVIEW_FROM:
        return {"text": "Нужна проверка", "color": "warning"}
    return {"text": "Живая", "color": "success"}


app.jinja_env.globals.update(level=level)
app.jinja_env.filters["unescape"] = html.unescape  # в датасете встречается «&amp;»


@app.context_processor
def counts():
    """Счётчики для шапки и главной страницы."""
    with db() as con:
        rows = dict(con.execute("SELECT status, COUNT(*) FROM vacancies GROUP BY status").fetchall())
    return {"counts": {"live": rows.get("published", 0) + rows.get("approved", 0),
                       "review": rows.get("review", 0), "rejected": rows.get("rejected", 0)},
            "best": INFO["metrics"]["XGBoost"]}


# ---------- Страницы ----------
@app.route("/")
def index():
    q = request.args.get("q", "").strip()
    sql = "SELECT * FROM vacancies WHERE status IN ('published', 'approved')"
    args = []
    if q:
        sql += " AND (title LIKE ? OR location LIKE ?)"
        args = [f"%{q}%"] * 2
    with db() as con:
        rows = con.execute(sql + " ORDER BY id DESC", args).fetchall()
    return render_template("index.html", vacancies=rows, q=q)


@app.route("/vacancy/<int:vid>")
def vacancy(vid):
    with db() as con:
        v = con.execute("SELECT * FROM vacancies WHERE id = ?", [vid]).fetchone()
    if v is None:
        abort(404)
    return render_template("vacancy.html", v=v, reasons=explain(dict(v)))


@app.route("/add", methods=["GET", "POST"])
def add():
    if request.method == "POST":
        v = {f: request.form.get(f, "").strip() for f in FIELDS}
        if not v["title"] or not v["description"]:
            return render_template("add.html", v=v, cats=CATEGORIES,
                                   error="Заполните название и описание вакансии.")
        with db() as con:
            vid = save(con, v)
        return redirect(url_for("vacancy", vid=vid, new=1))
    v = {}
    example = request.args.get("example")
    if example in ("real", "fake"):  # для демонстрации: заполнить форму примером из датасета
        df = pd.read_csv(HERE / "data" / "fake_job_postings.csv")
        test = df[df["job_id"].isin(json.loads((HERE / "model" / "test_ids.json").read_text()))]
        row = test[test.fraudulent == (example == "fake")].sample(1).iloc[0]
        v = {f: ("" if pd.isna(row.get(f)) else str(row.get(f))) for f in FIELDS}
    return render_template("add.html", v=v, cats=CATEGORIES, error=None)


@app.route("/moderation")
def moderation():
    with db() as con:
        rows = con.execute("SELECT * FROM vacancies WHERE status = 'review' "
                           "ORDER BY fake_prob DESC").fetchall()
        rejected = con.execute("SELECT * FROM vacancies WHERE status = 'rejected' "
                               "ORDER BY id DESC").fetchall()
    return render_template("moderation.html", vacancies=rows, rejected=rejected)


@app.post("/moderation/<int:vid>/<action>")
def moderate(vid, action):
    if action not in ("approved", "rejected"):
        abort(400)
    with db() as con:
        con.execute("UPDATE vacancies SET status = ? WHERE id = ?", [action, vid])
    return redirect(url_for("moderation"))


@app.route("/model")
def model_page():
    return render_template("model.html", info=INFO)


init_db()

if __name__ == "__main__":
    app.run(debug=True)
