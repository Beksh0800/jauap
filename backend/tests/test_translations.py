"""Переводы демо-вакансий: показ на языке запроса, поиск по переводу, сброс при правке,
загрузка командой translate-demo. Модель и форма правки работают с оригиналом."""
import json

from conftest import REAL

from jauap.extensions import db
from jauap.models import Vacancy
from jauap.seed import attach_translations, demo_sample, row_to_vacancy

KK = {"Accept-Language": "kk"}
ENTRY = {
    "ru": {"title": "Бэкенд-разработчик (Python)", "description": "Разработка REST-сервисов"},
    "kk": {"title": "Бэкенд-әзірлеуші (Python)", "description": "REST-сервистерін әзірлеу"},
}


def translated_vacancy(app, employer, entry=ENTRY):
    vid = employer.post("/api/vacancies", json=REAL).get_json()["id"]
    with app.app_context():
        attach_translations(db.session.get(Vacancy, vid), entry)
        db.session.commit()
    return vid


def test_translation_follows_language(app, employer, client):
    vid = translated_vacancy(app, employer)
    ru = client.get(f"/api/vacancies/{vid}").get_json()
    kk = client.get(f"/api/vacancies/{vid}", headers=KK).get_json()
    assert ru["tr"]["title"] == ENTRY["ru"]["title"]
    assert kk["tr"]["description"] == ENTRY["kk"]["description"]
    # Оригинал не подменяется: его читают модель и форма правки
    assert kk["title"] == REAL["title"] and kk["description"] == REAL["description"]

    item = client.get("/api/vacancies", headers=KK).get_json()["items"][0]
    assert item["tr"] == {"title": ENTRY["kk"]["title"]}  # в списке — только заголовок


def test_vacancy_without_translation_has_no_tr(employer):
    vid = employer.post("/api/vacancies", json=REAL).get_json()["id"]
    assert "tr" not in employer.get(f"/api/vacancies/{vid}").get_json()


def test_search_finds_translation_any_case(app, employer, client):
    translated_vacancy(app, employer)
    assert client.get("/api/vacancies?q=РАЗРАБОТЧИК").get_json()["total"] == 1
    assert client.get("/api/vacancies?q=әзірлеуші").get_json()["total"] == 1
    assert client.get("/api/vacancies?q=бухгалтер").get_json()["total"] == 0


def test_edit_drops_translation(app, employer):
    vid = translated_vacancy(app, employer)
    r = employer.put(f"/api/vacancies/{vid}", json={**REAL, "title": "Senior Backend Developer"})
    assert r.status_code == 200 and "tr" not in r.get_json()


def test_applications_show_translated_title(app, employer, seeker):
    vid = translated_vacancy(app, employer)
    seeker.post(f"/api/vacancies/{vid}/applications", json={"cover_letter": ""})
    mine = seeker.get("/api/applications/mine", headers=KK).get_json()
    assert mine[0]["vacancy_title"] == ENTRY["kk"]["title"]


def test_translate_demo_loads_into_existing_db(app, employer, tmp_path):
    """Вакансия узнаётся по совпадению названия и описания с датасетом."""
    real, _ = demo_sample(app.config)
    row = min((r for _, r in real.iterrows()), key=lambda r: len(str(r["description"])))
    data = row_to_vacancy(row)
    vid = employer.post("/api/vacancies", json={**data, "company": "Demo"}).get_json()["id"]

    (tmp_path / f"{int(row['job_id'])}.json").write_text(json.dumps({
        "job_id": int(row["job_id"]), "kind": "real",
        "fields": {"title": {"en": data["title"], "ru": "Перевод", "kk": "Аударма"}},
    }, ensure_ascii=False), encoding="utf-8")
    app.config["DEMO_TRANSLATIONS"] = tmp_path

    result = app.test_cli_runner().invoke(args=["translate-demo"])
    assert result.exit_code == 0, result.output
    assert employer.get(f"/api/vacancies/{vid}", headers=KK).get_json()["tr"]["title"] == "Аударма"
