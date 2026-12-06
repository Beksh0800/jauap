"""Фильтры ленты, правка вакансии, жалобы и избранное."""
from conftest import FAKE, REAL


def create(client, data):
    r = client.post("/api/vacancies", json=data)
    assert r.status_code == 201, r.get_json()
    return r.get_json()


# --- Фильтры -----------------------------------------------------------------------------

def test_filters(employer, client):
    create(employer, REAL)  # Full-time, Mid-Senior, с зарплатой, не удалённо
    create(employer, {**REAL, "title": "Intern", "employment_type": "Part-time",
                      "required_experience": "Internship", "salary_range": "",
                      "telecommuting": True})
    total = lambda q: client.get(f"/api/vacancies?{q}").get_json()["total"]
    assert total("") == 2
    assert total("employment_type=Part-time") == 1
    assert total("employment_type=Part-time&employment_type=Full-time") == 2
    assert total("employment_type=Hacker") == 2          # неизвестное значение игнорируется
    assert total("experience=Internship") == 1
    assert total("remote=1") == 1
    assert total("salary=1") == 1
    assert total("q=PostgreSQL") == 2                    # поиск и по тексту описания


# --- Правка ------------------------------------------------------------------------------

def test_edit_rechecks_with_model(employer, client):
    v = create(employer, REAL)
    r = employer.put(f"/api/vacancies/{v['id']}", json=FAKE)
    assert r.status_code == 200
    edited = r.get_json()
    assert edited["status"] == "review" and edited["flagged"]
    assert client.get("/api/vacancies").get_json()["total"] == 0  # из ленты ушла

    back = employer.put(f"/api/vacancies/{v['id']}", json=REAL).get_json()
    assert back["status"] == "published" and back["title"] == REAL["title"]


def test_rejected_vacancy_goes_back_to_moderator(employer, moderator):
    v = create(employer, FAKE)
    moderator.patch(f"/api/moderation/{v['id']}", json={"decision": "rejected", "comment": "Фейк"})
    # Даже если после правки модель не видит риска, отклонённую вакансию смотрит человек
    edited = employer.put(f"/api/vacancies/{v['id']}", json=REAL).get_json()
    assert edited["status"] == "review" and edited["moderator_comment"] == ""


def test_cannot_edit_foreign_vacancy(employer, other_employer, seeker):
    v = create(employer, REAL)
    assert other_employer.put(f"/api/vacancies/{v['id']}", json=REAL).status_code == 404
    assert seeker.put(f"/api/vacancies/{v['id']}", json=REAL).status_code == 403


def test_edit_validates(employer):
    v = create(employer, REAL)
    r = employer.put(f"/api/vacancies/{v['id']}", json={**REAL, "title": ""})
    assert r.status_code == 422 and "title" in r.get_json()["fields"]


# --- Жалобы ------------------------------------------------------------------------------

def test_complaint_goes_to_moderator(employer, seeker, moderator):
    v = create(employer, REAL)
    r = seeker.post(f"/api/vacancies/{v['id']}/complaints", json={"reason": "payment"})
    assert r.status_code == 201
    assert seeker.post(f"/api/vacancies/{v['id']}/complaints",
                       json={"reason": "ghost"}).status_code == 409  # повторно нельзя
    assert seeker.get(f"/api/vacancies/{v['id']}").get_json()["my_complaint"] is True

    queue = moderator.get("/api/moderation/complaints").get_json()
    assert [x["id"] for x in queue] == [v["id"]] and queue[0]["complaints_count"] == 1
    assert moderator.get("/api/moderation/dashboard").get_json()["complaints"] == 1

    # Модератор снимает вакансию — жалобы разобраны, на сводке это пропуск модели
    moderator.patch(f"/api/moderation/{v['id']}", json={"decision": "rejected", "comment": "Фейк"})
    assert moderator.get("/api/moderation/complaints").get_json() == []
    assert moderator.get("/api/moderation/dashboard").get_json()["model"]["missed"] == 1


def test_complaint_dismissed_when_approved(employer, seeker, moderator):
    v = create(employer, REAL)
    seeker.post(f"/api/vacancies/{v['id']}/complaints", json={"reason": "too_good"})
    moderator.patch(f"/api/moderation/{v['id']}", json={"decision": "approved"})
    assert moderator.get("/api/moderation/complaints").get_json() == []


def test_complaint_validation_and_rights(employer, seeker, client):
    v = create(employer, REAL)
    url = f"/api/vacancies/{v['id']}/complaints"
    assert client.post(url, json={"reason": "payment"}).status_code == 401
    assert employer.post(url, json={"reason": "payment"}).status_code == 403
    assert seeker.post(url, json={"reason": "bad"}).status_code == 422
    r = seeker.post(url, json={"reason": "other"})   # «Другое» без пояснения
    assert r.status_code == 422 and "comment" in r.get_json()["fields"]
    hidden = create(employer, FAKE)                  # на модерации — жаловаться не на что
    assert seeker.post(f"/api/vacancies/{hidden['id']}/complaints",
                       json={"reason": "payment"}).status_code == 404


# --- Избранное ---------------------------------------------------------------------------

def test_saved(employer, seeker):
    v = create(employer, REAL)
    assert seeker.put(f"/api/vacancies/{v['id']}/saved", json={}).status_code == 204
    assert seeker.put(f"/api/vacancies/{v['id']}/saved", json={}).status_code == 204  # повтор не ошибка
    assert [x["id"] for x in seeker.get("/api/saved").get_json()] == [v["id"]]
    assert seeker.get("/api/vacancies").get_json()["items"][0]["saved"] is True
    assert seeker.get(f"/api/vacancies/{v['id']}").get_json()["saved"] is True

    assert seeker.delete(f"/api/vacancies/{v['id']}/saved").status_code == 204
    assert seeker.get("/api/saved").get_json() == []


def test_saved_rights(employer, client):
    v = create(employer, REAL)
    assert client.put(f"/api/vacancies/{v['id']}/saved", json={}).status_code == 401
    assert employer.put(f"/api/vacancies/{v['id']}/saved", json={}).status_code == 403
    assert employer.get("/api/vacancies").get_json()["items"][0]["saved"] is False


def test_deleting_vacancy_removes_saved_and_complaints(employer, seeker, moderator):
    v = create(employer, REAL)
    seeker.put(f"/api/vacancies/{v['id']}/saved", json={})
    seeker.post(f"/api/vacancies/{v['id']}/complaints", json={"reason": "payment"})
    assert employer.delete(f"/api/vacancies/{v['id']}").status_code == 204
    assert seeker.get("/api/saved").get_json() == []
    assert moderator.get("/api/moderation/complaints").get_json() == []
