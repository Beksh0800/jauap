"""Регистрация, вход и защита API."""


def test_register_and_me(client):
    r = client.post("/api/auth/register", json={
        "email": "New@Mail.kz", "password": "longpassword", "name": "Аян", "role": "seeker"})
    assert r.status_code == 201
    assert r.get_json()["email"] == "new@mail.kz"
    assert client.get("/api/auth/me").get_json()["name"] == "Аян"


def test_register_validation(client):
    r = client.post("/api/auth/register", json={
        "email": "not-an-email", "password": "123", "name": "", "role": "moderator"})
    assert r.status_code == 422
    assert set(r.get_json()["fields"]) == {"email", "password", "name", "role"}


def test_register_duplicate_email(client):
    r = client.post("/api/auth/register", json={
        "email": "seek@t.kz", "password": "longpassword", "name": "X", "role": "seeker"})
    assert r.status_code == 409


def test_wrong_password_same_message(client):
    a = client.post("/api/auth/login", json={"email": "seek@t.kz", "password": "wrong"})
    b = client.post("/api/auth/login", json={"email": "nobody@t.kz", "password": "wrong"})
    assert a.status_code == b.status_code == 401
    assert a.get_json() == b.get_json()


def test_password_is_hashed(app):
    from jauap.models import User
    with app.app_context():
        u = User.query.filter_by(email="seek@t.kz").first()
    assert "password123" not in u.password_hash


def test_logout(seeker):
    assert seeker.post("/api/auth/logout", json={}).status_code == 204
    assert seeker.get("/api/auth/me").status_code == 401


def test_writes_require_json(client):
    """Защита от CSRF: обычная HTML-форма с чужого сайта не пройдёт."""
    r = client.post("/api/auth/login", data={"email": "seek@t.kz", "password": "password123"})
    assert r.status_code == 415


def test_security_headers(client):
    h = client.get("/api/health").headers
    assert h["X-Content-Type-Options"] == "nosniff"
    assert h["X-Frame-Options"] == "DENY"


def test_unknown_route_is_json_404(client):
    r = client.get("/api/nope")
    assert r.status_code == 404 and "error" in r.get_json()
