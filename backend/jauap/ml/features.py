"""Признаки вакансии. Один и тот же код используется при обучении (train.py) и в приложении (predictor.py)."""
import pandas as pd

TEXT_FIELDS = ["title", "company_profile", "description", "requirements", "benefits"]

# Варианты выпадающих списков (как в датасете)
EMPLOYMENT_TYPES = ["Full-time", "Part-time", "Contract", "Temporary", "Other"]
EXPERIENCE = ["Internship", "Entry level", "Associate", "Mid-Senior level",
              "Director", "Executive", "Not Applicable"]
EDUCATION = ["High School or equivalent", "Associate Degree", "Bachelor's Degree",
             "Master's Degree", "Doctorate", "Certification", "Professional",
             "Vocational", "Some College Coursework Completed", "Unspecified"]

CATEGORIES = {
    "employment_type": EMPLOYMENT_TYPES,
    "required_experience": EXPERIENCE,
    "required_education": EDUCATION,
}

# Понятные названия признаков для страницы «почему модель так решила»
META_NAMES = {
    "has_company_logo": "Логотип компании",
    "has_questions": "Вопросы к кандидату",
    "telecommuting": "Удалённая работа",
    "has_salary": "Указана зарплата",
    "has_company_profile": "Описание компании",
    "has_requirements": "Указаны требования",
    "has_benefits": "Указаны условия и бонусы",
    "description_words": "Длина описания (слов)",
    "company_profile_words": "Длина описания компании (слов)",
}


def text_of(df: pd.DataFrame) -> pd.Series:
    """Весь текст вакансии одной строкой — для TF-IDF."""
    return df[TEXT_FIELDS].fillna("").agg(" ".join, axis=1)


def meta_features(df: pd.DataFrame) -> pd.DataFrame:
    """Числовые признаки: есть/нет (0/1), длина текста и one-hot для категорий."""
    t = lambda c: df[c].fillna("").astype(str).str.strip()
    X = pd.DataFrame({
        "has_company_logo": df["has_company_logo"].astype(int),
        "has_questions": df["has_questions"].astype(int),
        "telecommuting": df["telecommuting"].astype(int),
        "has_salary": (t("salary_range") != "").astype(int),
        "has_company_profile": (t("company_profile") != "").astype(int),
        "has_requirements": (t("requirements") != "").astype(int),
        "has_benefits": (t("benefits") != "").astype(int),
        "description_words": t("description").str.split().str.len(),
        "company_profile_words": t("company_profile").str.split().str.len(),
    }, index=df.index)
    for col, values in CATEGORIES.items():
        for v in values:
            X[f"{col}={v}"] = (df[col] == v).astype(int)
    return X


def feature_label(name: str) -> str:
    """Название признака по-русски."""
    if name in META_NAMES:
        return META_NAMES[name]
    if name.startswith("word:"):
        return f"Слово «{name[5:]}» в тексте"
    col, _, value = name.partition("=")
    titles = {"employment_type": "Тип занятости", "required_experience": "Опыт",
              "required_education": "Образование"}
    return f"{titles.get(col, col)}: {value}"
