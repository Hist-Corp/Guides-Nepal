"""Profile settings for the signed-in guide: certificate/document uploads
that later render on the public guide profile page.

A guide uploads certificates/images from their profile settings page; the
public guide profile page shows them under a "Certificates & documents"
section.  Uploaded files are stored under ``uploads/guide-profiles/`` and are
served by the existing ``/uploads`` static mount.

Documents are keyed on the catalog ``guides.id`` (the row the public profile
page is addressed by), so the profile page can surface them.  The signed-in
account is mapped to that catalog row through ``host_guides``.
"""

import re
import unicodedata
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.core.roles import GUIDE
from app.models.guide import Guide
from app.models.guide_profile_document import GuideProfileDocument
from app.models.host_guide import HostGuide
from app.models.user import User
from app.schemas.guide_profile import (
    GuideProfileDocDeleteResponse,
    GuideProfileDocsResponse,
    GuideProfileSettingsUpdate,
    GuideSpecialties,
    GuideTripSupportResponse,
    GuideTripSupportUpdate,
)
from app.services.guide_profile_service import (
    GUIDE_PROFILE_UPLOAD_ROOT,
    add_profile_document,
    delete_profile_document,
    save_profile_file,
)

router = APIRouter(prefix="/guide/profile", tags=["guide-profile"])
GUIDE_ONLY = require_role(GUIDE)

_NO_LINKED_PROFILE = (
    "No public guide profile is linked to this account yet. "
    "Ask your host to finish setting up your guide profile."
)


def _catalog_guide_for_user(db: Session, user: User) -> Optional[Guide]:
    """Return the public ``guides`` row linked to this login account.

    ``host_guides`` is the only link used: it is created when a Host sets up
    the guide account and its catalog profile, so ownership stays explicit
    rather than guessed from names.
    """
    row = (
        db.query(HostGuide.guide_id)
        .filter(HostGuide.guide_user_id == user.id, HostGuide.guide_id.isnot(None))
        .order_by(HostGuide.id.asc())
        .first()
    )
    if row is None:
        return None
    return db.get(Guide, int(row[0]))


def _linked_guide(db: Session, user: User) -> Guide:
    """The signed-in guide's catalog profile, or a clear 409 when unlinked."""
    guide = _catalog_guide_for_user(db, user)
    if guide is None:
        raise HTTPException(status_code=409, detail=_NO_LINKED_PROFILE)
    return guide


def _profile_slug(name: Optional[str]) -> str:
    """The public ``/guidesprofile/:slug`` URL for a guide's name."""
    normalized = unicodedata.normalize("NFKD", str(name or ""))
    ascii_name = normalized.encode("ascii", "ignore").decode("ascii").lower()
    return re.sub(r"[^a-z0-9]+", "-", ascii_name).strip("-") or "guide"


MAX_SPECIALTIES = 20
MAX_SPECIALTY_LENGTH = 60


def _clean_specialties(values) -> list[str]:
    """Trim, drop blanks and remove duplicates (case-insensitive)."""
    cleaned: list[str] = []
    seen: set[str] = set()
    for value in values or []:
        text = str(value).strip()[:MAX_SPECIALTY_LENGTH].strip()
        if not text:
            continue
        key = text.casefold()
        if key in seen:
            continue
        seen.add(key)
        cleaned.append(text)
        if len(cleaned) >= MAX_SPECIALTIES:
            break
    return cleaned


def _documents(db: Session, guide_id: int) -> list[dict]:
    rows = (
        db.query(GuideProfileDocument)
        .filter(GuideProfileDocument.guide_id == guide_id)
        .order_by(
            GuideProfileDocument.uploaded_at.desc(), GuideProfileDocument.id.desc()
        )
        .all()
    )
    return [
        {
            "id": row.id,
            "label": row.label,
            "doc_type": row.doc_type,
            "stored_name": row.stored_name,
            "content_type": row.content_type,
            "uploaded_at": row.uploaded_at.isoformat() if row.uploaded_at else None,
        }
        for row in rows
    ]


@router.get("/", response_model=GuideProfileDocsResponse)
def get_my_profile(
    user: User = Depends(GUIDE_ONLY), db: Session = Depends(get_db)
) -> dict:
    """The signed-in guide's uploaded profile documents.

    A guide whose account is not linked to a public catalog profile yet simply
    has no documents; that is an empty list, not an error.
    """
    guide = _catalog_guide_for_user(db, user)
    if guide is None:
        return {"profile_documents": [], "trip_support": "", "public_slug": ""}
    return {
        "profile_documents": _documents(db, guide.id),
        "trip_support": guide.trip_support or "",
        "specialties": list(guide.specialties or []),
        "public_slug": _profile_slug(guide.name),
    }


@router.put("/support", response_model=GuideTripSupportResponse)
def update_trip_support(
    payload: GuideTripSupportUpdate,
    user: User = Depends(GUIDE_ONLY),
    db: Session = Depends(get_db),
) -> dict:
    """Save the trip support text the guide writes from their profile page."""
    guide = _linked_guide(db, user)

    text = (payload.trip_support or "").strip()
    guide.trip_support = text or None
    db.commit()
    db.refresh(guide)

    return {
        "trip_support": guide.trip_support or "",
        "public_slug": _profile_slug(guide.name),
    }


@router.put("/specialties", response_model=GuideSpecialties)
def update_specialties(
    payload: GuideSpecialties,
    user: User = Depends(GUIDE_ONLY),
    db: Session = Depends(get_db),
) -> dict:
    """Save the specialties the guide lists on their public profile."""
    guide = _linked_guide(db, user)

    guide.specialties = _clean_specialties(payload.specialties)
    db.commit()
    return {"specialties": list(guide.specialties or [])}


@router.patch("/settings")
def update_profile_settings(
    payload: GuideProfileSettingsUpdate,
    user: User = Depends(GUIDE_ONLY),
    db: Session = Depends(get_db),
) -> dict:
    """Save every guide-owned profile field edited in the live preview."""
    guide = _linked_guide(db, user)

    data = payload.model_dump(exclude_unset=True)
    name = None
    if "name" in data:
        name = (data["name"] or "").strip()
        if not name:
            raise HTTPException(status_code=422, detail="Name cannot be empty.")
        guide.name = name
        parts = name.split()
        user.firstName = parts[0]
        user.lastName = " ".join(parts[1:]) or None
    if "name" in data or "region" in data:
        links = (
            db.query(HostGuide)
            .filter(HostGuide.guide_id == guide.id)
            .order_by(HostGuide.id.asc())
            .all()
        )
        if name is not None:
            for link in links:
                link.full_name = name
        if "region" in data and links:
            links[0].region = (data["region"] or "").strip() or None
    if "role" in data:
        guide.role = (data["role"] or "").strip() or "Experience Guide"
    if "bio" in data:
        guide.bio = data["bio"] or ""
    if "trip_support" in data:
        guide.trip_support = (data["trip_support"] or "").strip() or None
    if "specialties" in data:
        guide.specialties = _clean_specialties(data["specialties"])
    if "lives_in" in data:
        guide.lives_in = (data["lives_in"] or "").strip() or None
    if "cities" in data:
        guide.cities = [str(c).strip() for c in data["cities"] if str(c).strip()]
    if "languages" in data:
        guide.languages = [str(c).strip() for c in data["languages"] if str(c).strip()]
    if "gallery" in data:
        guide.gallery = [
            str(url).strip() for url in data["gallery"] if str(url).strip()
        ]
    if "response_time" in data:
        guide.response_time = (data["response_time"] or "").strip() or None
    if "image" in data:
        image = (data["image"] or "").strip()
        if image:
            guide.image = image
            user.avatar_url = image

    db.commit()
    db.refresh(guide)

    from app.api.v1.public import _guide_profile_payload

    return {
        "status": "ok",
        "public_slug": _profile_slug(guide.name),
        "firstName": user.firstName,
        "lastName": user.lastName,
        "profile": _guide_profile_payload(db, guide),
    }


@router.post("/image")
def upload_profile_image(
    user: User = Depends(GUIDE_ONLY),
    db: Session = Depends(get_db),
    file: UploadFile = File(...),
) -> dict:
    """Store a profile image (avatar, cover or gallery) and return its URL."""
    _linked_guide(db, user)
    content_type = (file.content_type or "").lower()
    if not content_type.startswith("image/"):
        raise HTTPException(status_code=422, detail="Upload a JPG, PNG, or WebP image.")
    stored_name, _ = save_profile_file(file, prefix="img")
    return {"url": f"/uploads/guide-profiles/{stored_name}"}


@router.put("/")
def upload_certificate(
    user: User = Depends(GUIDE_ONLY),
    db: Session = Depends(get_db),
    certificate: Optional[UploadFile] = File(
        None, description="Certificate / document image (JPG, PNG, WebP, PDF)"
    ),
    certificate_label: Optional[str] = Form(
        None, description="Optional label shown next to the document"
    ),
) -> dict:
    """Upload a certificate/document for the guide's public profile.

    The file is stored as a profile document and appended to the catalog
    guide's gallery so it also shows among the profile photos.
    """
    guide = _linked_guide(db, user)

    if certificate is None:
        raise HTTPException(status_code=422, detail="Send a certificate file.")

    label = (
        certificate_label or certificate.filename or "Certificate"
    ).strip() or "Certificate"
    stored_name, content_type = save_profile_file(certificate, prefix="cert")
    add_profile_document(
        db,
        guide.id,
        label=label,
        doc_type="certificate",
        stored_name=stored_name,
        content_type=content_type,
    )

    entry = f"/uploads/guide-profiles/{stored_name}"
    gallery = list(guide.gallery or [])
    if entry not in gallery:
        gallery.append(entry)
        guide.gallery = gallery
        db.commit()

    return {
        "profile_documents": _documents(db, guide.id),
        "trip_support": guide.trip_support or "",
    }


@router.delete(
    "/documents/{document_id}",
    response_model=GuideProfileDocDeleteResponse,
)
def delete_my_document(
    document_id: int,
    user: User = Depends(GUIDE_ONLY),
    db: Session = Depends(get_db),
) -> dict:
    """Remove one of the signed-in guide's uploaded documents."""
    guide = _catalog_guide_for_user(db, user)
    if guide is None:
        raise HTTPException(status_code=404, detail="Document not found")

    row = (
        db.query(GuideProfileDocument)
        .filter(
            GuideProfileDocument.id == document_id,
            GuideProfileDocument.guide_id == guide.id,
        )
        .first()
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Document not found")

    stored_name = row.stored_name
    delete_profile_document(db, guide.id, document_id)

    entry = f"/uploads/guide-profiles/{stored_name}"
    if entry in (guide.gallery or []):
        guide.gallery = [item for item in guide.gallery if item != entry]
        db.commit()

    try:
        (GUIDE_PROFILE_UPLOAD_ROOT / stored_name).unlink(missing_ok=True)
    except OSError:
        pass

    return {"status": "ok"}
