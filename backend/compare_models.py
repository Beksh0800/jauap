"""Сравнение 7 классификаторов на тех же 1031 признаках, что и в train.py.

Запуск из папки backend: python compare_models.py  (≈ 2–3 мин)
Результат: таблица в консоли и файл ../model/compare.json.
Основная модель сайта по-прежнему обучается в train.py; этот скрипт только сравнивает алгоритмы."""
import json, sys, time
from pathlib import Path
import numpy as np, pandas as pd
from scipy.sparse import csr_matrix, hstack
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.naive_bayes import MultinomialNB
from sklearn.neighbors import KNeighborsClassifier
from sklearn.svm import LinearSVC
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (accuracy_score, f1_score, precision_score, recall_score,
                             roc_auc_score, average_precision_score, confusion_matrix,
                             precision_recall_curve)
from sklearn.model_selection import train_test_split, StratifiedKFold, cross_val_score
from sklearn.preprocessing import MaxAbsScaler
from xgboost import XGBClassifier

BACK = Path(__file__).resolve().parent
sys.path.insert(0, str(BACK))
from jauap.ml.features import meta_features, text_of

df = pd.read_csv(BACK.parent / "data" / "fake_job_postings.csv")
y = df["fraudulent"]
tr, te, ytr, yte = train_test_split(df, y, test_size=0.2, stratify=y, random_state=42)
vec = TfidfVectorizer(max_features=1000, stop_words="english", min_df=3)
Xtr = hstack([csr_matrix(meta_features(tr).values.astype(float)), vec.fit_transform(text_of(tr))]).tocsr()
Xte = hstack([csr_matrix(meta_features(te).values.astype(float)), vec.transform(text_of(te))]).tocsr()
sc = MaxAbsScaler().fit(Xtr); Str, Ste = sc.transform(Xtr), sc.transform(Xte)
spw = (ytr == 0).sum() / (ytr == 1).sum()

models = {
    "Naive Bayes": (MultinomialNB(alpha=0.1), True),
    "Логистикалық регрессия": (LogisticRegression(max_iter=3000, class_weight="balanced"), True),
    "KNN (k=5)": (KNeighborsClassifier(n_neighbors=5, metric="cosine"), True),
    "SVM (сызықтық)": (LinearSVC(class_weight="balanced", C=0.5, max_iter=5000), True),
    "Шешім ағашы": (DecisionTreeClassifier(class_weight="balanced", random_state=42), False),
    "Random Forest": (RandomForestClassifier(n_estimators=300, class_weight="balanced_subsample",
                                             n_jobs=-1, random_state=42), False),
    "XGBoost": (XGBClassifier(n_estimators=300, max_depth=6, learning_rate=0.1, scale_pos_weight=spw,
                              eval_metric="logloss", random_state=42, n_jobs=-1), False),
}
res = {}
for name, (m, scaled) in models.items():
    A, B = (Str, Ste) if scaled else (Xtr, Xte)
    t = time.time(); m.fit(A, ytr); fit_t = time.time() - t
    p = m.predict(B)
    s = m.decision_function(B) if not hasattr(m, "predict_proba") else m.predict_proba(B)[:, 1]
    res[name] = dict(Accuracy=accuracy_score(yte, p), Precision=precision_score(yte, p, zero_division=0),
                     Recall=recall_score(yte, p), F1=f1_score(yte, p), ROC_AUC=roc_auc_score(yte, s),
                     PR_AUC=average_precision_score(yte, s), fit_s=fit_t, cm=confusion_matrix(yte, p).tolist())
    print(f"{name:24s}", {k: round(v, 3) for k, v in res[name].items() if k != "cm"}, flush=True)

xgb = models["XGBoost"][0]
prob = xgb.predict_proba(Xte)[:, 1]
thr = []
for t in [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]:
    p = (prob >= t).astype(int); cm = confusion_matrix(yte, p)
    thr.append(dict(t=t, P=precision_score(yte, p), R=recall_score(yte, p), F1=f1_score(yte, p),
                    fp=int(cm[0, 1]), tp=int(cm[1, 1])))
    print("thr", thr[-1])

# гиперпараметрлер: max_depth
depth = []
for d in [2, 4, 6, 8, 10]:
    m = XGBClassifier(n_estimators=300, max_depth=d, learning_rate=0.1, scale_pos_weight=spw,
                      eval_metric="logloss", random_state=42, n_jobs=-1).fit(Xtr, ytr)
    depth.append(dict(d=d, F1=f1_score(yte, m.predict(Xte))))
    print("depth", depth[-1])
# scale_pos_weight әсері
nospw = XGBClassifier(n_estimators=300, max_depth=6, learning_rate=0.1, eval_metric="logloss",
                      random_state=42, n_jobs=-1).fit(Xtr, ytr)
pn = nospw.predict(Xte)
noweight = dict(P=precision_score(yte, pn), R=recall_score(yte, pn), F1=f1_score(yte, pn))
print("no spw", noweight)
# 5-fold CV, XGB vs RF vs LogReg (F1) на обучающей выборке
skf = StratifiedKFold(5, shuffle=True, random_state=42)
cv = {}
for name in ["Логистикалық регрессия", "Random Forest", "XGBoost"]:
    m, scaled = models[name]
    sc_ = cross_val_score(m, Str if scaled else Xtr, ytr, cv=skf, scoring="f1", n_jobs=1)
    cv[name] = dict(mean=sc_.mean(), std=sc_.std()); print("cv", name, cv[name])
fn = ["has_company_logo", "has_questions", "telecommuting", "has_salary", "has_company_profile",
      "has_requirements", "has_benefits", "description_words", "company_profile_words"]
names = list(meta_features(tr.head(2)).columns) + [f"word:{w}" for w in vec.get_feature_names_out()]
imp = pd.Series(xgb.feature_importances_, index=names).nlargest(12)
print(imp)
json.dump(dict(res=res, thr=thr, depth=depth, noweight=noweight, cv=cv, spw=spw,
               imp=imp.round(4).to_dict()), open(BACK.parent / "model" / "compare.json", "w", encoding="utf-8"),
          ensure_ascii=False, indent=1, default=float)
