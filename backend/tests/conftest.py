"""Общие заготовки для тестов: приложение с базой в памяти и вошедшие пользователи."""
import pytest

from jauap import create_app
from jauap.extensions import db
from jauap.models import User

REAL = {
    "title": "Backend Developer (Python)",
    "company": "Kaspi Lab",
    "location": "KZ, Almaty",
    "salary_range": "600000-900000",
    "company_profile": "We are a product company building payment services for millions of users.",
    "description": "Develop and maintain REST services in Python and PostgreSQL, write tests, "
                   "review code and work with the product team on new features.",
    "requirements": "3+ years of Python, SQL, Git, experience with web frameworks.",
    "benefits": "Medical insurance, education budget, hybrid work.",
    "employment_type": "Full-time",
    "required_experience": "Mid-Senior level",
    "required_education": "Bachelor's Degree",
    "has_company_logo": True,
    "has_questions": True,
    "telecommuting": False,
}

FAKE = {
    "title": "Data Entry Clerk - Work From Home",
    "description": "Earn $500 weekly working from home! No experience needed. "
                   "Just send your bank account details and we will pay you immediately. "
                   "Apply now, limited positions, start today and get paid daily.",
    "telecommuting": True,
}


@pytest.fixture
def app():
    app = create_app("testing")
    with app.app_context():
        for email, role in [("mod@t.kz", "moderator"), ("emp@t.kz", "employer"),
                            ("emp2@t.kz", "employer"), ("seek@t.kz", "seeker")]:
            u = User(email=email, name=role, role=role, company="Test Co")
            u.set_password("password123")
            db.session.add(u)
        db.session.commit()
    # Контекст закрыт: каждый запрос теста получает свой, как на настоящем сервере
    yield app
    # Для PostgreSQL база общая между тестами: очищаем её (база в памяти SQLite исчезает сама)
    with app.app_context():
        db.session.remove()
        db.drop_all()


@pytest.fixture
def client(app):
    return app.test_client()


def login(client, email):
    r = client.post("/api/auth/login", json={"email": email, "password": "password123"})
    assert r.status_code == 200
    return client


@pytest.fixture
def employer(app):
    return login(app.test_client(), "emp@t.kz")


@pytest.fixture
def other_employer(app):
    return login(app.test_client(), "emp2@t.kz")


@pytest.fixture
def seeker(app):
    return login(app.test_client(), "seek@t.kz")


@pytest.fixture
def moderator(app):
    return login(app.test_client(), "mod@t.kz")
