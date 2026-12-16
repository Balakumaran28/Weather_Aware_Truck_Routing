import json
from pathlib import Path
from unittest.mock import patch
import pytest
from django.db import DatabaseError
from rest_framework.test import APIClient
from routeguard.wsgi import app, application


def test_wsgi_entrypoint_exposes_app_and_application():
    assert callable(application)
    assert app is application


def test_vercel_configs_are_valid():
    repo_root = Path(__file__).resolve().parents[3]
    backend_cfg = json.loads((repo_root / "backend" / "vercel.json").read_text(encoding="utf-8"))
    frontend_cfg = json.loads((repo_root / "frontend" / "vercel.json").read_text(encoding="utf-8"))

    assert backend_cfg["builds"][0]["src"] == "routeguard/wsgi.py"
    assert backend_cfg["builds"][0]["use"] == "@vercel/python"
    assert backend_cfg["routes"][0]["dest"] == "routeguard/wsgi.py"
    assert frontend_cfg["rewrites"][0]["destination"] == "/index.html"


def test_requirements_txt_contains_all_runtime_packages():
    repo_root = Path(__file__).resolve().parents[3]
    reqs = (repo_root / "backend" / "requirements.txt").read_text(encoding="utf-8").lower()
    for pkg in (
        "django==",
        "djangorestframework==",
        "django-cors-headers==",
        "dj-database-url==",
        "psycopg2-binary==",
        "python-dotenv==",
        "requests==",
        "whitenoise==",
    ):
        assert pkg in reqs


@pytest.mark.django_db
def test_health_endpoint_reports_database_status():
    client = APIClient()
    ok_resp = client.get("/api/health/")
    assert ok_resp.status_code == 200
    assert ok_resp.json()["database"] == "connected"

    with patch("routing.views.connection.ensure_connection", side_effect=DatabaseError("down")):
        err_resp = client.get("/api/health/")
    assert err_resp.status_code == 503
    assert err_resp.json()["database"] == "unavailable"
