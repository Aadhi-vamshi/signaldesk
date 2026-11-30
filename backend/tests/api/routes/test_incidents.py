import uuid

from fastapi.testclient import TestClient
from sqlmodel import Session, col, func, select

from app.core.config import settings
from app.models import Incident
from tests.utils.incident import create_random_incident
from tests.utils.user import authentication_token_from_email, create_random_user


def test_create_incident(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    data = {"title": "Payment API outage", "description": "500 errors on checkout"}
    response = client.post(
        f"{settings.API_V1_STR}/incidents/",
        headers=superuser_token_headers,
        json=data,
    )
    assert response.status_code == 200
    content = response.json()
    assert content["title"] == data["title"]
    assert content["description"] == data["description"]
    assert content["status"] == "Open"
    assert content["severity"] == "Medium"
    assert content["affected_services"] is None
    assert content["investigation_notes"] is None
    assert content["resolution_notes"] is None
    assert "id" in content
    assert "reporter_id" in content
    assert content["assignee_id"] is None
    assert content["created_at"] is not None
    assert content["resolved_at"] is None


def test_create_incident_with_severity_and_services(
    client: TestClient, superuser_token_headers: dict[str, str], db: Session
) -> None:
    assignee = create_random_user(db)
    data = {
        "title": "Database failover",
        "severity": "Critical",
        "affected_services": "api, payments, webhooks",
        "assignee_id": str(assignee.id),
    }
    response = client.post(
        f"{settings.API_V1_STR}/incidents/",
        headers=superuser_token_headers,
        json=data,
    )
    assert response.status_code == 200
    content = response.json()
    assert content["severity"] == "Critical"
    assert content["affected_services"] == "api, payments, webhooks"
    assert content["assignee_id"] == str(assignee.id)
    assert content["assignee_email"] == assignee.email


def test_create_and_update_incident_due_date(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    response = client.post(
        f"{settings.API_V1_STR}/incidents/",
        headers=superuser_token_headers,
        json={"title": "Release deadline", "due_date": "2027-01-15"},
    )
    assert response.status_code == 200
    content = response.json()
    incident_id = content["id"]
    assert content["due_date"] == "2027-01-15"

    response = client.put(
        f"{settings.API_V1_STR}/incidents/{incident_id}",
        headers=superuser_token_headers,
        json={"due_date": "2027-02-20"},
    )
    assert response.status_code == 200
    assert response.json()["due_date"] == "2027-02-20"

    response = client.put(
        f"{settings.API_V1_STR}/incidents/{incident_id}",
        headers=superuser_token_headers,
        json={"due_date": None},
    )
    assert response.status_code == 200
    assert response.json()["due_date"] is None


def test_create_incident_invalid_severity(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    response = client.post(
        f"{settings.API_V1_STR}/incidents/",
        headers=superuser_token_headers,
        json={"title": "Bad severity", "severity": "Catastrophic"},
    )
    assert response.status_code == 422


def test_create_incident_invalid_status_rejected(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    # Incidents always start Open; `status` is not accepted on creation.
    response = client.post(
        f"{settings.API_V1_STR}/incidents/",
        headers=superuser_token_headers,
        json={"title": "No status allowed", "status": "Resolved"},
    )
    # Unknown fields are ignored by the schema; the incident starts Open.
    assert response.status_code == 200
    assert response.json()["status"] == "Open"


def test_create_incident_missing_title_rejected(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    response = client.post(
        f"{settings.API_V1_STR}/incidents/",
        headers=superuser_token_headers,
        json={"description": "no title"},
    )
    assert response.status_code == 422


def test_create_incident_with_unknown_assignee(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    response = client.post(
        f"{settings.API_V1_STR}/incidents/",
        headers=superuser_token_headers,
        json={"title": "Assign to ghost", "assignee_id": str(uuid.uuid4())},
    )
    assert response.status_code == 400
    assert response.json()["detail"] == "User not found"


def test_read_incident(
    client: TestClient, superuser_token_headers: dict[str, str], db: Session
) -> None:
    incident = create_random_incident(db)
    response = client.get(
        f"{settings.API_V1_STR}/incidents/{incident.id}",
        headers=superuser_token_headers,
    )
    assert response.status_code == 200
    content = response.json()
    assert content["title"] == incident.title
    assert content["id"] == str(incident.id)
    assert content["reporter_id"] == str(incident.reporter_id)
    assert content["is_owner"] is True
    assert content["can_edit"] is True
    assert content["can_update_status"] is True
    assert content["can_delete"] is True


def test_read_incident_not_found(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    response = client.get(
        f"{settings.API_V1_STR}/incidents/{uuid.uuid4()}",
        headers=superuser_token_headers,
    )
    assert response.status_code == 404
    assert response.json()["detail"] == "Incident not found"


def test_incident_visible_to_other_users(
    client: TestClient, normal_user_token_headers: dict[str, str], db: Session
) -> None:
    # Incidents are organisational records: any authenticated user can read
    # them, even when reported by somebody else.
    incident = create_random_incident(db)
    response = client.get(
        f"{settings.API_V1_STR}/incidents/{incident.id}",
        headers=normal_user_token_headers,
    )
    assert response.status_code == 200
    content = response.json()
    assert content["id"] == str(incident.id)
    assert content["is_owner"] is False
    assert content["can_edit"] is False
    assert content["can_update_status"] is False
    assert content["can_delete"] is False


def test_read_incidents_requires_authentication(client: TestClient) -> None:
    response = client.get(f"{settings.API_V1_STR}/incidents/")
    assert response.status_code == 401


def test_read_incidents(
    client: TestClient, superuser_token_headers: dict[str, str], db: Session
) -> None:
    create_random_incident(db)
    create_random_incident(db)
    response = client.get(
        f"{settings.API_V1_STR}/incidents/",
        headers=superuser_token_headers,
    )
    assert response.status_code == 200
    content = response.json()
    assert len(content["data"]) >= 2
    assert content["count"] >= 2


def test_read_incidents_filters_by_status_severity_and_assignee(
    client: TestClient, superuser_token_headers: dict[str, str], db: Session
) -> None:
    assignee = create_random_user(db)
    incident = create_random_incident(db)
    client.put(
        f"{settings.API_V1_STR}/incidents/{incident.id}",
        headers=superuser_token_headers,
        json={
            "status": "Investigating",
            "severity": "Critical",
            "assignee_id": str(assignee.id),
        },
    )

    response = client.get(
        f"{settings.API_V1_STR}/incidents/",
        headers=superuser_token_headers,
        params={
            "status": "Investigating",
            "severity": "Critical",
            "assignee_id": str(assignee.id),
        },
    )
    assert response.status_code == 200
    content = response.json()
    assert any(item["id"] == str(incident.id) for item in content["data"])
    assert all(item["status"] == "Investigating" for item in content["data"])
    assert all(item["severity"] == "Critical" for item in content["data"])
    assert all(item["assignee_id"] == str(assignee.id) for item in content["data"])


def test_read_incidents_search(
    client: TestClient, superuser_token_headers: dict[str, str], db: Session
) -> None:
    incident = create_random_incident(db)
    marker = f"searchable{uuid.uuid4().hex[:12]}"
    incident.title = f"Incident {marker}"
    incident.affected_services = "checkout-api"
    db.add(incident)
    db.commit()

    response = client.get(
        f"{settings.API_V1_STR}/incidents/",
        headers=superuser_token_headers,
        params={"q": marker},
    )
    assert response.status_code == 200
    content = response.json()
    assert [item["id"] for item in content["data"]] == [str(incident.id)]

    response = client.get(
        f"{settings.API_V1_STR}/incidents/",
        headers=superuser_token_headers,
        params={"q": "checkout-api"},
    )
    assert response.status_code == 200
    assert str(incident.id) in [item["id"] for item in response.json()["data"]]


def test_update_incident(
    client: TestClient, superuser_token_headers: dict[str, str], db: Session
) -> None:
    incident = create_random_incident(db)
    data = {
        "title": "Updated incident title",
        "severity": "High",
        "affected_services": "billing",
    }
    response = client.put(
        f"{settings.API_V1_STR}/incidents/{incident.id}",
        headers=superuser_token_headers,
        json=data,
    )
    assert response.status_code == 200
    content = response.json()
    assert content["title"] == data["title"]
    assert content["severity"] == data["severity"]
    assert content["affected_services"] == data["affected_services"]
    assert content["updated_at"] is not None


def test_update_incident_not_found(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    response = client.put(
        f"{settings.API_V1_STR}/incidents/{uuid.uuid4()}",
        headers=superuser_token_headers,
        json={"title": "Nope"},
    )
    assert response.status_code == 404
    assert response.json()["detail"] == "Incident not found"


def test_update_incident_not_enough_permissions(
    client: TestClient, normal_user_token_headers: dict[str, str], db: Session
) -> None:
    incident = create_random_incident(db)
    response = client.put(
        f"{settings.API_V1_STR}/incidents/{incident.id}",
        headers=normal_user_token_headers,
        json={"title": "Hijacked title"},
    )
    assert response.status_code == 403
    assert "Not enough permissions" in response.json()["detail"]


def test_assignee_can_update_workflow_fields(
    client: TestClient, superuser_token_headers: dict[str, str], db: Session
) -> None:
    assignee = create_random_user(db)
    incident = create_random_incident(db)
    response = client.put(
        f"{settings.API_V1_STR}/incidents/{incident.id}",
        headers=superuser_token_headers,
        json={"assignee_id": str(assignee.id)},
    )
    assert response.status_code == 200

    # Sign in as the assignee.
    assignee_headers = authentication_token_from_email(
        client=client, email=assignee.email, db=db
    )

    # The assignee may update workflow fields...
    response = client.put(
        f"{settings.API_V1_STR}/incidents/{incident.id}",
        headers=assignee_headers,
        json={
            "status": "Investigating",
            "investigation_notes": "Looking into the payments pods",
        },
    )
    assert response.status_code == 200
    content = response.json()
    assert content["status"] == "Investigating"
    assert content["investigation_notes"] == "Looking into the payments pods"

    # ...but not the core details owned by the reporter.
    response = client.put(
        f"{settings.API_V1_STR}/incidents/{incident.id}",
        headers=assignee_headers,
        json={"title": "Renamed by assignee"},
    )
    assert response.status_code == 403
    assert "title" in response.json()["detail"]


def test_resolve_and_reopen_incident(
    client: TestClient, superuser_token_headers: dict[str, str], db: Session
) -> None:
    incident = create_random_incident(db)

    # Resolve it
    response = client.put(
        f"{settings.API_V1_STR}/incidents/{incident.id}",
        headers=superuser_token_headers,
        json={
            "status": "Resolved",
            "resolution_notes": "Rolled back deploy v1.4.2",
        },
    )
    assert response.status_code == 200
    content = response.json()
    assert content["status"] == "Resolved"
    assert content["resolution_notes"] == "Rolled back deploy v1.4.2"
    assert content["resolved_at"] is not None

    # Reopen it
    response = client.post(
        f"{settings.API_V1_STR}/incidents/{incident.id}/reopen",
        headers=superuser_token_headers,
    )
    assert response.status_code == 200
    content = response.json()
    assert content["status"] == "Open"
    assert content["resolved_at"] is None


def test_reopen_incident_requires_resolved_or_closed(
    client: TestClient, superuser_token_headers: dict[str, str], db: Session
) -> None:
    incident = create_random_incident(db)
    response = client.post(
        f"{settings.API_V1_STR}/incidents/{incident.id}/reopen",
        headers=superuser_token_headers,
    )
    assert response.status_code == 400
    assert response.json()["detail"] == (
        "Only resolved or closed incidents can be reopened"
    )


def test_reopen_incident_not_enough_permissions(
    client: TestClient,
    superuser_token_headers: dict[str, str],
    normal_user_token_headers: dict[str, str],
    db: Session,
) -> None:
    incident = create_random_incident(db)
    client.put(
        f"{settings.API_V1_STR}/incidents/{incident.id}",
        headers=superuser_token_headers,
        json={"status": "Resolved"},
    )
    response = client.post(
        f"{settings.API_V1_STR}/incidents/{incident.id}/reopen",
        headers=normal_user_token_headers,
    )
    assert response.status_code == 403


def test_status_change_clears_resolved_at(
    client: TestClient, superuser_token_headers: dict[str, str], db: Session
) -> None:
    incident = create_random_incident(db)
    client.put(
        f"{settings.API_V1_STR}/incidents/{incident.id}",
        headers=superuser_token_headers,
        json={"status": "Resolved"},
    )
    response = client.put(
        f"{settings.API_V1_STR}/incidents/{incident.id}",
        headers=superuser_token_headers,
        json={"status": "Investigating"},
    )
    assert response.status_code == 200
    assert response.json()["resolved_at"] is None


def test_close_incident_keeps_resolved_at(
    client: TestClient, superuser_token_headers: dict[str, str], db: Session
) -> None:
    incident = create_random_incident(db)
    resolve = client.put(
        f"{settings.API_V1_STR}/incidents/{incident.id}",
        headers=superuser_token_headers,
        json={"status": "Resolved"},
    )
    resolved_at = resolve.json()["resolved_at"]

    response = client.put(
        f"{settings.API_V1_STR}/incidents/{incident.id}",
        headers=superuser_token_headers,
        json={"status": "Closed"},
    )
    assert response.status_code == 200
    content = response.json()
    assert content["status"] == "Closed"
    assert content["resolved_at"] == resolved_at


def test_incident_comments(
    client: TestClient, superuser_token_headers: dict[str, str], db: Session
) -> None:
    incident = create_random_incident(db)

    # Another authenticated user can comment on an incident they did not report.
    other_user = create_random_user(db)
    other_headers = authentication_token_from_email(
        client=client, email=other_user.email, db=db
    )

    response = client.post(
        f"{settings.API_V1_STR}/incidents/{incident.id}/comments",
        headers=other_headers,
        json={"content": "Seeing elevated latency too"},
    )
    assert response.status_code == 200
    comment = response.json()
    assert comment["content"] == "Seeing elevated latency too"
    assert comment["author_email"] == other_user.email

    response = client.get(
        f"{settings.API_V1_STR}/incidents/{incident.id}/comments",
        headers=superuser_token_headers,
    )
    assert response.status_code == 200
    content = response.json()
    assert content["count"] == 1
    assert content["data"][0]["content"] == "Seeing elevated latency too"


def test_incident_comment_empty_rejected(
    client: TestClient, superuser_token_headers: dict[str, str], db: Session
) -> None:
    incident = create_random_incident(db)
    response = client.post(
        f"{settings.API_V1_STR}/incidents/{incident.id}/comments",
        headers=superuser_token_headers,
        json={"content": ""},
    )
    assert response.status_code == 422


def test_incident_comment_on_missing_incident(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    response = client.post(
        f"{settings.API_V1_STR}/incidents/{uuid.uuid4()}/comments",
        headers=superuser_token_headers,
        json={"content": "hello"},
    )
    assert response.status_code == 404


def test_incident_activity_history(
    client: TestClient, superuser_token_headers: dict[str, str], db: Session
) -> None:
    incident = create_random_incident(db)

    # Creation is recorded.
    response = client.get(
        f"{settings.API_V1_STR}/incidents/{incident.id}/activity",
        headers=superuser_token_headers,
    )
    assert response.status_code == 200
    content = response.json()
    actions = [item["action"] for item in content["data"]]
    assert "created" in actions
    assert all(item["actor_email"] for item in content["data"])

    # Status and severity changes are recorded.
    client.put(
        f"{settings.API_V1_STR}/incidents/{incident.id}",
        headers=superuser_token_headers,
        json={"status": "Investigating", "severity": "Critical"},
    )
    response = client.get(
        f"{settings.API_V1_STR}/incidents/{incident.id}/activity",
        headers=superuser_token_headers,
    )
    content = response.json()
    actions = [item["action"] for item in content["data"]]
    assert "status_changed" in actions
    assert "severity_changed" in actions
    status_entry = next(
        item for item in content["data"] if item["action"] == "status_changed"
    )
    assert status_entry["detail"] == "Status changed from Open to Investigating"
    # Newest first
    assert content["count"] == len(content["data"]) == 3


def test_incident_activity_for_missing_incident(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    response = client.get(
        f"{settings.API_V1_STR}/incidents/{uuid.uuid4()}/activity",
        headers=superuser_token_headers,
    )
    assert response.status_code == 404


def test_delete_incident(
    client: TestClient, superuser_token_headers: dict[str, str], db: Session
) -> None:
    incident = create_random_incident(db)
    # Add a comment and confirm it is removed together with the incident.
    client.post(
        f"{settings.API_V1_STR}/incidents/{incident.id}/comments",
        headers=superuser_token_headers,
        json={"content": "to be deleted"},
    )

    response = client.delete(
        f"{settings.API_V1_STR}/incidents/{incident.id}",
        headers=superuser_token_headers,
    )
    assert response.status_code == 200
    assert response.json()["message"] == "Incident deleted successfully"

    # The incident and its children are gone (verify with a direct query so
    # the shared test session's identity map can't return a stale object).
    remaining = db.exec(
        select(func.count())
        .select_from(Incident)
        .where(col(Incident.id) == incident.id)
    ).one()
    assert remaining == 0
    response = client.get(
        f"{settings.API_V1_STR}/incidents/{incident.id}",
        headers=superuser_token_headers,
    )
    assert response.status_code == 404
    response = client.get(
        f"{settings.API_V1_STR}/incidents/{incident.id}/comments",
        headers=superuser_token_headers,
    )
    assert response.status_code == 404


def test_delete_incident_not_found(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    response = client.delete(
        f"{settings.API_V1_STR}/incidents/{uuid.uuid4()}",
        headers=superuser_token_headers,
    )
    assert response.status_code == 404


def test_delete_incident_not_enough_permissions(
    client: TestClient, normal_user_token_headers: dict[str, str], db: Session
) -> None:
    incident = create_random_incident(db)
    response = client.delete(
        f"{settings.API_V1_STR}/incidents/{incident.id}",
        headers=normal_user_token_headers,
    )
    assert response.status_code == 403
    assert response.json()["detail"] == "Not enough permissions"


def test_superuser_can_update_any_incident(
    client: TestClient, superuser_token_headers: dict[str, str], db: Session
) -> None:
    incident = create_random_incident(db)  # reported by a random user
    response = client.put(
        f"{settings.API_V1_STR}/incidents/{incident.id}",
        headers=superuser_token_headers,
        json={"title": "Superuser edited this"},
    )
    assert response.status_code == 200
    assert response.json()["title"] == "Superuser edited this"
