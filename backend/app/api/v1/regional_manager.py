"""Regional Manager change-approval endpoints.

These routes implement the review half of the TRD's workflow.  Every route is
admitted by role (``regional-head``, with ``admin`` passing implicitly through
``has_access``) and then scoped to the manager's region in the service layer —
the region predicate is applied to the change request's frozen ``province``,
never to a value supplied by the client.
"""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.core.roles import ADMIN, REGIONAL_HEAD
from app.models.user import User
from app.schemas.guide_assignment import GuideAssignmentReviewRequest
from app.services.guide_assignment_service import GuideAssignmentService

router = APIRouter(prefix="/regional-manager", tags=["regional-manager"])

REVIEWER = require_role(REGIONAL_HEAD)


def _decision_from_payload(payload: GuideAssignmentReviewRequest) -> tuple[str, Optional[str]]:
    decision = payload.decision or payload.status
    note = payload.note or payload.decision_notes
    if not decision:
        raise HTTPException(
            status_code=422, detail="decision is required (approve, reject, request_changes)"
        )
    # Accept the dashboard's verb wording as well as the stored status.
    if decision == "approve":
        decision = "approved"
    elif decision == "reject":
        decision = "rejected"
    return decision, note


@router.get("/change-requests")
def list_change_requests(
    status: str = Query(default="pending"),
    province: Optional[str] = Query(default=None),
    experience_type: Optional[str] = Query(default=None),
    guide_id: Optional[int] = Query(default=None),
    q: Optional[str] = Query(default=None),
    submitted_from: Optional[str] = Query(default=None),
    submitted_to: Optional[str] = Query(default=None),
    sort: str = Query(default="submitted_at"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(REVIEWER),
) -> dict:
    """Region-scoped review queue.

    ``province`` is honoured for admins; a regional head's own region always
    wins (the service applies both predicates, fail-closed).
    """
    result = GuideAssignmentService(db).list_requests_page(
        current_user,
        status or None,
        province=province if current_user.role == ADMIN else None,
        experience_type=experience_type,
        guide_id=guide_id,
        q=q,
        submitted_from=submitted_from,
        submitted_to=submitted_to,
        page=page,
        page_size=page_size,
    )
    if sort == "age":
        result["items"].sort(
            key=lambda item: item.get("age_hours") or 0, reverse=True
        )
    return result


@router.get("/change-requests/counts")
def change_request_counts(
    db: Session = Depends(get_db),
    current_user: User = Depends(REVIEWER),
) -> dict:
    """Badge counts for the manager's region."""
    return GuideAssignmentService(db).queue_counts(current_user)


@router.get("/change-requests/{request_id}")
def get_change_request(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(REVIEWER),
) -> dict:
    """Full old-vs-new comparison DTO."""
    return GuideAssignmentService(db).get_request_comparison(current_user, request_id)


@router.post("/change-requests/{request_id}/decision")
def decide_change_request(
    request_id: int,
    payload: GuideAssignmentReviewRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(REVIEWER),
) -> dict:
    """Approve (apply immediately), reject, or send back for changes.

    An approval is applied in the same transaction that records the decision,
    so the guide's card flips to live the moment it succeeds.
    """
    decision, note = _decision_from_payload(payload)
    return GuideAssignmentService(db).review_request(
        current_user,
        request_id,
        decision,
        note,
        expected_version=payload.expected_version,
        idempotency_key=payload.idempotency_key,
    )


@router.get("/change-requests/{request_id}/audit")
def get_change_request_audit(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(REVIEWER),
) -> list[dict]:
    """Append-only transition history for one request."""
    return GuideAssignmentService(db).list_audit(current_user, request_id)
