"""Работа с обученной моделью XGBoost: вероятность фейка и объяснение решения."""
import json
from functools import cache
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix, hstack
from xgboost import DMatrix

from ..i18n import category_value, t
from .features import CATEGORIES, meta_features, text_of
from .lexicon import bridge

FLAGS = ("has_company_logo", "has_questions", "telecommuting")
FIELDS = ("title", "company", "location", "salary_range", "company_profile", "description",
          "requirements", "benefits", "employment_type", "required_experience",
          "required_education") + FLAGS


class Predictor:
    """Загружается один раз при старте приложения, а не на каждый запрос."""

    def __init__(self, model_dir: Path, review_from: float, fake_from: float):
        self.bundle = joblib.load(model_dir / "model.joblib")
        self.info = json.loads((model_dir / "metrics.json").read_text(encoding="utf-8"))
        self.review_from, self.fake_from = review_from, fake_from

    def _matrix(self, v: dict):
        """Словарь с полями вакансии → матрица признаков (как при обучении)."""
        row = {f: v.get(f) or "" for f in FIELDS}
        for f in FLAGS:
            row[f] = int(bool(v.get(f)))
        for f in CATEGORIES:
            row[f] = row[f] or None
        df = pd.DataFrame([row])
        meta = meta_features(df).reindex(columns=self.bundle["meta_columns"], fill_value=0)
        # Русский/казахский текст переводится в слова модели через словарь (см. lexicon.py)
        text, found, language = bridge(text_of(df).iloc[0])
        X = hstack([csr_matrix(meta.values.astype(float)),
                    self.bundle["vectorizer"].transform([text])]).tocsr()
        return X, found, language

    def analyze(self, v: dict, top: int = 6):
        """Вероятность фейка, самые важные для решения признаки (SHAP-вклады XGBoost)
        и язык текста: {"language": "ru", "matched": 24} — сколько слов нашлось в словаре."""
        X, found, language = self._matrix(v)
        model = self.bundle["model"]
        prob = float(model.predict_proba(X)[0, 1])
        contrib = model.get_booster().predict(DMatrix(X), pred_contribs=True)[0][:-1]
        order = np.argsort(-np.abs(contrib))[:top]
        names, row = self.bundle["feature_names"], X[0].toarray()[0]
        # В базе хранится признак и его значение, а не готовая фраза: фраза собирается
        # при показе на языке пользователя (render_reasons)
        reasons = []
        for i in order:
            if abs(contrib[i]) <= 0.01:
                continue
            r = {"feature": names[i], "x": float(row[i]), "value": round(float(contrib[i]), 3)}
            word = names[i].removeprefix("word:")
            if names[i].startswith("word:") and word in found:
                r["source"] = found[word]  # исходное русское/казахское слово
            reasons.append(r)
        return prob, reasons, {"language": language, "matched": len(found)}

    def status_for(self, prob: float) -> str:
        return "published" if prob < self.review_from else "review"

    def level(self, prob: float) -> dict:
        code = "fake" if prob >= self.fake_from else "review" if prob >= self.review_from else "live"
        return {"code": code, "text": t(f"level_{code}")}


def reason_label(r: dict) -> str:
    """Признак вместе с его значением в этой вакансии: «Описание компании: нет»,
    «Слово «free» есть в тексте». Важно и отсутствие признака: модель учитывает и его."""
    if "feature" not in r:  # запись, сохранённая до перевода интерфейса: готовая фраза
        return r.get("label", "")
    name, x = r["feature"], r["x"]
    if name.startswith("word:"):
        word = name[5:]
        if r.get("source"):  # слово пришло из русского/казахского текста
            return t("word_bridged", source=r["source"], word=word)
        return t("word_present" if x else "word_absent", word=word)
    if "=" in name:  # one-hot: тип занятости, опыт, образование
        column, _, value = name.partition("=")
        label = f"{t(column)}: {category_value(value)}"
        return label if x else t("not_specified", label=label)
    if name.endswith("_words"):
        return f"{t(name)}: {int(x)}"
    return f"{t(name)}: {t('has') if x else t('has_not')}"


def render_reasons(reasons: list) -> list:
    return [{"label": reason_label(r), "value": r["value"]} for r in reasons or []]


@cache
def load_test_rows(csv_path: Path, test_ids_path: Path) -> pd.DataFrame:
    """Вакансии из тестовой выборки (модель их не видела). Читается с диска один раз."""
    df = pd.read_csv(csv_path)
    ids = set(json.loads(test_ids_path.read_text()))
    return df[df["job_id"].isin(ids)]


def row_to_vacancy(row) -> dict:
    v = {f: "" if pd.isna(row.get(f)) else str(row.get(f)) for f in FIELDS}
    for f in FLAGS:
        v[f] = v[f] in ("1", "True")
    v["company"] = ""  # в датасете нет названий компаний
    return v
