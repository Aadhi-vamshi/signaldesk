from sqlmodel import Session

from app import crud
from app.models import Incident, IncidentCreate
from tests.utils.user import create_random_user
from tests.utils.utils import random_lower_string


def create_random_incident(db: Session, reporter_id=None) -> Incident:
    if reporter_id is None:
        user = create_random_user(db)
        reporter_id = user.id
    assert reporter_id is not None
    incident_in = IncidentCreate(
        title=random_lower_string(), description=random_lower_string()
    )
    return crud.create_incident(
        session=db, incident_in=incident_in, reporter_id=reporter_id
    )
