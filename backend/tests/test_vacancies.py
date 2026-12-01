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
        create(employer, {**REAL, "title": f"Python dev {i}"})
    create(employer, {**REAL, "title": "Designer"})
    assert client.get("/api/vacancies?q=python").get_json()["total"] == 3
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
