import uuid
from dataclasses import dataclass

from fastapi import HTTPException
from sqlmodel import Session, select

from app.models import Incident, Issue, IssueShare, User


@dataclass
class IssueAccess:
    """Resolved access rights of a user on a given issue.

    Mirrors the permission rules of the Flask reference app: the owner (or a
    superuser) has full control, while a user the issue was shared with may
    only be granted the ability to change status and/or assignee.
    """

    issue: Issue
    is_owner: bool
    can_edit_status: bool
    can_edit_assignee: bool

    @property
    def can_edit_fully(self) -> bool:
        return self.is_owner


def get_issue_or_404(session: Session, issue_id: uuid.UUID) -> Issue:
    issue = session.get(Issue, issue_id)
    if not issue:
        raise HTTPException(status_code=404, detail="Issue not found")
    return issue


def get_issue_access(session: Session, issue_id: uuid.UUID, user: User) -> IssueAccess:
    """Load an issue and resolve the current user's access to it.

    Raises 404 if the issue doesn't exist, and 403 if the user has no
    relationship to it (not owner, not superuser, not shared with).
    """
    issue = get_issue_or_404(session, issue_id)

    if user.is_superuser or issue.owner_id == user.id:
        return IssueAccess(
            issue=issue, is_owner=True, can_edit_status=True, can_edit_assignee=True
        )

    share = session.exec(
        select(IssueShare).where(
            IssueShare.issue_id == issue_id, IssueShare.user_id == user.id
        )
    ).first()
    if not share:
        raise HTTPException(status_code=403, detail="Not enough permissions")

    return IssueAccess(
        issue=issue,
        is_owner=False,
        can_edit_status=share.can_edit_status,
        can_edit_assignee=share.can_edit_assignee,
    )


@dataclass
class IncidentAccess:
    """Resolved access rights of a user on a given incident.

    Incidents are organisational records: every authenticated user may read
    them and add comments. Editing the core details (title, description,
    severity, affected services) and deleting are reserved for the reporter
    (or a superuser); the assigned engineer may additionally update the
    workflow fields (status, notes, assignment).
    """

    incident: Incident
    is_owner: bool
    can_edit: bool
    can_update_status: bool
    can_delete: bool


def get_incident_or_404(session: Session, incident_id: uuid.UUID) -> Incident:
    incident = session.get(Incident, incident_id)
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    return incident


def get_incident_access(
    session: Session, incident_id: uuid.UUID, user: User
) -> IncidentAccess:
    """Load an incident and resolve the current user's access to it.

    Raises 404 if the incident doesn't exist.
    """
    incident = get_incident_or_404(session, incident_id)

    is_owner = user.is_superuser or incident.reporter_id == user.id
    is_assignee = incident.assignee_id is not None and incident.assignee_id == user.id

    return IncidentAccess(
        incident=incident,
        is_owner=is_owner,
        can_edit=is_owner,
        can_update_status=is_owner or is_assignee,
        can_delete=is_owner,
    )
