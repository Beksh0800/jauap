"""Демо-данные: `flask --app run seed` — пользователи трёх ролей и вакансии из тестовой выборки."""
import click
from flask import current_app

from .extensions import db
from .ml.predictor import load_test_rows, row_to_vacancy
from .models import Application, User, Vacancy

DEMO_PASSWORD = "demo12345"  # только для локальной демонстрации
DEMO_USERS = [
    ("moderator@jauap.kz", "Модератор Айгерим", "moderator", ""),
    ("employer@jauap.kz", "Ержан (HR)", "employer", "Demo Company"),
    ("seeker@jauap.kz", "Дана", "seeker", ""),
]


def register_commands(app):
    @app.cli.command("seed")
    @click.option("--reset", is_flag=True, help="Удалить все данные перед заполнением")
    def seed(reset):
        if reset:
            db.drop_all()
            db.create_all()
        if User.query.first():
            click.echo("База уже заполнена. Для пересоздания: flask --app run seed --reset")
            return
        users = {}
        for email, name, role, company in DEMO_USERS:
            u = User(email=email, name=name, role=role, company=company)
            u.set_password(DEMO_PASSWORD)
            db.session.add(u)
            users[role] = u
        db.session.flush()

        cfg = current_app.config
        rows = load_test_rows(cfg["DATA_CSV"], cfg["MODEL_DIR"] / "test_ids.json")
        sample = (rows[rows.fraudulent == 0].sample(24, random_state=1),
                  rows[rows.fraudulent == 1].sample(8, random_state=1))
        predictor = current_app.extensions["predictor"]
        vacancies = []
        for part in sample:
            for _, row in part.iterrows():
                data = row_to_vacancy(row)
                prob, reasons = predictor.analyze(data)
                data["company"] = users["employer"].company
                vacancies.append(Vacancy(**data, employer_id=users["employer"].id,
                                         fake_prob=prob, reasons=reasons,
                                         status=predictor.status_for(prob)))
        db.session.add_all(vacancies)
        db.session.flush()

        live = [v for v in vacancies if v.is_live]
        db.session.add(Application(vacancy_id=live[0].id, seeker_id=users["seeker"].id,
                                   cover_letter="Здравствуйте! Хочу на эту позицию."))
        db.session.commit()
        click.echo(f"Готово: {len(vacancies)} вакансий, {len(live)} опубликовано. "
                   f"Пароль всех демо-пользователей: {DEMO_PASSWORD}")
