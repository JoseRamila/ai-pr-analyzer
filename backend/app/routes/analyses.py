from collections import deque
from threading import Lock
from time import monotonic
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.settings import settings
from app.db.session import get_db
from app.schemas.analysis import AnalysisRequest, AnalysisResponse
from app.services.analysis_service import analysis_service

router = APIRouter(prefix="/analyses", tags=["Analyses"])


class DemoAnalysisQuota:
    """Bound analysis attempts in one process. A restart clears the quota."""

    def __init__(self) -> None:
        self.attempts: deque[float] = deque()
        self.lock = Lock()

    def take(self) -> None:
        with self.lock:
            now = monotonic()
            while self.attempts and self.attempts[0] <= now - 86400:
                self.attempts.popleft()

            hourly_count = sum(attempt > now - 3600 for attempt in self.attempts)
            if (
                hourly_count >= settings.demo_max_analyses_per_hour
                or len(self.attempts) >= settings.demo_max_analyses_per_day
            ):
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="The public demo reached its analysis limit. Try again later.",
                )
            self.attempts.append(now)


demo_quota = DemoAnalysisQuota()


@router.post("", response_model=AnalysisResponse)
async def analyze_pull_request(
    payload: AnalysisRequest,
    db: Annotated[Session, Depends(get_db)],
):
    """Analyze a public PR. Stored results are not exposed as public history."""
    demo_quota.take()
    return await analysis_service.analyze_pull_request(payload=payload, db=db)
