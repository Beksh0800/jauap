"""Словарь для русского/казахского текста (lexicon.py) и качество на вакансиях RU/KZ."""
from pathlib import Path

import pytest
from ru_kz_samples import SAMPLES

from jauap.ml.lexicon import bridge, lookup
from jauap.ml.predictor import Predictor, render_reasons


def test_lookup_handles_endings():
    assert lookup("зарплата") == lookup("зарплатой") == "salary"
    assert lookup("тәжірибесі") == lookup("тәжірибе") == "experience"
    assert lookup("опытного") == "experienced"  # длинная основа важнее короткой «опыт»
    assert lookup("стол") is None


def test_bridge_detects_language():
    assert bridge("Ищем бухгалтера")[2] == "ru"
    assert bridge("Біз менеджер іздейміз")[2] == "kk"
    assert bridge("We are hiring")[2] == "en"
    text, found, _ = bridge("Бесплатное обучение")
    assert "free" in text.split() and found["free"] == "бесплатное"


@pytest.fixture(scope="module")
def predictor():
    return Predictor(Path(__file__).parent.parent.parent / "model", 0.3, 0.7)


@pytest.mark.parametrize("sample", [s for s in SAMPLES if s["fake"]], ids=lambda s: s["title"][:30])
def test_ru_kz_fakes_go_to_moderator(predictor, sample):
    prob, _, info = predictor.analyze(sample)
    assert prob >= 0.3 and info["language"] == sample["lang"] and info["matched"] > 0


@pytest.mark.parametrize("sample", [s for s in SAMPLES if not s["fake"] and s.get("company_profile")],
                         ids=lambda s: s["title"][:30])
def test_ru_kz_real_vacancies_are_published(predictor, sample):
    assert predictor.analyze(sample)[0] < 0.3


def test_explanation_shows_original_word(predictor):
    _, reasons, _ = predictor.analyze(SAMPLES[4])  # «Работа на дому…»
    assert any("«заработок» (money)" in r["label"] for r in render_reasons(reasons))
