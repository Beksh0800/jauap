"""Обучение моделей: логистическая регрессия и XGBoost.

Запуск из папки backend: python train.py (≈1 мин). Нужен matplotlib: pip install -r requirements-train.txt
Создаёт model/model.joblib, model/metrics.json, model/test_ids.json и графики в docs/img/.
"""
import json
from pathlib import Path

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix, hstack
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (ConfusionMatrixDisplay, accuracy_score, confusion_matrix,
                             f1_score, precision_score, recall_score)
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import MaxAbsScaler
from xgboost import XGBClassifier

from jauap.ml.features import feature_label, meta_features, text_of

ROOT = Path(__file__).resolve().parent.parent  # корень проекта: data/, model/, docs/
MODEL_DIR = ROOT / "model"
IMG_DIR = ROOT / "docs" / "img"
MODEL_DIR.mkdir(exist_ok=True)
IMG_DIR.mkdir(parents=True, exist_ok=True)

# 1. Загрузка данных
df = pd.read_csv(ROOT / "data" / "fake_job_postings.csv")
y = df["fraudulent"]
print("Вакансий:", len(df), "| фейковых:", y.sum(), f"({y.mean():.1%})")
print("Пропуски по столбцам:\n", df.isna().sum()[df.isna().sum() > 0])

# 2. Разбиение 80/20 с сохранением доли фейков (stratify)
train_df, test_df, y_train, y_test = train_test_split(
    df, y, test_size=0.2, stratify=y, random_state=42)

# 3. Признаки: числовые + TF-IDF по тексту (1000 самых частых слов)
vectorizer = TfidfVectorizer(max_features=1000, stop_words="english", min_df=3)
tfidf_train = vectorizer.fit_transform(text_of(train_df))
tfidf_test = vectorizer.transform(text_of(test_df))
meta_train, meta_test = meta_features(train_df), meta_features(test_df)

X_train = hstack([csr_matrix(meta_train.values.astype(float)), tfidf_train]).tocsr()
X_test = hstack([csr_matrix(meta_test.values.astype(float)), tfidf_test]).tocsr()
feature_names = list(meta_train.columns) + [f"word:{w}" for w in vectorizer.get_feature_names_out()]
print("Признаков:", X_train.shape[1])

# 4. Модель 1 — логистическая регрессия (признаки масштабируются)
scaler = MaxAbsScaler().fit(X_train)
logreg = LogisticRegression(max_iter=3000, class_weight="balanced")
logreg.fit(scaler.transform(X_train), y_train)

# 5. Модель 2 — XGBoost; scale_pos_weight компенсирует дисбаланс классов
spw = (y_train == 0).sum() / (y_train == 1).sum()
xgb = XGBClassifier(n_estimators=300, max_depth=6, learning_rate=0.1,
                    scale_pos_weight=spw, eval_metric="logloss", random_state=42)
xgb.fit(X_train, y_train)
print(f"scale_pos_weight = {spw:.1f}")

# 6. Оценка на тестовой выборке
preds = {
    "Логистическая регрессия": logreg.predict(scaler.transform(X_test)),
    "XGBoost": xgb.predict(X_test),
    "Всегда «живая»": np.zeros(len(y_test), dtype=int),  # для сравнения: почему Accuracy обманывает
}
metrics = {}
for name, p in preds.items():
    metrics[name] = {
        "Accuracy": round(accuracy_score(y_test, p), 3),
        "Precision": round(precision_score(y_test, p, zero_division=0), 3),
        "Recall": round(recall_score(y_test, p), 3),
        "F1": round(f1_score(y_test, p), 3),
        "cm": confusion_matrix(y_test, p).tolist(),
    }
    print(name, {k: v for k, v in metrics[name].items() if k != "cm"})

# 7. Графики
for name, file in [("Логистическая регрессия", "cm_logreg.png"), ("XGBoost", "cm_xgb.png")]:
    fig, ax = plt.subplots(figsize=(4.2, 3.6))
    ConfusionMatrixDisplay(np.array(metrics[name]["cm"]), display_labels=["Живая", "Фейк"]).plot(
        ax=ax, cmap="Blues", colorbar=False)
    ax.set_title(name)
    ax.set_xlabel("Предсказание")
    ax.set_ylabel("Факт")
    fig.tight_layout()
    fig.savefig(IMG_DIR / file, dpi=120)
    plt.close(fig)

fig, ax = plt.subplots(figsize=(7, 3.6))
names = ["Accuracy", "Precision", "Recall", "F1"]
x = np.arange(len(names))
for i, model in enumerate(["Логистическая регрессия", "XGBoost"]):
    vals = [metrics[model][m] for m in names]
    bars = ax.bar(x + (i - 0.5) * 0.38, vals, 0.38, label=model)
    ax.bar_label(bars, fmt="%.2f", fontsize=8)
ax.set_xticks(x, names)
ax.set_ylim(0, 1.1)
ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.1), ncol=2, frameon=False)
ax.set_title("Сравнение моделей (класс «фейк»)")
fig.tight_layout()
fig.savefig(IMG_DIR / "compare.png", dpi=120)
plt.close(fig)

importance = pd.Series(xgb.feature_importances_, index=feature_names).nlargest(15)[::-1]
fig, ax = plt.subplots(figsize=(7, 5))
ax.barh([feature_label(n) for n in importance.index], importance.values, color="#0b6e63")
ax.set_title("XGBoost: 15 самых важных признаков")
fig.tight_layout()
fig.savefig(IMG_DIR / "importance.png", dpi=120)
plt.close(fig)

# 8. Сохранение модели и результатов
joblib.dump({"vectorizer": vectorizer, "model": xgb, "meta_columns": list(meta_train.columns),
             "feature_names": feature_names}, MODEL_DIR / "model.joblib")
info = {"rows": len(df), "fake": int(y.sum()), "train": len(train_df), "test": len(test_df),
        "n_features": X_train.shape[1], "scale_pos_weight": round(float(spw), 1), "metrics": metrics}
(MODEL_DIR / "metrics.json").write_text(json.dumps(info, ensure_ascii=False, indent=2), encoding="utf-8")
(MODEL_DIR / "test_ids.json").write_text(json.dumps(test_df["job_id"].tolist()), encoding="utf-8")
print("Готово: model/model.joblib, model/metrics.json, model/test_ids.json, docs/img/*.png")
