"""Operation Manager dashboard endpoints.

Every route is guarded by ``require_role(ADMIN, OPERATION_MANAGER)`` — admin
is implicitly authorized by ``has_access``; every other role is rejected with
403.  Guide availability and guide assignment reuse the project's existing
availability/assignment services, so the dashboard never disagrees with the
traveller booking path.
"""

from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.core.roles import ADMIN, OPERATION_MANAGER
from app.models.user import User
from app.schemas.operation_manager import (
    PaymentEventCreate,
    PaymentEventUpdate,
    SpecialBookingAssignment,
    SpecialBookingStatusUpdate,
)
from app.services.operation_manager_service import OperationManagerService

router = APIRouter(prefix="/operation-manager", tags=["operation-manager"])

OPERATION_MANAGER_ONLY = require_role(ADMIN, OPERATION_MANAGER)


@router.get("/analytics/overview")
def operation_overview(
    db: Session = Depends(get_db),
    _: User = Depends(OPERATION_MANAGER_ONLY),
) -> dict:
    return OperationManagerService(db).overview()


@router.get("/analytics/agency-performance")
def operation_agency_performance(
    db: Session = Depends(get_db),
    _: User = Depends(OPERATION_MANAGER_ONLY),
) -> list[dict]:
    return OperationManagerService(db).agency_performance()


@router.get("/analytics/guide-performance")
def operation_guide_performance(
    db: Session = Depends(get_db),
    _: User = Depends(OPERATION_MANAGER_ONLY),
) -> list[dict]:
    return OperationManagerService(db).guide_performance()


@router.get("/analytics/booking-map")
def operation_booking_map(
    city: Optional[str] = Query(default=None),
    region: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(OPERATION_MANAGER_ONLY),
) -> dict:
    return OperationManagerService(db).booking_map(
        city=city, region=region, status=status
    )


@router.get("/guides")
def operation_list_guides(
    db: Session = Depends(get_db),
    _: User = Depends(OPERATION_MANAGER_ONLY),
) -> list[dict]:
    return OperationManagerService(db).list_guides()


@router.get("/guide-availability")
def operation_guide_availability(
    start: Optional[str] = Query(default=None),
    end: Optional[str] = Query(default=None),
    city: Optional[str] = Query(default=None),
    region: Optional[str] = Query(default=None),
    guide_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(OPERATION_MANAGER_ONLY),
) -> dict:
    return OperationManagerService(db).guide_availability_monitor(
        start=start, end=end, city=city, region=region, guide_id=guide_id
    )


@router.get("/special-bookings")
def operation_list_special_bookings(
    status: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(OPERATION_MANAGER_ONLY),
) -> list[dict]:
    return OperationManagerService(db).list_special_requests(status=status)


@router.post("/special-bookings/{request_id}/assign")
def operation_assign_special_booking(
    request_id: int,
    payload: SpecialBookingAssignment,
    db: Session = Depends(get_db),
    current_user: User = Depends(OPERATION_MANAGER_ONLY),
) -> dict:
    return OperationManagerService(db).assign_special_request(
        request_id, payload, actor=current_user
    )


@router.patch("/special-bookings/{request_id}")
def operation_update_special_booking(
    request_id: int,
    payload: SpecialBookingStatusUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(OPERATION_MANAGER_ONLY),
) -> dict:
    return OperationManagerService(db).update_special_request_status(
        request_id, payload.status, payload.note
    )


@router.get("/payments/events")
def operation_list_payment_events(
    status: Optional[str] = Query(default=None),
    method: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(OPERATION_MANAGER_ONLY),
) -> list[dict]:
    return OperationManagerService(db).list_payment_events(status=status, method=method)


@router.post("/payments/events", status_code=201)
def operation_record_payment_event(
    payload: PaymentEventCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(OPERATION_MANAGER_ONLY),
) -> dict:
    return OperationManagerService(db).record_payment_event(payload, actor=current_user)


@router.patch("/payments/events/{event_id}")
def operation_update_payment_event(
    event_id: int,
    payload: PaymentEventUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(OPERATION_MANAGER_ONLY),
) -> dict:
    return OperationManagerService(db).update_payment_event_status(
        event_id, payload.status, actor=current_user
    )
