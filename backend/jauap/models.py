"""Таблицы базы данных (SQLAlchemy ORM): пользователи, вакансии, отклики."""
from datetime import datetime

from werkzeug.security import check_password_hash, generate_password_hash

from .extensions import db
from .i18n import lang, t

ROLES = ("seeker", "employer", "moderator")  # соискатель, работодатель, модератор

# Статусы вакансии: published — опубликована сразу (модель не нашла подозрений),
# review — ждёт модератора, approved — одобрена модератором, rejected — отклонена
LIVE_STATUSES = ("published", "approved")

# Поля, у которых бывает перевод (демо-вакансии из англоязычного датасета)
TRANSLATED_FIELDS = ("title", "description", "requirements", "benefits", "company_profile")

# Статусы отклика: sent — отправлен, invited — приглашён, declined — отказ
APPLICATION_STATUSES = ("sent", "invited", "declined")

# Причины жалобы соискателя на опубликованную вакансию (тексты — в i18n.py)
COMPLAINT_REASONS = ("payment", "no_company", "too_good", "ghost", "other")


def now():
    return datetime.now().replace(microsecond=0)


class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    name = db.Column(db.String(80), nullable=False)
    role = db.Column(db.String(20), nullable=False)
    company = db.Column(db.String(120), default="")
    created_at = db.Column(db.DateTime, default=now)

    def set_password(self, password: str):
        self.password_hash = generate_password_hash(password)  # scrypt + соль

    def check_password(self, password: str) -> bool:
        return check_password_hash(self.password_hash, password)

    def to_dict(self):
        return {"id": self.id, "email": self.email, "name": self.name,
                "role": self.role, "company": self.company}


class Vacancy(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    employer_id = db.Column(db.Integer, db.ForeignKey("user.id"), index=True)

    title = db.Column(db.String(150), nullable=False)
    company = db.Column(db.String(120), default="")
    location = db.Column(db.String(120), default="")
    salary_range = db.Column(db.String(60), default="")
    company_profile = db.Column(db.Text, default="")
    description = db.Column(db.Text, nullable=False)
    requirements = db.Column(db.Text, default="")
    benefits = db.Column(db.Text, default="")
    employment_type = db.Column(db.String(40), default="")
    required_experience = db.Column(db.String(40), default="")
    required_education = db.Column(db.String(60), default="")
    has_company_logo = db.Column(db.Boolean, default=False)
    has_questions = db.Column(db.Boolean, default=False)
    telecommuting = db.Column(db.Boolean, default=False)

    # Результат модели считается один раз при создании и хранится в базе
    fake_prob = db.Column(db.Float, nullable=False)
    reasons = db.Column(db.JSON, default=list)
    # True — модель сама отправила вакансию модератору (вероятность ≥ порога).
    # Нужно для оценки модели на практике: сравниваем её решение с решением человека.
    flagged = db.Column(db.Boolean, default=False, nullable=False)

    status = db.Column(db.String(20), nullable=False, index=True)
    moderator_comment = db.Column(db.String(500), default="")
    moderated_at = db.Column(db.DateTime)
    created_at = db.Column(db.DateTime, default=now)

    employer = db.relationship("User")
    applications = db.relationship("Application", back_populates="vacancy",
                                   cascade="all, delete-orphan")
    complaints = db.relationship("Complaint", back_populates="vacancy",
                                 cascade="all, delete-orphan")
    saved_by = db.relationship("SavedVacancy", cascade="all, delete-orphan")
    # Переводы текста (только у демо-вакансий из датасета); selectin — одним запросом на список
    translations = db.relationship("VacancyTranslation", cascade="all, delete-orphan",
                                   lazy="selectin")

    TEXT_FIELDS = ("title", "company", "location", "salary_range", "company_profile",
                   "description", "requirements", "benefits", "employment_type",
                   "required_experience", "required_education")
    FLAG_FIELDS = ("has_company_logo", "has_questions", "telecommuting")

    @property
    def is_live(self):
        return self.status in LIVE_STATUSES

    def translated(self, fields=TRANSLATED_FIELDS) -> dict:
        """Перевод на язык запроса: {"title": "...", ...}. Модель и форма правки работают
        с оригиналом, перевод нужен только для показа."""
        want = lang()
        return {tr.field: tr.text for tr in self.translations
                if tr.lang == want and tr.field in fields}

    def shown(self, field: str) -> str:
        return self.translated((field,)).get(field) or getattr(self, field)

    def ml_input(self) -> dict:
        """Поля вакансии в том виде, в каком их ждёт модель."""
        return {f: getattr(self, f) for f in self.TEXT_FIELDS + self.FLAG_FIELDS}

    def to_dict(self, full=False):
        d = {"id": self.id, "title": self.title, "company": self.company,
             "location": self.location, "salary_range": self.salary_range,
             "employment_type": self.employment_type, "telecommuting": self.telecommuting,
             "fake_prob": round(self.fake_prob, 3), "status": self.status,
             "flagged": self.flagged,
             "created_at": self.created_at.isoformat() if self.created_at else None}
        if full:
            d.update({f: getattr(self, f) for f in self.TEXT_FIELDS + self.FLAG_FIELDS})
            d.update(reasons=self.reasons or [], moderator_comment=self.moderator_comment,
                     employer_id=self.employer_id,
                     moderated_at=self.moderated_at.isoformat() if self.moderated_at else None)
        return d


class Application(db.Model):
    """Отклик соискателя. Идея «Жауап»: работодатель обязан ответить на каждый отклик."""
    __table_args__ = (db.UniqueConstraint("vacancy_id", "seeker_id"),)  # один отклик на вакансию

    id = db.Column(db.Integer, primary_key=True)
    vacancy_id = db.Column(db.Integer, db.ForeignKey("vacancy.id"), nullable=False, index=True)
    seeker_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    cover_letter = db.Column(db.Text, default="")
    status = db.Column(db.String(20), default="sent", nullable=False)
    reply = db.Column(db.Text, default="")
    created_at = db.Column(db.DateTime, default=now)
    replied_at = db.Column(db.DateTime)

    vacancy = db.relationship("Vacancy", back_populates="applications")
    seeker = db.relationship("User")

    def to_dict(self):
        return {"id": self.id, "vacancy_id": self.vacancy_id,
                "vacancy_title": self.vacancy.shown("title") if self.vacancy else None,
                "seeker": {"id": self.seeker.id, "name": self.seeker.name,
                           "email": self.seeker.email} if self.seeker else None,
                "cover_letter": self.cover_letter, "status": self.status, "reply": self.reply,
                "created_at": self.created_at.isoformat() if self.created_at else None,
                "replied_at": self.replied_at.isoformat() if self.replied_at else None}


class Complaint(db.Model):
    """Жалоба соискателя на опубликованную вакансию. Так ловятся фейки, которые модель
    пропустила: вакансия попадает в очередь модератора, вкладка «Жалобы»."""
    __table_args__ = (db.UniqueConstraint("vacancy_id", "user_id"),)  # одна жалоба от человека

    id = db.Column(db.Integer, primary_key=True)
    vacancy_id = db.Column(db.Integer, db.ForeignKey("vacancy.id"), nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False)
    reason = db.Column(db.String(20), nullable=False)
    comment = db.Column(db.String(500), default="")
    resolved = db.Column(db.Boolean, default=False, nullable=False)  # модератор разобрал
    created_at = db.Column(db.DateTime, default=now)

    vacancy = db.relationship("Vacancy", back_populates="complaints")

    def to_dict(self):
        return {"id": self.id, "reason": self.reason,
                "reason_text": t(f"complaint_{self.reason}") if self.reason in COMPLAINT_REASONS
                else self.reason,
                "comment": self.comment, "resolved": self.resolved,
                "created_at": self.created_at.isoformat() if self.created_at else None}


class VacancyTranslation(db.Model):
    """Перевод одного поля вакансии на ru или kk. Отдельная таблица, а не столбцы в Vacancy:
    db.create_all() добавляет новые таблицы в существующую базу, а новые столбцы — нет."""
    vacancy_id = db.Column(db.Integer, db.ForeignKey("vacancy.id", ondelete="CASCADE"),
                           primary_key=True)
    lang = db.Column(db.String(5), primary_key=True)
    field = db.Column(db.String(30), primary_key=True)
    text = db.Column(db.Text, nullable=False)
    # Текст в нижнем регистре для поиска: SQLite сравнивает без учёта регистра только латиницу
    search = db.Column(db.Text, nullable=False, default="")

    def __init__(self, **kw):
        super().__init__(**kw)
        self.search = (self.text or "").lower()


class SavedVacancy(db.Model):
    """Избранное соискателя."""
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), primary_key=True)
    vacancy_id = db.Column(db.Integer, db.ForeignKey("vacancy.id"), primary_key=True)
    created_at = db.Column(db.DateTime, default=now)
