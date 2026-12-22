"""Operations endpoints: host/guide applications and support tickets.

Role guards (via ``has_access``):
- Host applications: admin / regional-head
  (regional heads manage applications for their region).
- Guide applications: admin / regional-head — stored in the dedicated
  ``guide_applications`` table, separate from ``host_applications``.
- Support tickets: admin / customer-support.
Admin is the highest role and is authorized on both guard groups.

Host credential lifecycle (unified login): the applicant's password is
captured as a bcrypt hash on the *application* row; the ``users`` login
row (role=host) is minted only when regional-head/admin approves. One
row then works on the Host Dashboard and the Host Frontend.
"""

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, EmailStr
from sqlalchemy import inspect, text, func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_role
from app.core.roles import ADMIN, CUSTOMER_SUPPORT, GUIDE, HOST, REGIONAL_HEAD
from app.core.security import get_password_hash, validate_password_strength
from app.models.booking import Booking, HostExperience
from app.models.guide import Guide
from app.models.guide_application import GuideApplication
from app.models.guide_listing import GuideExperienceRequest, GuideListing, GuideProfile
from app.models.host_application import HostApplication
from app.models.guide_assignment import GuideAssignmentChangeRequest
from app.models.host_guide import HostExperienceGuide, HostGuide
from app.models.support_ticket import SupportTicket
from app.models.user import User
from app.api.v1.public import resolve_experience_reference
from app.schemas.guide_assignment import GuideAssignmentReviewRequest
from app.services.guide_assignment_service import GuideAssignmentService
from app.schemas.guide_dashboard import (
    GuideExperienceRequestReview,
)


class ExperienceGuideAssignmentCreate(BaseModel):
    """Staff request to assign a catalog guide to an experience.

    The guide appears in the traveller-facing "Who you'll meet" section
    once the assignment row exists in ``host_experience_guides``.
    """

    experience_id: int
    guide_id: int
    is_primary: bool = True


router = APIRouter()

APPLICATION_STAFF = [ADMIN, REGIONAL_HEAD]

# Regions are stored both as the short name ("Lumbini") and as the full
# province name ("Lumbini Province"), so matching a regional head to their
# guides has to normalise before comparing.
_PROVINCE_ALIASES = {
    "koshi": "koshi province",
    "koshi province": "koshi province",
    "province 1": "koshi province",
    "madhesh": "madhesh province",
    "madhesh province": "madhesh province",
    "province 2": "madhesh province",
    "bagmati": "bagmati province",
    "bagmati province": "bagmati province",
    "province 3": "bagmati province",
    "gandaki": "gandaki province",
    "gandaki province": "gandaki province",
    "province 4": "gandaki province",
    "lumbini": "lumbini province",
    "lumbini province": "lumbini province",
    "province 5": "lumbini province",
    "karnali": "karnali province",
    "karnali province": "karnali province",
    "province 6": "karnali province",
    "sudurpashchim": "sudurpashchim province",
    "sudurpaschim": "sudurpashchim province",
    "sudurpashchim province": "sudurpashchim province",
    "sudurpaschim province": "sudurpashchim province",
    "province 7": "sudurpashchim province",
}


def _normalize_region(value: Optional[str]) -> str:
    cleaned = (value or "").strip().lower()
    return _PROVINCE_ALIASES.get(cleaned, cleaned)


def _same_region(left: Optional[str], right: Optional[str]) -> bool:
    """True when both regions name the same province, whatever the spelling."""
    if not left or not right:
        return False
    return _normalize_region(left) == _normalize_region(right)


TICKET_STAFF = [ADMIN, CUSTOMER_SUPPORT]
GUIDE_APPLICATION_UPLOAD_ROOT = (
    Path(__file__).resolve().parents[2] / "private_guide_applications"
)


class HostApplicationCreate(BaseModel):
    host_name: str
    email: EmailStr
    city: Optional[str] = None
    region: Optional[str] = None
    phone: Optional[str] = None
    experience: Optional[str] = None
    # Chosen by the applicant at registration. Stored only as a bcrypt hash
    # on the application row; the real login account is minted at approval.
    # Optional so staff can also create applications by hand (those need a
    # password invite before login can be issued).
    password: Optional[str] = None


class HostApplicationReview(BaseModel):
    status: str  # approved / rejected / pending
    review_note: Optional[str] = None


class HostCredentialSetup(BaseModel):
    """Password captured with the application (plain, hashed server-side)."""

    password: str


def _ensure_host_application_columns(db: Session) -> None:
    """Add credential-lifecycle columns to pre-existing SQLite tables."""
    try:
        inspector = inspect(db.bind)
        if "host_applications" not in inspector.get_table_names():
            return
        existing = {c["name"] for c in inspector.get_columns("host_applications")}
        for name, ddl in {
            "credential_token_hash": "VARCHAR",
            "credential_password_hash": "VARCHAR",
            "details_json": "TEXT",
            "user_id": "INTEGER",
            "reviewed_by": "VARCHAR",
            "review_note": "VARCHAR",
            "reviewed_at": "DATETIME",
        }.items():
            if name not in existing:
                db.execute(
                    text(f"ALTER TABLE host_applications ADD COLUMN {name} {ddl}")
                )
        db.commit()
    except Exception:
        db.rollback()


def _hash_setup_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _provision_host_user(db: Session, app: HostApplication) -> User:
    """Mint (or re-link) the login account for an approved application.

    Idempotent: re-approving returns the linked user. Raises 409 when the
    email belongs to a *different* user, so approval can never hijack
    another account.
    """
    if app.user_id is not None:
        user = db.get(User, app.user_id)
        if user is not None:
            if user.role != HOST:
                user.role = HOST
            user.is_active = True
            db.commit()
            db.refresh(user)
            return user
    email = (app.email or "").strip().lower()
    if not email:
        raise HTTPException(status_code=422, detail="Application has no email address")
    if db.query(User).filter(User.email == email).first() is not None:
        raise HTTPException(
            status_code=409,
            detail="This email is already registered to another account.",
        )
    if not app.credential_password_hash:
        raise HTTPException(
            status_code=422,
            detail="No password was captured with this application.",
        )
    parts = (app.host_name or "").strip().split(" ", 1)
    user = User(
        email=email,
        firstName=parts[0] if parts[0] else "Host",
        lastName=parts[1] if len(parts) > 1 else "",
        hashed_password=app.credential_password_hash,
        phone=app.phone,
        role=HOST,
        region=app.region,
        is_active=True,
    )
    db.add(user)
    db.flush()
    app.user_id = user.id
    db.commit()
    db.refresh(user)
    return user

    db.commit()
    db.refresh(user)
    return user


def _ensure_guide_application_columns(db: Session) -> None:
    """Add credential-lifecycle columns to pre-existing SQLite tables."""
    try:
        inspector = inspect(db.bind)
        if "guide_applications" not in inspector.get_table_names():
            return
        existing = {c["name"] for c in inspector.get_columns("guide_applications")}
        for name, ddl in {
            "credential_token_hash": "VARCHAR",
            "credential_password_hash": "VARCHAR",
            "details_json": "TEXT",
            "user_id": "INTEGER",
            "reviewed_by": "VARCHAR",
            "review_note": "VARCHAR",
            "reviewed_at": "DATETIME",
        }.items():
            if name not in existing:
                db.execute(
                    text(f"ALTER TABLE guide_applications ADD COLUMN {name} {ddl}")
                )
        db.commit()
    except Exception:
        db.rollback()


def _provision_guide_user(db: Session, app: GuideApplication) -> User:
    """Mint (or re-link) the login account for an approved guide application.

    Idempotent: re-approving returns the linked user. Raises 409 when the
    email belongs to a *different* user, so approval can never hijack
    another account.
    """
    if app.user_id is not None:
        user = db.get(User, app.user_id)
        if user is not None:
            if user.role != GUIDE:
                user.role = GUIDE
            user.is_active = True
            db.commit()
            db.refresh(user)
            return user
    email = (app.email or "").strip().lower()
    if not email:
        raise HTTPException(status_code=422, detail="Application has no email address")
    if db.query(User).filter(User.email == email).first() is not None:
        raise HTTPException(
            status_code=409,
            detail="This email is already registered to another account.",
        )
    if not app.credential_password_hash:
        raise HTTPException(
            status_code=422,
            detail="No password was captured with this application.",
        )
    parts = (app.full_name or "").strip().split(" ", 1)
    user = User(
        email=email,
        firstName=parts[0] if parts[0] else "Guide",
        lastName=parts[1] if len(parts) > 1 else "",
        hashed_password=app.credential_password_hash,
        phone=app.phone,
        role=GUIDE,
        region=app.region,
        is_active=True,
    )
    db.add(user)
    db.flush()
    app.user_id = user.id
    db.commit()
    db.refresh(user)
    return user


def _application_details(app: GuideApplication) -> dict:
    """Decode the free-form application details blob without trusting it."""
    try:
        details = json.loads(app.details_json or "{}")
    except (TypeError, json.JSONDecodeError):
        return {}
    return details if isinstance(details, dict) else {}


def _profile_for_approved_guide(
    db: Session,
    app: GuideApplication,
    guide_user: User,
    details: dict,
) -> Guide:
    """Resolve the public catalog row this approved guide owns.

    Accounts created from the frontend catalog carry the catalog id/name in
    ``details_json``.  Unique names can reuse an existing backend profile;
    duplicate names (two "Apicha" or "Sita" entries) must use their own row so
    one account can never take over the other guide's assignments.
    """
    catalog_id = details.get("catalog_guide_id")
    try:
        catalog_id = int(catalog_id) if catalog_id is not None else None
    except (TypeError, ValueError):
        catalog_id = None

    catalog_name = str(
        details.get("catalog_guide_name")
        or app.full_name
        or guide_user.email
        or "Guide"
    ).strip()
    name_is_unique = bool(details.get("catalog_name_is_unique", True))

    profile = None
    if catalog_id is not None:
        candidate = db.get(Guide, catalog_id)
        if candidate is not None and candidate.name == catalog_name:
            profile = candidate
    if profile is None and name_is_unique:
        profile = (
            db.query(Guide)
            .filter(Guide.name == catalog_name)
            .order_by(Guide.id.asc())
            .first()
        )

    if profile is None:
        now = datetime.now(timezone.utc)
        image = str(details.get("image") or "/images/placeholder.svg")
        profile = Guide(
            name=catalog_name,
            image=image,
            role=str(details.get("role") or "Experience Guide"),
            rating=float(details.get("rating") or 4.8),
            reviews=int(details.get("reviews") or 0),
            bio=str(details.get("bio") or guide_user.bio or ""),
            languages=list(details.get("languages") or ["English", "Nepali"]),
            verified=True,
            lives_in=details.get("city") or guide_user.region,
            cities=list(
                details.get("cities")
                or ([guide_user.region] if guide_user.region else [])
            ),
            gallery=[image],
            is_active=True,
            created_at=now,
            updated_at=now,
        )
        # A duplicate-name guide (e.g. the second Apicha/Sita) keeps the
        # frontend catalog id so links and assignments stay unambiguous.  Only
        # use it when that exact row id is still free.
        if catalog_id is not None and db.get(Guide, catalog_id) is None:
            profile.id = catalog_id
        db.add(profile)
        db.flush()
    else:
        profile.verified = True
        profile.is_active = True
        if not profile.image:
            profile.image = str(details.get("image") or "/images/placeholder.svg")

    return profile


def _activate_guide_account(
    db: Session,
    app: GuideApplication,
    guide_user: User,
    reviewer: Optional[User],
) -> Guide:
    """Make an approved application usable across the guide experience.

    Approval is more than a status flag: the account needs its public catalog
    profile, an active host-guide ownership row (used to resolve bookings and
    dashboard assignments), and an onboarding profile so the guide console has
    a complete identity.  Every step is idempotent.
    """
    details = _application_details(app)
    guide_user.role = GUIDE
    guide_user.is_active = True
    if details.get("region"):
        guide_user.region = details["region"]
    if details.get("bio") and not guide_user.bio:
        guide_user.bio = details["bio"]
    if details.get("image") and not guide_user.avatar_url:
        guide_user.avatar_url = details["image"]

    profile = _profile_for_approved_guide(db, app, guide_user, details)

    link = (
        db.query(HostGuide)
        .filter(HostGuide.guide_user_id == guide_user.id)
        .order_by(HostGuide.id.asc())
        .first()
    )
    if link is None:
        link = HostGuide(
            host_id=reviewer.id if reviewer is not None else guide_user.id,
            guide_user_id=guide_user.id,
            guide_id=profile.id,
            full_name=app.full_name or profile.name,
            email=guide_user.email,
            phone=app.phone,
            city=details.get("city") or app.city,
            region=details.get("region") or app.region,
            documents=[],
            status="active",
        )
        db.add(link)
    else:
        link.guide_id = profile.id
        link.status = "active"
        link.full_name = app.full_name or link.full_name
        link.email = guide_user.email
        link.region = details.get("region") or app.region or link.region
        link.city = details.get("city") or app.city or link.city

    onboarding = (
        db.query(GuideProfile)
        .filter(GuideProfile.guide_user_id == guide_user.id)
        .first()
    )
    if onboarding is None:
        onboarding = GuideProfile(guide_user_id=guide_user.id)
        db.add(onboarding)
    onboarding.display_name = onboarding.display_name or app.full_name or profile.name
    onboarding.cities = onboarding.cities or list(
        details.get("cities") or profile.cities or []
    )
    onboarding.languages = onboarding.languages or list(
        details.get("languages") or profile.languages or []
    )
    onboarding.bio = onboarding.bio or details.get("bio") or profile.bio
    onboarding.expertise_areas = onboarding.expertise_areas or list(
        details.get("expertise_areas") or ["tour"]
    )
    onboarding.years_experience = onboarding.years_experience or details.get(
        "years_experience"
    )
    onboarding.default_max_guests = onboarding.default_max_guests or int(
        details.get("default_max_guests") or 10
    )
    if details.get("onboarding_completed") is True:
        onboarding.onboarding_completed = True

    app.user_id = guide_user.id
    db.commit()
    db.refresh(profile)
    return profile


class GuideApplicationCreate(BaseModel):
    full_name: str
    email: str
    city: Optional[str] = None
    region: Optional[str] = None
    phone: Optional[str] = None
    nin_number: Optional[str] = None
    documents: Optional[str] = None
    # Chosen by the applicant at registration. Stored only as a bcrypt hash
    # on the application row; the real login account is minted at approval.
    password: Optional[str] = None


class GuideApplicationReview(BaseModel):
    status: str  # approved / rejected / pending
    review_note: Optional[str] = None


class SupportTicketCreate(BaseModel):
    subject: str
    description: Optional[str] = None
    customer_name: Optional[str] = None
    customer_email: Optional[str] = None
    priority: Optional[str] = "medium"


class SupportTicketUpdate(BaseModel):
    status: Optional[str] = None  # open / in_progress / resolved / closed
    priority: Optional[str] = None
    assigned_to: Optional[str] = None
    resolution: Optional[str] = None  # support staff resolution note


# ---------------- Host applications ----------------


@router.get("/host-applications")
def list_host_applications(
    region: Optional[str] = None,
    status_filter: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(*APPLICATION_STAFF)),
):
    query = db.query(HostApplication)
    # Regional heads only see applications for their assigned region.
    if current_user.role == REGIONAL_HEAD and current_user.region:
        query = query.filter(HostApplication.region == current_user.region)
    elif region:
        query = query.filter(HostApplication.region == region)
    if status_filter:
        query = query.filter(HostApplication.status == status_filter)
    apps = query.order_by(HostApplication.created_at.desc()).all()
    return [
        {
            "id": a.id,
            "host_name": a.host_name,
            "email": a.email,
            "city": a.city,
            "region": a.region,
            "phone": a.phone,
            "experience": a.experience,
            "status": a.status,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        }
        for a in apps
    ]


@router.post("/host-applications", status_code=status.HTTP_201_CREATED)
def create_host_application(
    payload: HostApplicationCreate, db: Session = Depends(get_db)
):
    _ensure_host_application_columns(db)
    data = payload.model_dump()
    plaintext_password = data.pop("password", None)
    app = HostApplication(**data, status="pending")
    if plaintext_password:
        valid, msg = validate_password_strength(plaintext_password)
        if not valid:
            raise HTTPException(status_code=422, detail=msg)
        app.credential_password_hash = get_password_hash(plaintext_password)
    db.add(app)
    db.commit()
    db.refresh(app)
    return {"id": app.id, "status": app.status}


@router.patch("/host-applications/{application_id}")
def review_host_application(
    application_id: int,
    payload: HostApplicationReview,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(*APPLICATION_STAFF)),
):
    if payload.status not in ("approved", "rejected", "pending"):
        raise HTTPException(status_code=422, detail="Invalid status")
    _ensure_host_application_columns(db)
    app = db.get(HostApplication, application_id)
    if app is None:
        raise HTTPException(status_code=404, detail="Host application not found")
    # Regional heads may only act within their own region.
    if (
        current_user.role == REGIONAL_HEAD
        and current_user.region
        and app.region != current_user.region
    ):
        raise HTTPException(status_code=403, detail="Application outside your region")

    # Record the reviewer's decision on the application row itself.
    app.status = payload.status
    app.reviewed_by = current_user.email
    app.review_note = payload.review_note
    from datetime import datetime, timezone

    app.reviewed_at = datetime.now(timezone.utc)

    user = None
    if payload.status == "approved":
        # Approval is the single moment the login account is minted and
        # activated. Before this, the applicant has no usable credentials.
        user = _provision_host_user(db, app)
    db.commit()
    return {
        "id": app.id,
        "status": app.status,
        "login_email": user.email if user else None,
        "user_id": user.id if user else app.user_id,
    }


@router.get("/host/me/application")
def get_my_host_application(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return the current user's host application status for the dashboard.

    A host can only reach this endpoint once they have a login account
    (minted at approval), so the linked application is guaranteed to exist
    and be approved.
    """
    _ensure_host_application_columns(db)
    app = (
        db.query(HostApplication)
        .filter(HostApplication.email == current_user.email)
        .order_by(HostApplication.created_at.desc())
        .first()
    )
    if app is None:
        raise HTTPException(status_code=404, detail="No host application found")
    return {
        "status": app.status,
        "reviewed_by": app.reviewed_by,
        "reviewed_at": app.reviewed_at.isoformat() if app.reviewed_at else None,
    }


# ---------------- Guide applications (separate from Hosts) ----------------


@router.get("/guide-applications")
def list_guide_applications(
    region: Optional[str] = None,
    status_filter: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(*APPLICATION_STAFF)),
):
    query = db.query(GuideApplication)
    # Regional heads only see applications for their assigned region.
    if current_user.role == REGIONAL_HEAD:
        if not current_user.region:
            raise HTTPException(
                status_code=403, detail="Regional head has no assigned region"
            )
        query = query.filter(GuideApplication.region == current_user.region)
    elif region:
        query = query.filter(GuideApplication.region == region)
    if status_filter:
        query = query.filter(GuideApplication.status == status_filter)
    apps = query.order_by(GuideApplication.created_at.desc()).all()
    results = []
    for application in apps:
        details = _application_details(application)
        files = details.get("files", {}) if isinstance(details, dict) else {}
        account = db.get(User, application.user_id) if application.user_id else None
        results.append(
            {
                "id": application.id,
                "full_name": application.full_name,
                "email": application.email,
                "city": application.city,
                "region": application.region,
                "phone": application.phone,
                "nin_number": application.nin_number,
                "documents": application.documents,
                "uploaded_files": [
                    {
                        "key": key,
                        "filename": item.get("filename"),
                        "content_type": item.get("content_type"),
                    }
                    for key, item in files.items()
                    if isinstance(item, dict)
                ],
                "status": application.status,
                "user_id": application.user_id,
                "account_status": (
                    "active"
                    if account and account.is_active
                    else "inactive" if account else "not provisioned"
                ),
                "catalog_guide_id": details.get("catalog_guide_id"),
                "reviewed_by": application.reviewed_by,
                "created_at": (
                    application.created_at.isoformat()
                    if application.created_at
                    else None
                ),
            }
        )
    return results


@router.get("/guide-applications/{application_id}/documents/{document_key}")
def get_guide_application_document(
    application_id: int,
    document_key: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(*APPLICATION_STAFF)),
):
    application = db.get(GuideApplication, application_id)
    if application is None:
        raise HTTPException(status_code=404, detail="Guide application not found")
    if current_user.role == REGIONAL_HEAD:
        if not current_user.region:
            raise HTTPException(
                status_code=403, detail="Regional head has no assigned region"
            )
        if application.region != current_user.region:
            raise HTTPException(
                status_code=403, detail="Application outside your region"
            )

    try:
        details = json.loads(application.details_json or "{}")
        metadata = details.get("files", {}).get(document_key)
    except (TypeError, json.JSONDecodeError, AttributeError):
        metadata = None
    if not isinstance(metadata, dict):
        raise HTTPException(status_code=404, detail="Application document not found")
    stored_name = metadata.get("stored_name")
    if not isinstance(stored_name, str) or Path(stored_name).name != stored_name:
        raise HTTPException(status_code=404, detail="Application document not found")
    document_path = GUIDE_APPLICATION_UPLOAD_ROOT / stored_name
    if not document_path.is_file():
        raise HTTPException(status_code=404, detail="Application document not found")
    return FileResponse(
        document_path,
        media_type=metadata.get("content_type", "application/octet-stream"),
        filename=metadata.get("filename", document_key),
        content_disposition_type="inline",
    )


@router.delete(
    "/guide-applications/{application_id}", status_code=status.HTTP_204_NO_CONTENT
)
def delete_guide_application(
    application_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(*APPLICATION_STAFF)),
):
    application = db.get(GuideApplication, application_id)
    if application is None:
        raise HTTPException(status_code=404, detail="Guide application not found")
    if current_user.role == REGIONAL_HEAD:
        if not current_user.region:
            raise HTTPException(
                status_code=403, detail="Regional head has no assigned region"
            )
        if application.region != current_user.region:
            raise HTTPException(
                status_code=403, detail="Application outside your region"
            )
    try:
        details = json.loads(application.details_json or "{}")
        files = details.get("files", {})
    except (TypeError, json.JSONDecodeError, AttributeError):
        files = {}
    stored_paths = (
        [
            GUIDE_APPLICATION_UPLOAD_ROOT / item["stored_name"]
            for item in files.values()
            if isinstance(item, dict)
            and isinstance(item.get("stored_name"), str)
            and Path(item["stored_name"]).name == item["stored_name"]
        ]
        if isinstance(files, dict)
        else []
    )
    db.delete(application)
    if application.user_id is not None:
        guide_user = db.get(User, application.user_id)
        if guide_user is not None:
            guide_user.is_active = False
    db.commit()
    for stored_path in stored_paths:
        stored_path.unlink(missing_ok=True)
    return None


@router.post("/guide-applications", status_code=status.HTTP_201_CREATED)
def create_guide_application(
    payload: GuideApplicationCreate, db: Session = Depends(get_db)
):
    _ensure_guide_application_columns(db)
    data = payload.model_dump()
    plaintext_password = data.pop("password", None)
    app = GuideApplication(**data, status="pending")
    if plaintext_password:
        valid, msg = validate_password_strength(plaintext_password)
        if not valid:
            raise HTTPException(status_code=422, detail=msg)
        app.credential_password_hash = get_password_hash(plaintext_password)
    db.add(app)
    db.commit()
    db.refresh(app)
    return {"id": app.id, "status": app.status}


@router.patch("/guide-applications/{application_id}")
def review_guide_application(
    application_id: int,
    payload: GuideApplicationReview,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(*APPLICATION_STAFF)),
):
    if payload.status not in ("approved", "rejected", "pending"):
        raise HTTPException(status_code=422, detail="Invalid status")
    _ensure_guide_application_columns(db)
    app = db.get(GuideApplication, application_id)
    if app is None:
        raise HTTPException(status_code=404, detail="Guide application not found")
    # Regional heads may only act within their own region.
    if current_user.role == REGIONAL_HEAD:
        if not current_user.region:
            raise HTTPException(
                status_code=403, detail="Regional head has no assigned region"
            )
        if app.region != current_user.region:
            raise HTTPException(
                status_code=403, detail="Application outside your region"
            )

    # Record the reviewer's decision on the application row itself.
    app.status = payload.status
    app.reviewed_by = current_user.email
    app.review_note = payload.review_note
    from datetime import datetime, timezone

    app.reviewed_at = datetime.now(timezone.utc)

    user = None
    if payload.status == "approved":
        # Approval is the single moment the login account is minted and
        # activated. Before this, the applicant has no usable credentials.
        user = _provision_guide_user(db, app)
        if user is not None:
            _activate_guide_account(db, app, user, current_user)
    elif app.user_id is not None:
        # Re-opening or rejecting an application must also close the door on
        # the linked account; otherwise a previously approved guide could keep
        # signing in after their approval was withdrawn.
        linked_user = db.get(User, app.user_id)
        if linked_user is not None:
            linked_user.is_active = False
    db.commit()
    return {
        "id": app.id,
        "status": app.status,
        "login_email": user.email if user else None,
        "user_id": user.id if user else app.user_id,
        "catalog_guide_id": _application_details(app).get("catalog_guide_id"),
    }


# ---------------- Guide experience requests (Regional Head review queue) ----------------


@router.get("/guide-experience-requests")
def list_guide_experience_requests(
    status_filter: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(*APPLICATION_STAFF)),
):
    """Regional Head (or admin) queue of guide experience assignment requests.

    Regional heads only see requests for guides in their assigned region.
    """
    query = db.query(GuideExperienceRequest)
    if current_user.role == REGIONAL_HEAD and not current_user.region:
        raise HTTPException(
            status_code=403, detail="Regional head has no assigned region"
        )
    if status_filter:
        query = query.filter(GuideExperienceRequest.status == status_filter)
    rows = query.order_by(GuideExperienceRequest.created_at.desc()).all()
    results = []
    for row in rows:
        guide = db.get(User, row.guide_user_id)
        # Regional heads only see requests for guides in their region.  This is
        # checked in Python so "Lumbini" and "Lumbini Province" both match.
        if current_user.role == REGIONAL_HEAD and not _same_region(
            guide.region if guide else None, current_user.region
        ):
            continue
        experience = None
        booking = None
        if row.experience_id:
            # Experience ids carry their source: 100000 + host experience id or
            # 200000 + guide listing id.  Older requests may still point at the
            # in-memory mock catalogue (ids 1-12), which the resolver also
            # matches so the reviewer's "Target" column stays populated.
            experience = resolve_experience_reference(db, row.experience_id)
        if row.booking_id:
            booking = db.get(Booking, row.booking_id)
        results.append(
            {
                "id": row.id,
                "guide_user_id": row.guide_user_id,
                "guide_name": (
                    f"{(guide.firstName or '')} {(guide.lastName or '')}".strip()
                    or guide.email
                    if guide
                    else None
                ),
                "guide_email": guide.email if guide else None,
                "guide_region": guide.region if guide else None,
                "experience_id": row.experience_id,
                "experience_title": (
                    experience.get("title")
                    if isinstance(experience, dict)
                    else experience.title if experience else None
                ),
                "booking_id": row.booking_id,
                "booking_title": booking.experience_title if booking else None,
                "booking_date": (
                    booking.date.isoformat() if booking and booking.date else None
                ),
                "request_type": row.request_type,
                "price_per_person": row.price_per_person,
                "slots": row.slots,
                "meeting_point": row.meeting_point,
                "status": row.status,
                "reviewed_by": row.reviewed_by,
                "reviewed_at": row.reviewed_at.isoformat() if row.reviewed_at else None,
                "review_notes": row.review_notes,
                "created_at": row.created_at.isoformat() if row.created_at else None,
            }
        )
    return results


def _catalog_guide_for_user(
    db: Session, guide_user: Optional[User], reviewer: User
) -> Optional[Guide]:
    """Resolve (or create) the public ``guides`` catalog profile for a guide user.

    Approval is the moment a guide becomes visible to travellers, so a guide
    who registered through the public application funnel — and therefore has no
    ``host_guides`` ownership row — still needs a catalog profile.  One is
    created from the account details when missing and linked back to the
    account so later approvals reuse it.
    """
    if guide_user is None:
        return None

    links = (
        db.query(HostGuide)
        .filter(
            HostGuide.guide_user_id == guide_user.id, HostGuide.guide_id.isnot(None)
        )
        .order_by(HostGuide.id.asc())
        .all()
    )
    link = next(
        (item for item in links if (item.status or "") == "active"),
        links[0] if links else None,
    )
    if link is not None:
        profile = db.get(Guide, link.guide_id)
        if profile is not None:
            return profile

    name = f"{guide_user.firstName or ''} {guide_user.lastName or ''}".strip() or (
        guide_user.email or "Guide"
    )
    # ``guides.created_at`` carries a Postgres-only server default (``now()``)
    # in databases created from the migrations, so the value is supplied here
    # rather than left to the column default.
    now = datetime.now(timezone.utc)
    profile = Guide(
        name=name,
        image="/images/placeholder.svg",
        role="Experience Guide",
        rating=4.8,
        reviews=0,
        bio=getattr(guide_user, "bio", None) or "",
        languages=["English", "Nepali"],
        verified=True,
        lives_in=guide_user.region,
        cities=[guide_user.region] if guide_user.region else [],
        gallery=[],
        is_active=True,
        created_at=now,
        updated_at=now,
    )
    db.add(profile)
    db.flush()
    db.add(
        HostGuide(
            host_id=reviewer.id,
            guide_user_id=guide_user.id,
            guide_id=profile.id,
            full_name=name,
            email=guide_user.email,
            city=guide_user.region,
            region=guide_user.region,
            documents=[],
            status="active",
        )
    )
    return profile


def _experience_owner_id(
    db: Session,
    reference: Optional[dict],
    primary_link: Optional[HostExperienceGuide],
    fallback_user_id: int,
) -> int:
    """Host account that owns an experience, used when linking its first guide.

    Existing links keep their host; otherwise the owner comes from the record
    the public id points at (the host experience's host or the listing's guide
    account).  Requests filed against the in-memory mock catalogue have no
    owner, so the approving reviewer is recorded instead of a dangling id.
    """
    if primary_link is not None:
        return int(primary_link.host_id)
    if reference and reference["source"] == "host_experience":
        experience = db.get(HostExperience, reference["record_id"])
        if experience is not None and experience.host_id:
            return int(experience.host_id)
    if reference and reference["source"] == "guide_listing":
        listing = db.get(GuideListing, reference["record_id"])
        if listing is not None and listing.guide_user_id:
            return int(listing.guide_user_id)
    return int(fallback_user_id)


@router.patch("/guide-experience-requests/{request_id}/review")
def review_guide_experience_request(
    request_id: int,
    payload: GuideExperienceRequestReview,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(*APPLICATION_STAFF)),
):
    """Regional Head (or admin) approves or rejects a guide experience request.

    On approval, a HostExperienceGuide link is created so the guide appears
    in the Traveller-facing 'Who you'll meet' section of the experience page.
    """
    if payload.status not in ("approved", "rejected"):
        raise HTTPException(status_code=422, detail="Invalid status")

    row = db.get(GuideExperienceRequest, request_id)
    if row is None:
        raise HTTPException(
            status_code=404, detail="Guide experience request not found"
        )

    # Regional heads may only act on guides in their region.
    if current_user.role == REGIONAL_HEAD:
        if not current_user.region:
            raise HTTPException(
                status_code=403, detail="Regional head has no assigned region"
            )
        guide = db.get(User, row.guide_user_id)
        if not guide or not _same_region(guide.region, current_user.region):
            raise HTTPException(status_code=403, detail="Request outside your region")

    row.status = payload.status
    row.reviewed_by = current_user.id
    row.reviewed_at = func.now()
    row.review_notes = payload.review_notes

    # On approval, create the HostExperienceGuide link so the guide shows on
    # the Traveller-facing experience page.  The guide's own catalog profile is
    # resolved (or created) first: applying through the public funnel mints a
    # login account without a ``host_guides`` row, and approval must still be
    # able to put that guide on the experience.
    if payload.status == "approved":
        profile = _catalog_guide_for_user(
            db, db.get(User, row.guide_user_id), current_user
        )
        experience_id = row.experience_id
        if row.request_type == "booking" and row.booking_id:
            booking = db.get(Booking, row.booking_id)
            experience_id = booking.experience_id if booking else None

        # ``host_experience_guides`` is keyed by the raw host experience id, so
        # a public ``100000 + id`` target has to be translated back; guard
        # listings (``200000 + id``) and legacy mock ids are kept as filed.
        reference = resolve_experience_reference(db, experience_id)
        link_experience_id = experience_id
        if reference and reference["source"] == "host_experience":
            link_experience_id = reference["record_id"]

        if profile is not None and link_experience_id:
            already_linked = (
                db.query(HostExperienceGuide)
                .filter(
                    HostExperienceGuide.experience_id == link_experience_id,
                    HostExperienceGuide.guide_id == profile.id,
                )
                .first()
            )
            if not already_linked:
                # The first approved guide is the primary one; later approvals
                # for the same experience are added alongside it.
                primary_link = (
                    db.query(HostExperienceGuide)
                    .filter(HostExperienceGuide.experience_id == link_experience_id)
                    .order_by(HostExperienceGuide.id.asc())
                    .first()
                )
                db.add(
                    HostExperienceGuide(
                        host_id=_experience_owner_id(
                            db, reference, primary_link, int(current_user.id)
                        ),
                        experience_id=link_experience_id,
                        guide_id=profile.id,
                        is_primary=primary_link is None,
                    )
                )

    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "status": row.status,
        "reviewed_by": row.reviewed_by,
        "reviewed_at": row.reviewed_at.isoformat() if row.reviewed_at else None,
        "review_notes": row.review_notes,
    }


# ---------------- Support tickets ----------------


@router.get("/support-tickets")
def list_support_tickets(
    status_filter: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(*TICKET_STAFF)),
):
    query = db.query(SupportTicket)
    if status_filter:
        query = query.filter(SupportTicket.status == status_filter)
    tickets = query.order_by(SupportTicket.created_at.desc()).all()
    return [
        {
            "id": t.id,
            "subject": t.subject,
            "description": t.description,
            "customer_name": t.customer_name,
            "customer_email": t.customer_email,
            "status": t.status,
            "priority": t.priority,
            "assigned_to": t.assigned_to,
            "resolution": t.resolution,
            "resolved_at": t.resolved_at.isoformat() if t.resolved_at else None,
            "created_at": t.created_at.isoformat() if t.created_at else None,
        }
        for t in tickets
    ]


@router.post("/support-tickets", status_code=status.HTTP_201_CREATED)
def create_support_ticket(payload: SupportTicketCreate, db: Session = Depends(get_db)):
    ticket = SupportTicket(**payload.model_dump(), status="open")
    db.add(ticket)
    db.commit()
    db.refresh(ticket)
    return {"id": ticket.id, "status": ticket.status}


@router.patch("/support-tickets/{ticket_id}")
def update_support_ticket(
    ticket_id: int,
    payload: SupportTicketUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(*TICKET_STAFF)),
):
    ticket = db.get(SupportTicket, ticket_id)
    if ticket is None:
        raise HTTPException(status_code=404, detail="Support ticket not found")
    if payload.status is not None:
        if payload.status not in ("open", "in_progress", "resolved", "closed"):
            raise HTTPException(status_code=422, detail="Invalid status")
        ticket.status = payload.status
    if payload.priority is not None:
        if payload.priority not in ("low", "medium", "high", "urgent"):
            raise HTTPException(status_code=422, detail="Invalid priority")
        ticket.priority = payload.priority
    if payload.assigned_to is not None:
        ticket.assigned_to = payload.assigned_to
    if payload.resolution is not None:
        ticket.resolution = payload.resolution
        if payload.resolution.strip():
            ticket.resolved_at = func.now()
    db.commit()
    db.refresh(ticket)
    return {
        "id": ticket.id,
        "status": ticket.status,
        "priority": ticket.priority,
        "assigned_to": ticket.assigned_to,
        "resolution": ticket.resolution,
        "resolved_at": ticket.resolved_at.isoformat() if ticket.resolved_at else None,
    }


@router.get("/support-tickets/{ticket_id}")
def get_support_ticket(
    ticket_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(*TICKET_STAFF)),
):
    ticket = db.get(SupportTicket, ticket_id)
    if ticket is None:
        raise HTTPException(status_code=404, detail="Support ticket not found")
    return {
        "id": ticket.id,
        "subject": ticket.subject,
        "description": ticket.description,
        "customer_name": ticket.customer_name,
        "customer_email": ticket.customer_email,
        "status": ticket.status,
        "priority": ticket.priority,
        "assigned_to": ticket.assigned_to,
        "resolution": ticket.resolution,
        "resolved_at": ticket.resolved_at.isoformat() if ticket.resolved_at else None,
        "created_at": ticket.created_at.isoformat() if ticket.created_at else None,
        "updated_at": ticket.updated_at.isoformat() if ticket.updated_at else None,
    }


@router.post(
    "/experience-guide-assignments",
    status_code=status.HTTP_201_CREATED,
)
def create_experience_guide_assignment(
    payload: ExperienceGuideAssignmentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(ADMIN, REGIONAL_HEAD)),
):
    """Assign a catalog guide to an experience so they appear in
    the traveller-facing "Who you'll meet" section.

    Admin or Regional Head only.  Idempotent: re-assigning the same
    (experience, guide) pair updates the existing row instead of
    duplicating it.
    """
    guide = db.get(Guide, payload.guide_id)
    if guide is None:
        raise HTTPException(status_code=404, detail="Guide not found")
    if not guide.is_active:
        raise HTTPException(status_code=422, detail="Guide is not active")

    existing = (
        db.query(HostExperienceGuide)
        .filter(
            HostExperienceGuide.experience_id == payload.experience_id,
            HostExperienceGuide.guide_id == payload.guide_id,
        )
        .first()
    )
    if existing is not None:
        existing.is_primary = payload.is_primary
        existing.host_id = int(current_user.id)
        db.add(existing)
        db.commit()
        db.refresh(existing)
        return {
            "id": existing.id,
            "experience_id": existing.experience_id,
            "guide_id": existing.guide_id,
            "guide_name": guide.name,
            "is_primary": existing.is_primary,
            "host_id": existing.host_id,
            "created_at": (
                existing.created_at.isoformat() if existing.created_at else None
            ),
        }

    row = HostExperienceGuide(
        host_id=int(current_user.id),
        experience_id=payload.experience_id,
        guide_id=payload.guide_id,
        is_primary=payload.is_primary,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "experience_id": row.experience_id,
        "guide_id": row.guide_id,
        "guide_name": guide.name,
        "is_primary": row.is_primary,
        "host_id": row.host_id,
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


# ---------------- Guide assignment edits (Regional Head review queue) ----------------


@router.get("/guide-assignment-requests")
def list_guide_assignment_requests(
    status_filter: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(*APPLICATION_STAFF)),
):
    """Pending (or decided) edits a guide proposed for an assigned experience.

    Regional heads only see guides in their own region; admins see everything.
    Each row carries the previous and proposed values side by side, so the
    reviewer can compare before approving.
    """
    return GuideAssignmentService(db).list_requests_for_review(
        current_user, status_filter
    )


@router.patch("/guide-assignment-requests/{request_id}/review")
def review_guide_assignment_request(
    request_id: int,
    payload: GuideAssignmentReviewRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(*APPLICATION_STAFF)),
):
    """Approve (apply the proposed values) or reject (keep live data) an edit."""
    decision = payload.decision or payload.status
    if decision == "request_changes":
        decision = "changes_requested"
    detail = "decision is required"
    if decision is None:
        raise HTTPException(status_code=422, detail=detail)
    return GuideAssignmentService(db).review_request(
        current_user,
        request_id,
        decision,
        payload.note or payload.decision_notes,
        expected_version=payload.expected_version,
        idempotency_key=payload.idempotency_key,
    )
