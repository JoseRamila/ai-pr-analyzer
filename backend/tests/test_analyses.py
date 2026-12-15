from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi.testclient import TestClient
from openai import RateLimitError

from app.clients.openai_client import openai_client
from app.core.settings import settings
from app.db.session import SessionLocal
from app.main import app
from app.models import Analysis
from app.routes import analyses
from app.schemas.analysis import ReviewInsights
from app.services import analysis_service as service_module

PR = {"pr_url": "https://github.com/fastapi/fastapi/pull/12481"}
client = TestClient(app)


@pytest.fixture(autouse=True)
def clean_quota(monkeypatch):
    monkeypatch.setattr(analyses, "demo_quota", analyses.DemoAnalysisQuota())


@pytest.fixture
def external_services(monkeypatch):
    monkeypatch.setattr(
        service_module.github_client,
        "get_pull_request",
        AsyncMock(
            return_value={
                "title": "Support multiple query models",
                "user": {"login": "example"},
                "additions": 42,
                "deletions": 18,
                "commits": 2,
            }
        ),
    )
    monkeypatch.setattr(
        service_module.github_client,
        "get_pull_request_files",
        AsyncMock(
            return_value=[
                {
                    "filename": "fastapi/dependencies/utils.py",
                    "status": "modified",
                    "additions": 42,
                    "deletions": 18,
                    "patch": None,
                }
            ]
        ),
    )
    fake_parse = AsyncMock()
    monkeypatch.setattr(openai_client.client.chat.completions, "parse", fake_parse)
    return fake_parse


def test_returns_validated_review_and_persists_result(external_services):
    review = ReviewInsights(
        summary="Changes how multiple query models are combined.",
        risks=["A parameter alias may collide."],
        suggested_tests=["Verify that disjoint aliases parse correctly."],
        review_checklist=["Compare the generated OpenAPI schema."],
        impact_level="high",
    )
    external_services.return_value = SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(parsed=review))]
    )

    response = client.post("/analyses", json=PR)

    assert response.status_code == 200
    payload = response.json()
    assert payload["id"] > 0
    assert payload["analysis_source"] == "ai"
    assert payload["changed_files"][0]["patch"] == ""
    for key, value in review.model_dump().items():
        assert payload[key] == value
    with SessionLocal() as db:
        stored = db.get(Analysis, payload["id"])
        assert stored is not None
        assert stored.summary == review.summary
        assert stored.risks == review.risks
    assert external_services.call_args.kwargs["response_format"] is ReviewInsights


def test_labels_fallback_when_model_returns_no_parsed_review(external_services):
    external_services.return_value = SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(parsed=None))]
    )

    response = client.post("/analyses", json=PR)

    assert response.status_code == 200
    assert response.json()["analysis_source"] == "local"
    assert response.json()["suggested_tests"]


def test_labels_fallback_when_openai_limits_requests(external_services):
    request = httpx.Request("POST", "https://api.openai.com/v1/chat/completions")
    response = httpx.Response(429, request=request)
    external_services.side_effect = RateLimitError(
        "quota exceeded", response=response, body=None
    )

    result = client.post("/analyses", json=PR)

    assert result.status_code == 200
    assert result.json()["analysis_source"] == "local"


def test_public_history_disabled():
    assert client.get("/analyses").status_code == 405


@pytest.mark.parametrize(
    ("hourly", "daily"),
    [(1, 30), (6, 1)],
)
def test_quota_blocks_before_calling_either_provider(
    monkeypatch, external_services, hourly, daily
):
    monkeypatch.setattr(settings, "demo_max_analyses_per_hour", hourly)
    monkeypatch.setattr(settings, "demo_max_analyses_per_day", daily)
    external_services.return_value = SimpleNamespace(choices=[])

    assert client.post("/analyses", json=PR).status_code == 200
    assert client.post("/analyses", json=PR).status_code == 429
    assert service_module.github_client.get_pull_request.await_count == 1
    assert external_services.await_count == 1
