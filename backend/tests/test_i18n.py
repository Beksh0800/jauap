"""Язык ответов сервера: русский по умолчанию, казахский по заголовку Accept-Language."""
from conftest import FAKE, REAL

from jauap.ml.predictor import reason_label

KK = {"Accept-Language": "kk"}


def test_errors_follow_language(client):
    r = client.post("/api/auth/login", json={"email": "x@t.kz", "password": "wrong-pass"})
    assert r.get_json()["error"] == "Неверный e-mail или пароль"
    r = client.post("/api/auth/login", json={"email": "x@t.kz", "password": "wrong-pass"}, headers=KK)
    assert r.get_json()["error"] == "E-mail немесе құпиясөз қате"
    assert client.get("/api/vacancies/mine", headers=KK).get_json()["error"] == "Аккаунтқа кіру қажет"


def test_field_errors_follow_language(employer):
    r = employer.post("/api/vacancies", json={"title": "", "description": "short"}, headers=KK)
    body = r.get_json()
    assert r.status_code == 422 and body["error"] == "Өрістердің толтырылуын тексеріңіз"
    assert body["fields"] == {"title": "Міндетті өріс", "description": "Кемінде 30 таңба"}


def test_level_and_reasons_follow_language(employer):
    v = employer.post("/api/vacancies", json=FAKE).get_json()
    ru = employer.get(f"/api/vacancies/{v['id']}").get_json()
    kk = employer.get(f"/api/vacancies/{v['id']}", headers=KK).get_json()
    assert ru["level"]["code"] == kk["level"]["code"]
    assert ru["level"]["text"] != kk["level"]["text"]
    assert [r["value"] for r in ru["reasons"]] == [r["value"] for r in kk["reasons"]]
    assert ru["reasons"][0]["label"] != kk["reasons"][0]["label"]


def test_live_check_follows_language(employer):
    r = employer.post("/api/predict", json=REAL, headers=KK).get_json()
    assert r["level"]["text"] == "Шынайы"


def test_complaint_reasons_follow_language(client):
    assert client.get("/api/complaint-reasons").get_json()["other"] == "Другое"
    assert client.get("/api/complaint-reasons", headers=KK).get_json()["other"] == "Басқа"


def test_reason_labels(app):
    with app.test_request_context(headers=KK):
        assert reason_label({"feature": "has_company_profile", "x": 0.0}) == "Компания сипаттамасы: жоқ"
        assert reason_label({"feature": "word:money", "x": 0.4, "source": "заработок"}) \
            == "Мәтінде «заработок» (money) сөзі бар"
        assert reason_label({"feature": "employment_type=Full-time", "x": 1.0}) == "Жұмыс түрі: Толық күн"
    with app.test_request_context():
        assert reason_label({"feature": "description_words", "x": 42.0}) == "Длина описания (слов): 42"
        assert reason_label({"feature": "word:free", "x": 0.0}) == "Слова «free» нет в тексте"
        # Записи, сохранённые до перевода, показываются как были
        assert reason_label({"label": "Описание компании: нет", "value": 0.5}) == "Описание компании: нет"


def test_recheck_rebuilds_old_reasons(app, employer):
    """Вакансии, сохранённые до перевода, хранили готовую русскую фразу — команда recheck
    заменяет её признаком, не трогая вероятность и статус."""
    from jauap.extensions import db
    from jauap.models import Vacancy

    v_id = employer.post("/api/vacancies", json=FAKE).get_json()["id"]
    with app.app_context():
        v = db.session.get(Vacancy, v_id)
        prob, status = v.fake_prob, v.status
        v.reasons = [{"label": "Описание компании: нет", "value": 0.8}]
        db.session.commit()

    result = app.test_cli_runner().invoke(args=["recheck"])
    assert result.exit_code == 0 and "1" in result.output

    with app.app_context():
        v = db.session.get(Vacancy, v_id)
        assert all("feature" in r for r in v.reasons)
        assert (v.fake_prob, v.status) == (prob, status)
    kk = employer.get(f"/api/vacancies/{v_id}", headers=KK).get_json()
    assert "Описание" not in " ".join(r["label"] for r in kk["reasons"])
