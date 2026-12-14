"""Вакансии, модель, модерация и права доступа."""
from conftest import FAKE, REAL


def create(client, data):
    r = client.post("/api/vacancies", json=data)
    assert r.status_code == 201, r.get_json()
    return r.get_json()


def test_real_vacancy_is_published(employer, client):
    v = create(employer, REAL)
    assert v["status"] == "published" and v["fake_prob"] < 0.3
    assert v["level"]["code"] == "live"
    feed = client.get("/api/vacancies").get_json()
    assert feed["total"] == 1 and feed["items"][0]["id"] == v["id"]


def test_fake_vacancy_goes_to_moderation(employer, client):
    v = create(employer, FAKE)
    assert v["status"] == "review" and v["reasons"]
    assert client.get("/api/vacancies").get_json()["total"] == 0   # в ленте её нет
    assert client.get(f"/api/vacancies/{v['id']}").status_code == 404  # гость не видит
    assert employer.get(f"/api/vacancies/{v['id']}").status_code == 200  # автор видит


def test_only_employer_can_create(seeker, client):
    assert client.post("/api/vacancies", json=REAL).status_code == 401
    assert seeker.post("/api/vacancies", json=REAL).status_code == 403


def test_vacancy_validation(employer):
    r = employer.post("/api/vacancies", json={"title": "", "description": "short",
                                              "employment_type": "Hacker"})
    assert r.status_code == 422
    assert set(r.get_json()["fields"]) == {"title", "description", "employment_type"}


def test_predict_does_not_save(employer, client):
    r = employer.post("/api/predict", json=FAKE)
    assert r.status_code == 200 and 0 <= r.get_json()["fake_prob"] <= 1
    assert employer.get("/api/vacancies/mine").get_json() == []


def test_search_and_pagination(employer, client):
    for i in range(3):
        create(employer, {**REAL, "title": f"Kotlin dev {i}"})
    create(employer, {**REAL, "title": "Designer"})
    assert client.get("/api/vacancies?q=kotlin").get_json()["total"] == 3
    assert client.get("/api/vacancies?q=%25").get_json()["total"] == 0  # % — обычный символ
    page = client.get("/api/vacancies?per_page=2&page=2").get_json()
    assert page["pages"] == 2 and len(page["items"]) == 2


def test_cannot_delete_foreign_vacancy(employer, other_employer):
    v = create(employer, REAL)
    assert other_employer.delete(f"/api/vacancies/{v['id']}").status_code == 404
    assert employer.delete(f"/api/vacancies/{v['id']}").status_code == 204


def test_moderation_flow(employer, moderator, client):
    v = create(employer, FAKE)
    queue = moderator.get("/api/moderation").get_json()
    assert [x["id"] for x in queue] == [v["id"]]
    r = moderator.patch(f"/api/moderation/{v['id']}", json={"decision": "rejected"})
    assert r.status_code == 422  # без причины отказать нельзя
    r = moderator.patch(f"/api/moderation/{v['id']}",
                        json={"decision": "rejected", "comment": "Просят банковские данные"})
    assert r.get_json()["status"] == "rejected"
    assert employer.get(f"/api/vacancies/{v['id']}").get_json()["moderator_comment"]


def test_moderation_only_for_moderator(employer):
    assert employer.get("/api/moderation").status_code == 403


def test_stats(client):
    data = client.get("/api/stats").get_json()
    assert data["model"]["metrics"]["XGBoost"]["F1"] > 0.8


def test_dashboard_counts_model_decisions(employer, moderator, seeker):
    real = create(employer, REAL)
    fake1, fake2 = create(employer, FAKE), create(employer, {**FAKE, "title": "Easy money"})
    moderator.patch(f"/api/moderation/{fake1['id']}", json={"decision": "rejected", "comment": "фейк"})
    moderator.patch(f"/api/moderation/{fake2['id']}", json={"decision": "approved"})
    # Модель пропустила вакансию, модератор снял её сам — это пропуск модели
    moderator.patch(f"/api/moderation/{real['id']}", json={"decision": "rejected", "comment": "жалоба"})

    m = moderator.get("/api/moderation/dashboard").get_json()["model"]
    assert (m["checked"], m["flagged"], m["auto_published"]) == (3, 2, 1)
    assert (m["confirmed"], m["false_alarms"], m["missed"]) == (1, 1, 1)
    assert m["precision"] == 0.5 and sum(m["histogram"]) == 3


def test_ghost_vacancy(app, employer, seeker, moderator):
    from datetime import timedelta
    from jauap.extensions import db
    from jauap.models import Application, now
    vid = create(employer, REAL)["id"]
    aid = seeker.post(f"/api/vacancies/{vid}/applications", json={}).get_json()["id"]
    assert moderator.get("/api/moderation/dashboard").get_json()["ghosts"] == []
    with app.app_context():  # отклик «отправлен» 10 дней назад и до сих пор без ответа
        db.session.get(Application, aid).created_at = now() - timedelta(days=10)
        db.session.commit()
    ghosts = moderator.get("/api/moderation/dashboard").get_json()["ghosts"]
    assert ghosts[0]["id"] == vid and ghosts[0]["days"] == 10
    employer.patch(f"/api/applications/{aid}", json={"status": "declined", "reply": "Нет"})
    assert moderator.get("/api/moderation/dashboard").get_json()["ghosts"] == []


def test_dashboard_only_for_moderator(employer):
    assert employer.get("/api/moderation/dashboard").status_code == 403


def test_vacancy_card_details(employer, other_employer, moderator):
    vid = create(employer, REAL)["id"]
    own = employer.get(f"/api/vacancies/{vid}").get_json()
    assert own["is_owner"] and own["applications_count"] == 0
    assert own["employer"]["company"] == "Test Co" and own["thresholds"]["review_from"] == 0.3
    other = other_employer.get(f"/api/vacancies/{vid}").get_json()
    assert not other["is_owner"] and "applications_count" not in other


def test_example_has_true_label(employer, app):
    if not app.config["DATA_CSV"].exists():
        return  # датасета может не быть (например, в CI)
    data = employer.get("/api/examples/fake").get_json()
    assert data["label"] == "fake" and data["vacancy"]["description"]


def test_example_in_interface_language(employer, app):
    if not app.config["DATA_CSV"].exists() or not app.config["DEMO_TRANSLATIONS"].exists():
        return  # датасета или переводов может не быть (например, в CI)
    cyrillic = lambda s: any("а" <= ch.lower() <= "я" or ch in "әғқңөұүһі" for ch in s)
    for lang, letters in (("ru", ""), ("kk", "әғқңөұүһі")):
        for kind in ("real", "fake"):
            data = employer.get(f"/api/examples/{kind}", headers={"Accept-Language": lang}).get_json()
            v = data["vacancy"]
            assert data["label"] == kind and cyrillic(v["title"] + v["description"])
            assert cyrillic(v["location"]) and (not v["benefits"] or cyrillic(v["benefits"]))
            if letters:
                assert any(ch in letters for ch in (v["title"] + v["description"]).lower())
