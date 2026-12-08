"""Public agency listings for the "Who you'll meet" section.

A traveller can pick an individual guide or the agency that offers the
experience; the agency card carries the guides it would assign, so choosing one
still ends in a normal guide-backed booking.
"""

from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.v1.bookings import TRAVELER_OR_GUIDE
from app.core.database import get_db
from app.models.user import User
from app.schemas.agency import AgencyResponse
from app.services.agency_service import agency_catalog_guide_ids, list_agencies

router = APIRouter(prefix="/agencies", tags=["agencies"])


@router.get("", response_model=list[AgencyResponse])
def list_experience_agencies(
    experience_id: Optional[int] = Query(default=None, ge=1),
    db: Session = Depends(get_db),
) -> list[dict]:
    """Active agencies that staff this experience (or all, without a filter)."""
    return list_agencies(db, experience_id)


@router.get("/{agency_id}/availability")
def agency_availability(
    agency_id: int,
    experience_id: int = Query(ge=1),
    date: str = Query(pattern=r"^\d{4}-\d{2}-\d{2}$"),
    checkout: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(TRAVELER_OR_GUIDE),
) -> dict:
    """Whether any of the agency's guides can take the whole stay."""
    from app.services.booking_service import BookingService

    catalog_ids = agency_catalog_guide_ids(db, agency_id, experience_id)
    if not catalog_ids:
        return {"available": False, "guide_ids": []}
    available = BookingService(db).available_guide_ids(
        experience_id,
        date,
        checkout=checkout,
        catalog_guide_ids=catalog_ids,
        exclude_user_id=current_user.id,
    )
    return {"available": bool(available), "guide_ids": available}
