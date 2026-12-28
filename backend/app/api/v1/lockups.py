"""Experience lockup period endpoints.

Access gates:
- Content Manager (or admin, implicitly) configures lockup rules and reviews
  exception requests.
- Guides read active lockups, submit their own exception requests, and may
  cancel a pending request.  Every guide route is scoped to the signed-in user.
"""

from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.core.roles import CONTENT_MANAGER, GUIDE
from app.models.user import User
from app.schemas.lockup import (
    LockupDecision,
    LockupExceptionCreate,
    LockupRevoke,
    LockupUpsert,
)
from app.services.lockup_service import LockupService

router = APIRouter(prefix="/lockups", tags=["lockups"])

GUIDE_ONLY = require_role(GUIDE)
MANAGER = require_role(CONTENT_MANAGER)


# --------------------------------------------------------------------------- #
# Content Manager: lockup rules                                               #
# --------------------------------------------------------------------------- #
@router.get("/experiences")
def list_lockup_experiences(
    manager: User = Depends(MANAGER), db: Session = Depends(get_db)
) -> list:
    """Every experience with its current lockup rule and locked window."""
    return LockupService(db).list_experiences()


@router.put("/experiences/{experience_id}")
def upsert_lockup(
    experience_id: int,
    payload: LockupUpsert,
    manager: User = Depends(MANAGER),
    db: Session = Depends(get_db),
) -> dict:
    """Create or update the lockup period for one experience.

    Existing open dates inside the new window are closed, except dates with an
    active booking or an approved guide override.
    """
    return LockupService(db).upsert_lockup(
        manager,
        experience_id,
        payload.lockup_days,
        payload.experience_start_date,
        payload.is_active,
    )


@router.delete("/experiences/{experience_id}")
def deactivate_lockup(
    experience_id: int,
    manager: User = Depends(MANAGER),
    db: Session = Depends(get_db),
) -> dict:
    """Turn off the lockup for an experience without deleting its history."""
    return LockupService(db).deactivate_lockup(manager, experience_id)


# --------------------------------------------------------------------------- #
# Guide: active lockups and exception requests                                #
# --------------------------------------------------------------------------- #
@router.get("/guide/lockups")
def guide_active_lockups(
    guide: User = Depends(GUIDE_ONLY), db: Session = Depends(get_db)
) -> list:
    """Active lockup periods a guide can request an exception against."""
    return LockupService(db).list_guide_lockups()


@router.get("/guide/requests")
def guide_list_requests(
    guide: User = Depends(GUIDE_ONLY), db: Session = Depends(get_db)
) -> list:
    """The signed-in guide's own lockup exception requests."""
    return LockupService(db).list_my_requests(int(guide.id))


@router.post("/guide/requests", status_code=201)
def guide_create_request(
    payload: LockupExceptionCreate,
    guide: User = Depends(GUIDE_ONLY),
    db: Session = Depends(get_db),
) -> dict:
    """Submit an exception request with a formal reason."""
    return LockupService(db).submit_request(
        guide,
        payload.experience_id,
        payload.interval_start,
        payload.interval_end,
        payload.reason,
    )


@router.post("/guide/requests/{request_id}/cancel")
def guide_cancel_request(
    request_id: int,
    guide: User = Depends(GUIDE_ONLY),
    db: Session = Depends(get_db),
) -> dict:
    """Withdraw a pending request before a manager decides it."""
    return LockupService(db).cancel_request(int(guide.id), request_id)


# --------------------------------------------------------------------------- #
# Content Manager: review queue and manual override                           #
# --------------------------------------------------------------------------- #
@router.get("/requests")
def lockup_request_queue(
    status: Optional[str] = Query(default=None, max_length=20),
    manager: User = Depends(MANAGER),
    db: Session = Depends(get_db),
) -> list:
    """Review queue.  ``status`` filters by state; omit or pass ``all`` for all."""
    return LockupService(db).queue(status=status)


@router.post("/requests/{request_id}/decision")
def decide_lockup_request(
    request_id: int,
    payload: LockupDecision,
    manager: User = Depends(MANAGER),
    db: Session = Depends(get_db),
) -> dict:
    """Approve (optionally with a narrowed override interval) or deny a request."""
    return LockupService(db).decide_request(
        manager,
        request_id,
        payload.action,
        payload.notes,
        payload.override_start,
        payload.override_end,
    )


@router.post("/requests/{request_id}/revoke")
def revoke_lockup_override(
    request_id: int,
    payload: LockupRevoke,
    manager: User = Depends(MANAGER),
    db: Session = Depends(get_db),
) -> dict:
    """Revoke an approved override.  Dates with active bookings stay open."""
    return LockupService(db).revoke_override(manager, request_id, payload.notes)
