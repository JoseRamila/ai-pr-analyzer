import logging

import httpx
from fastapi import HTTPException, status

from app.core.settings import settings

logger = logging.getLogger(__name__)


class GitHubClient:
    """
    Client responsible for communicating with the GitHub API.

    Keeping GitHub-specific HTTP logic in this class prevents
    external API details from leaking into the service layer.
    """

    BASE_URL = "https://api.github.com"

    def _get_headers(self) -> dict[str, str]:
        """
        Build request headers for GitHub API calls.

        If a GitHub token is configured, it is added to increase
        rate limits and support authenticated requests.
        """

        headers = {
            "Accept": "application/vnd.github+json",
        }

        token = (settings.github_token or "").strip()
        if token:
            headers["Authorization"] = f"Bearer {token}"

        return headers

    async def _get(self, url: str) -> httpx.Response:
        try:
            async with httpx.AsyncClient(timeout=15) as client:
                return await client.get(url, headers=self._get_headers())
        except httpx.TimeoutException:
            logger.warning("GitHub request timed out")
            raise HTTPException(
                504, detail="GitHub timed out. Try again shortly."
            ) from None
        except httpx.RequestError as exc:
            logger.warning("GitHub connection failed: %s", type(exc).__name__)
            raise HTTPException(502, detail="Could not connect to GitHub.") from None

    async def get_pull_request(
        self,
        owner: str,
        repo: str,
        pr_number: int,
    ) -> dict:
        """
        Fetch Pull Request metadata from GitHub.

        This returns general PR information such as title,
        body, author, additions, deletions and changed files.
        """

        url = f"{self.BASE_URL}/repos/{owner}/{repo}/pulls/{pr_number}"

        response = await self._get(url)

        if response.status_code == 404:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Pull Request not found.",
            )

        if response.status_code == 403:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="GitHub API rate limit exceeded or access forbidden.",
            )

        if response.status_code >= 400:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Unexpected error while calling GitHub API.",
            )

        pull_request = response.json()
        # A token can see private repositories. Reject non-public PRs before
        # their contents can be requested, shared with the model, or stored.
        base_repository = (pull_request.get("base") or {}).get("repo") or {}
        if base_repository.get("private") is not False:
            raise HTTPException(404, detail="Public pull request not found.")
        return pull_request

    async def get_pull_request_files(
        self,
        owner: str,
        repo: str,
        pr_number: int,
    ) -> list[dict]:
        """
        Fetch files changed in a Pull Request.

        This returns file-level information such as filename,
        status, additions, deletions and patch content.
        """

        url = f"{self.BASE_URL}/repos/{owner}/{repo}/pulls/{pr_number}/files"

        response = await self._get(url)

        if response.status_code == 404:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Pull Request files not found.",
            )

        if response.status_code == 403:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="GitHub API rate limit exceeded or access forbidden.",
            )

        if response.status_code >= 400:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Unexpected error while calling GitHub API.",
            )

        return response.json()


github_client = GitHubClient()
