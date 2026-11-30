import uuid
from typing import Any

from fastapi import APIRouter, HTTPException
from sqlalchemy import or_
from sqlmodel import col, func, select

from app import crud
from app.api.deps import CurrentUser, SessionDep
from app.core.permissions import IncidentAccess, get_incident_access
from app.models import (
    Incident,
    IncidentActivitiesPublic,
    IncidentActivity,
    IncidentActivityPublic,
    IncidentComment,
    IncidentCommentCreate,
    IncidentCommentPublic,
    IncidentCommentsPublic,
    IncidentCreate,
    IncidentDetailPublic,
    IncidentPublic,
    IncidentSeverity,
    IncidentsPublic,
    IncidentStatus,
    IncidentUpdate,
    Message,
    User,
    get_datetime_utc,
)

router = APIRouter(prefix="/incidents", tags=["incidents"])

# Fields the reporter (or a superuser) may edit directly.
DETAIL_FIELDS = {"title", "description", "severity", "affected_services", "due_date"}
# Fields the reporter, superuser, or assigned engineer may update.
WORKFLOW_FIELDS = {"status", "investigation_notes", "resolution_notes", "assignee_id"}

RESOLVED_STATUSES = {IncidentStatus.RESOLVED, IncidentStatus.CLOSED}


def _incident_to_public(incident: Incident) -> IncidentPublic:
    return IncidentPublic(
        **incident.model_dump(),
        reporter_email=incident.reporter.email,
        assignee_email=incident.assignee.email if incident.assignee else None,
    )


def _require_user(session: SessionDep, user_id: uuid.UUID) -> User:
    user = session.get(User, user_id)
    if not user:
        raise HTTPException(status_code=400, detail="User not found")
    return user


def _record_activity(
    incident_id: uuid.UUID, actor_id: uuid.UUID, action: str, detail: str | None
) -> IncidentActivity:
    return IncidentActivity(
        incident_id=incident_id, actor_id=actor_id, action=action, detail=detail
    )


@router.get("/", response_model=IncidentsPublic)
def read_incidents(
    session: SessionDep,
    # CurrentUser is the authentication dependency for this endpoint.
    current_user: CurrentUser,  # noqa: ARG001
    skip: int = 0,
    limit: int = 100,
    status: IncidentStatus | None = None,
    severity: IncidentSeverity | None = None,
    assignee_id: uuid.UUID | None = None,
    q: str | None = None,
) -> Any:
    """
    Retrieve incidents. Incidents are organisational records: every
    authenticated user can see them, with optional filters.
    """
    filters: list[Any] = []
    if status is not None:
        filters.append(col(Incident.status) == status)
    if severity is not None:
        filters.append(col(Incident.severity) == severity)
    if assignee_id is not None:
        filters.append(col(Incident.assignee_id) == assignee_id)
    if q:
        pattern = f"%{q}%"
        filters.append(
            or_(
                col(Incident.title).ilike(pattern),
                col(Incident.description).ilike(pattern),
                col(Incident.affected_services).ilike(pattern),
            )
        )

    count_statement = select(func.count()).select_from(Incident).where(*filters)
    count = session.exec(count_statement).one()

    statement = (
        select(Incident)
        .where(*filters)
        .order_by(col(Incident.created_at).desc())
        .offset(skip)
        .limit(limit)
    )
    incidents = session.exec(statement).all()

    incidents_public = [_incident_to_public(incident) for incident in incidents]
    return IncidentsPublic(data=incidents_public, count=count)


@router.get("/{id}", response_model=IncidentDetailPublic)
def read_incident(session: SessionDep, current_user: CurrentUser, id: uuid.UUID) -> Any:
    """
    Get incident by ID, including the current user's permissions on it.
    """
    access = get_incident_access(session, id, current_user)
    incident = access.incident
    return IncidentDetailPublic(
        **_incident_to_public(incident).model_dump(),
        is_owner=access.is_owner,
        can_edit=access.can_edit,
        can_update_status=access.can_update_status,
        can_delete=access.can_delete,
    )


@router.post("/", response_model=IncidentPublic)
def create_incident(
    *, session: SessionDep, current_user: CurrentUser, incident_in: IncidentCreate
) -> Any:
    """
    Create a new incident. It always starts with status Open.
    """
    if incident_in.assignee_id is not None:
        _require_user(session, incident_in.assignee_id)

    # crud.create_incident also records the initial "created" activity entry.
    incident = crud.create_incident(
        session=session, incident_in=incident_in, reporter_id=current_user.id
    )
    return _incident_to_public(incident)


@router.put("/{id}", response_model=IncidentPublic)
def update_incident(
    *,
    session: SessionDep,
    current_user: CurrentUser,
    id: uuid.UUID,
    incident_in: IncidentUpdate,
) -> Any:
    """
    Update an incident.

    The reporter (or a superuser) may change any field. The assigned
    engineer may only change `status`, `investigation_notes`,
    `resolution_notes` and `assignee_id`. Every change is recorded in the
    activity history.
    """
    access: IncidentAccess = get_incident_access(session, id, current_user)
    incident = access.incident

    update_dict = incident_in.model_dump(exclude_unset=True)

    detail_fields_changed = set(update_dict) & DETAIL_FIELDS
    workflow_fields_changed = set(update_dict) & WORKFLOW_FIELDS

    if detail_fields_changed and not access.can_edit:
        raise HTTPException(
            status_code=403,
            detail=f"Not enough permissions to update: "
            f"{', '.join(sorted(detail_fields_changed))}",
        )
    if workflow_fields_changed and not access.can_update_status:
        raise HTTPException(
            status_code=403,
            detail=f"Not enough permissions to update: "
            f"{', '.join(sorted(workflow_fields_changed))}",
        )

    if "assignee_id" in update_dict and update_dict["assignee_id"] is not None:
        _require_user(session, update_dict["assignee_id"])

    now = get_datetime_utc()
    activities: list[IncidentActivity] = []

    changed_details = [
        field
        for field in ("title", "description", "affected_services")
        if field in update_dict and update_dict[field] != getattr(incident, field)
    ]
    if changed_details:
        activities.append(
            _record_activity(
                incident.id,
                current_user.id,
                "details_updated",
                f"Updated: {', '.join(changed_details)}",
            )
        )

    if "severity" in update_dict and update_dict["severity"] != incident.severity:
        old_severity = incident.severity
        activities.append(
            _record_activity(
                incident.id,
                current_user.id,
                "severity_changed",
                f"Severity changed from {old_severity} to {update_dict['severity']}",
            )
        )

    if "status" in update_dict and update_dict["status"] != incident.status:
        old_status = incident.status
        new_status = update_dict["status"]
        if new_status in RESOLVED_STATUSES and incident.resolved_at is None:
            incident.resolved_at = now
        if new_status not in RESOLVED_STATUSES and old_status in RESOLVED_STATUSES:
            # e.g. Resolved -> Investigating via the status selector
            incident.resolved_at = None
        activities.append(
            _record_activity(
                incident.id,
                current_user.id,
                "status_changed",
                f"Status changed from {old_status} to {new_status}",
            )
        )

    if (
        "assignee_id" in update_dict
        and update_dict["assignee_id"] != incident.assignee_id
    ):
        old_assignee = incident.assignee
        new_assignee = (
            _require_user(session, update_dict["assignee_id"])
            if update_dict["assignee_id"] is not None
            else None
        )
        if new_assignee and old_assignee:
            detail = (
                f"Assignee changed from {old_assignee.email} to {new_assignee.email}"
            )
        elif new_assignee:
            detail = f"Assigned to {new_assignee.email}"
        elif old_assignee:
            detail = f"Unassigned ({old_assignee.email})"
        else:
            detail = None
        if detail:
            activities.append(
                _record_activity(
                    incident.id, current_user.id, "assignment_changed", detail
                )
            )

    for field, action, label in (
        ("investigation_notes", "investigation_notes_updated", "Investigation notes"),
        ("resolution_notes", "resolution_notes_updated", "Resolution notes"),
    ):
        if field in update_dict and update_dict[field] != getattr(incident, field):
            activities.append(
                _record_activity(
                    incident.id, current_user.id, action, f"{label} updated"
                )
            )

    incident.sqlmodel_update(update_dict)
    incident.updated_at = now
    session.add(incident)
    for activity in activities:
        session.add(activity)
    session.commit()
    session.refresh(incident)
    return _incident_to_public(incident)


@router.post("/{id}/reopen", response_model=IncidentPublic)
def reopen_incident(
    session: SessionDep, current_user: CurrentUser, id: uuid.UUID
) -> Any:
    """
    Reopen a resolved or closed incident: status returns to Open and
    `resolved_at` is cleared.
    """
    access = get_incident_access(session, id, current_user)
    incident = access.incident

    if not access.can_update_status:
        raise HTTPException(status_code=403, detail="Not enough permissions")

    if incident.status not in RESOLVED_STATUSES:
        raise HTTPException(
            status_code=400,
            detail="Only resolved or closed incidents can be reopened",
        )

    old_status = incident.status
    incident.status = IncidentStatus.OPEN
    incident.resolved_at = None
    incident.updated_at = get_datetime_utc()
    session.add(incident)
    session.add(
        _record_activity(
            incident.id, current_user.id, "reopened", f"Reopened from {old_status}"
        )
    )
    session.commit()
    session.refresh(incident)
    return _incident_to_public(incident)


@router.delete("/{id}")
def delete_incident(
    session: SessionDep, current_user: CurrentUser, id: uuid.UUID
) -> Message:
    """
    Delete an incident (with its comments and activity history).
    Reporter or superuser only.
    """
    access = get_incident_access(session, id, current_user)
    if not access.can_delete:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    session.delete(access.incident)
    session.commit()
    return Message(message="Incident deleted successfully")


@router.get("/{id}/comments", response_model=IncidentCommentsPublic)
def read_incident_comments(
    session: SessionDep, current_user: CurrentUser, id: uuid.UUID
) -> Any:
    """
    List comments on an incident. Every authenticated user may read them.
    """
    get_incident_access(session, id, current_user)

    statement = (
        select(IncidentComment)
        .where(IncidentComment.incident_id == id)
        .order_by(col(IncidentComment.created_at).desc())
    )
    comments = session.exec(statement).all()
    data = [
        IncidentCommentPublic(
            id=comment.id,
            incident_id=comment.incident_id,
            author_id=comment.author_id,
            author_email=comment.author.email,
            content=comment.content,
            created_at=comment.created_at,
        )
        for comment in comments
    ]
    return IncidentCommentsPublic(data=data, count=len(data))


@router.post("/{id}/comments", response_model=IncidentCommentPublic)
def create_incident_comment(
    *,
    session: SessionDep,
    current_user: CurrentUser,
    id: uuid.UUID,
    comment_in: IncidentCommentCreate,
) -> Any:
    """
    Add a comment to an incident. Every authenticated user may comment.
    """
    get_incident_access(session, id, current_user)

    comment = IncidentComment(
        incident_id=id, author_id=current_user.id, content=comment_in.content
    )
    session.add(comment)
    session.commit()
    session.refresh(comment)
    return IncidentCommentPublic(
        id=comment.id,
        incident_id=comment.incident_id,
        author_id=comment.author_id,
        author_email=current_user.email,
        content=comment.content,
        created_at=comment.created_at,
    )


@router.get("/{id}/activity", response_model=IncidentActivitiesPublic)
def read_incident_activity(
    session: SessionDep, current_user: CurrentUser, id: uuid.UUID
) -> Any:
    """
    List the activity history of an incident (newest first).
    """
    get_incident_access(session, id, current_user)

    statement = (
        select(IncidentActivity)
        .where(IncidentActivity.incident_id == id)
        .order_by(col(IncidentActivity.created_at).desc())
    )
    activities = session.exec(statement).all()
    data = [
        IncidentActivityPublic(
            id=activity.id,
            incident_id=activity.incident_id,
            actor_id=activity.actor_id,
            actor_email=activity.actor.email,
            action=activity.action,
            detail=activity.detail,
            created_at=activity.created_at,
        )
        for activity in activities
    ]
    return IncidentActivitiesPublic(data=data, count=len(data))
