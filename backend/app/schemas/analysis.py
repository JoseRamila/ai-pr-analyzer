from typing import Literal

from pydantic import BaseModel, HttpUrl


class AnalysisRequest(BaseModel):
    """
    Request schema for analyzing a GitHub Pull Request.

    The user sends a public GitHub PR URL that will be processed
    by the backend and analyzed using AI.
    """

    pr_url: HttpUrl


class ReviewInsights(BaseModel):
    summary: str
    risks: list[str]
    suggested_tests: list[str]
    review_checklist: list[str]
    impact_level: Literal["low", "medium", "high", "critical"]


class ChangedFile(BaseModel):
    filename: str
    status: str
    additions: int
    deletions: int
    patch: str = ""


class AnalysisResponse(BaseModel):
    """
    Response schema returned after analyzing a Pull Request.

    Contains AI-generated insights and metadata extracted
    from the GitHub Pull Request.
    """

    id: int
    pr_url: str

    repository: str
    pr_number: int

    pr_title: str
    pr_author: str
    files_changed: int
    additions: int
    deletions: int
    commits: int

    summary: str
    analysis_source: Literal["ai", "local"]

    main_changes: list[str]
    risks: list[str]

    suggested_tests: list[str]

    review_checklist: list[str]

    impact_level: str
    changed_files: list[ChangedFile]
