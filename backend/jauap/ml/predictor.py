"""Работа с обученной моделью XGBoost: вероятность фейка и объяснение решения."""
import json
from functools import cache
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix, hstack
from xgboost import DMatrix

from .features import CATEGORIES, feature_label, meta_features, text_of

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
        return hstack([csr_matrix(meta.values.astype(float)),
                       self.bundle["vectorizer"].transform(text_of(df))]).tocsr()

    def analyze(self, v: dict, top: int = 6):
        """Вероятность фейка и самые важные для решения признаки (SHAP-вклады XGBoost)."""
        X = self._matrix(v)
        model = self.bundle["model"]
        prob = float(model.predict_proba(X)[0, 1])
        contrib = model.get_booster().predict(DMatrix(X), pred_contribs=True)[0][:-1]
        order = np.argsort(-np.abs(contrib))[:top]
        reasons = [{"label": feature_label(self.bundle["feature_names"][i]),
                    "value": round(float(contrib[i]), 3)}
                   for i in order if abs(contrib[i]) > 0.01]
        return prob, reasons

    def status_for(self, prob: float) -> str:
        return "published" if prob < self.review_from else "review"

    def level(self, prob: float) -> dict:
        if prob >= self.fake_from:
            return {"code": "fake", "text": "Похожа на фейк"}
        if prob >= self.review_from:
            return {"code": "review", "text": "Нужна проверка"}
        return {"code": "live", "text": "Живая"}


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
