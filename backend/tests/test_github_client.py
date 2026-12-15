from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi.testclient import TestClient

from app.clients.github_client import github_client
from app.clients.openai_client import OpenAIClient, openai_client
from app.core.settings import settings
from app.main import app
from app.routes import analyses

PR = {"pr_url": "https://github.com/example/example/pull/1"}


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(analyses, "demo_quota", analyses.DemoAnalysisQuota())
    return TestClient(app)


@pytest.mark.parametrize("base", [{"repo": {"private": True}}, {"repo": None}, None])
def test_non_public_pr_rejected_before_fetching_diff_or_calling_ai(
    monkeypatch, client, base
):
    metadata_request = AsyncMock(return_value=httpx.Response(200, json={"base": base}))
    files_request = AsyncMock()
    ai_request = AsyncMock()
    monkeypatch.setattr(github_client, "_get", metadata_request)
    monkeypatch.setattr(github_client, "get_pull_request_files", files_request)
    monkeypatch.setattr(openai_client, "analyze_pull_request", ai_request)

    response = client.post("/analyses", json=PR)

    assert response.status_code == 404
    assert response.json() == {"detail": "Public pull request not found."}
    metadata_request.assert_awaited_once()
    files_request.assert_not_awaited()
    ai_request.assert_not_awaited()


def test_github_timeout_returns_actionable_504(monkeypatch, client):
    get = AsyncMock(side_effect=httpx.ReadTimeout("upstream timed out"))
    monkeypatch.setattr(httpx.AsyncClient, "get", get)

    response = client.post("/analyses", json=PR)

    assert response.status_code == 504
    assert response.json() == {"detail": "GitHub timed out. Try again shortly."}


@pytest.mark.asyncio
async def test_no_openai_key_enables_local_only_mode(monkeypatch):
    monkeypatch.setattr(settings, "openai_api_key", "")
    provider = OpenAIClient()

    assert provider.client is None
    assert await provider.analyze_pull_request("Unused in local mode") is None
