from sqlalchemy.orm import Session

from app.models.analysis import Analysis


class AnalysisRepository:
    """
    Repository responsible for database operations
    related to Pull Request analyses.
    """

    @staticmethod
    def create(
        db: Session,
        analysis: Analysis,
    ) -> Analysis:
        """
        Persist a new analysis in the database.
        """

        db.add(analysis)

        db.commit()

        db.refresh(analysis)

        return analysis
