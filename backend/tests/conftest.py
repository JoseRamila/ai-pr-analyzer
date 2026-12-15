import os
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import pytest

ROOT_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT_DIR))

_test_db = TemporaryDirectory(prefix="ai-pr-analyzer-tests-")
# Never inherit the application's production URL or provider credentials.
os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL", f"sqlite:///{_test_db.name}/test.db"
)
os.environ["OPENAI_API_KEY"] = "test-key-not-for-network"
os.environ["GITHUB_TOKEN"] = ""


@pytest.fixture(scope="session", autouse=True)
def close_test_database():
    from app.db.session import engine

    yield
    engine.dispose()
    _test_db.cleanup()
