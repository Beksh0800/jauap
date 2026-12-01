"""Отклики: соискатель → работодатель отвечает."""
from conftest import FAKE, REAL


def test_apply_and_reply(employer, seeker, other_employer):
    vid = employer.post("/api/vacancies", json=REAL).get_json()["id"]

    r = seeker.post(f"/api/vacancies/{vid}/applications", json={"cover_letter": "Хочу к вам"})
    assert r.status_code == 201
    aid = r.get_json()["id"]
    # Повторный отклик запрещён
    assert seeker.post(f"/api/vacancies/{vid}/applications", json={}).status_code == 409

    mine = employer.get("/api/vacancies/mine").get_json()
    assert mine[0]["applications"] == 1 and mine[0]["unanswered"] == 1
    # Чужой работодатель не видит отклики и не может ответить
    assert other_employer.get(f"/api/vacancies/{vid}/applications").status_code == 404
    assert other_employer.patch(f"/api/applications/{aid}",
                                json={"status": "invited", "reply": "x"}).status_code == 404

    r = employer.patch(f"/api/applications/{aid}",
                       json={"status": "invited", "reply": "Ждём на собеседование в 10:00"})
    assert r.get_json()["status"] == "invited"
    assert seeker.get("/api/applications/mine").get_json()[0]["reply"].startswith("Ждём")
    assert seeker.get(f"/api/vacancies/{vid}").get_json()["my_application"]["status"] == "invited"


def test_cannot_apply_to_vacancy_under_review(employer, seeker):
    vid = employer.post("/api/vacancies", json=FAKE).get_json()["id"]
    assert seeker.post(f"/api/vacancies/{vid}/applications", json={}).status_code == 404


def test_employer_cannot_apply(employer):
    vid = employer.post("/api/vacancies", json=REAL).get_json()["id"]
    assert employer.post(f"/api/vacancies/{vid}/applications", json={}).status_code == 403
