import os
from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session, delete

from app.core.config import settings
from app.core.db import engine, init_db
from app.main import app
from app.models import (
    Comment,
    Incident,
    IncidentActivity,
    IncidentComment,
    Issue,
    IssueShare,
    User,
)
from tests.utils.user import authentication_token_from_email
from tests.utils.utils import get_superuser_token_headers

# ---------------------------------------------------------------------------
# Safety guard: this suite's session fixture wipes users/issues/comments when
# it tears down, so it must NEVER run against the real local development
# database (compose publishes it on host port 5432).
#
# - CI (test-backend.yml) sets CI=true -> guard skipped (it uses a fresh
#   throwaway stack anyway).
# - Runs inside Docker (POSTGRES_SERVER=db) -> guard skipped.
# - Isolated databases (e.g. port 5433) -> guard skipped.
# Set SIGNALDESK_TEST_ALLOW_LOCAL_DB=1 to deliberately override.
# ---------------------------------------------------------------------------
if (
    not os.environ.get("CI")
    and not os.environ.get("SIGNALDESK_TEST_ALLOW_LOCAL_DB")
    and settings.POSTGRES_SERVER in ("localhost", "127.0.0.1")
    and str(settings.POSTGRES_PORT) == "5432"
):
    pytest.exit(
        "Refusing to run tests against the local development database "
        f"({settings.POSTGRES_SERVER}:{settings.POSTGRES_PORT}/"
        f"{settings.POSTGRES_DB}). The test fixtures delete all users and "
        "issues on teardown. Point POSTGRES_SERVER/POSTGRES_PORT at an "
        "isolated throwaway database first (see SIGNALDESK_PROGRESS.md), "
        "or set SIGNALDESK_TEST_ALLOW_LOCAL_DB=1 to override.",
        returncode=1,
    )


@pytest.fixture(scope="session", autouse=True)
def db() -> Generator[Session]:
    with Session(engine) as session:
        init_db(session)
        yield session
        statement = delete(Comment)
        session.execute(statement)
        statement = delete(IssueShare)
        session.execute(statement)
        statement = delete(Issue)
        session.execute(statement)
        statement = delete(IncidentActivity)
        session.execute(statement)
        statement = delete(IncidentComment)
        session.execute(statement)
        statement = delete(Incident)
        session.execute(statement)
        statement = delete(User)
        session.execute(statement)
        session.commit()


@pytest.fixture(scope="module")
def client() -> Generator[TestClient]:
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="module")
def superuser_token_headers(client: TestClient) -> dict[str, str]:
    return get_superuser_token_headers(client)


@pytest.fixture(scope="module")
def normal_user_token_headers(client: TestClient, db: Session) -> dict[str, str]:
    return authentication_token_from_email(
        client=client, email=settings.EMAIL_TEST_USER, db=db
    )
