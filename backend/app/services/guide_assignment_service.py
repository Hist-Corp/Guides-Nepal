"""Guide-specific assignment data and its Regional Manager approval workflow.

The guide dashboard's "My List" shows experiences a Regional Manager assigned to
the signed-in guide.  A guide may describe their own contribution to those
experiences (bio, languages, notes, availability, certifications), but those
edits are proposals: they are stored on a change request and only written to
:class:`GuideExperienceAssignmentDetails` when a Regional Manager approves, so
unapproved text never reaches a traveller-facing page.
"""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.guide_assignment import (
    CHANGE_REQUEST_APPROVED,
    CHANGE_REQUEST_PENDING,
    CHANGE_REQUEST_REJECTED,
    GUIDE_EDITABLE_FIELDS,
    GuideAssignmentChangeRequest,
    GuideExperienceAssignmentDetails,
    WorkflowAuditLog,
)
from app.models.guide_listing import GuideListing
from app.models.host_guide import HostExperienceGuide, HostGuide
from app.models.user import User
from app.schemas.guide_assignment import ASSIGNMENT_EDITABLE_FIELDS
from app.services.guide_dashboard_service import (
    HOST_EXPERIENCE_ID_OFFSET,
    GuideDashboardService,
    _activity_type,
    _catalogue_experience,
)

ENTITY_CHANGE_REQUEST = "guide_assignment_change_request"
ENTITY_DETAILS = "guide_experience_assignment_details"

LIST_FIELDS = frozenset({"languages", "certifications"})


def _blank_values() -> dict:
    """Default guide-contributed values for an assignment with no details row."""
    return {
        "guide_bio": None,
        "languages": [],
        "notes": None,
        "availability": None,
        "certifications": [],
    }


def _clean_list(value) -> list[str]:
    if not value:
        return []
    if isinstance(value, str):
        value = value.split(",")
    return [str(item).strip() for item in value if str(item).strip()]


def _clean_text(value) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def _normalise(values: dict) -> dict:
    """Coerce a payload onto the stored shape (lists for list fields, str|None)."""
    out = {}
    for field in GUIDE_EDITABLE_FIELDS:
        if field not in values:
            continue
        if field in LIST_FIELDS:
            out[field] = _clean_list(values[field])
        else:
            out[field] = _clean_text(values[field])
    return out


def _values_from_details(details: GuideExperienceAssignmentDetails | None) -> dict:
    if details is None:
        return _blank_values()
    return {
        "guide_bio": details.guide_bio,
        "languages": list(details.languages or []),
        "notes": details.notes,
        "availability": details.availability,
        "certifications": list(details.certifications or []),
    }


def _request_to_dict(row: GuideAssignmentChangeRequest) -> dict:
    return {
        "id": row.id,
        "assignment_id": row.assignment_id,
        "guide_user_id": row.guide_user_id,
        "previous_values": row.previous_values or {},
        "proposed_values": row.proposed_values or {},
        "status": row.status,
        "submitted_at": row.submitted_at.isoformat() if row.submitted_at else None,
        "decided_at": row.decided_at.isoformat() if row.decided_at else None,
        "decided_by_user_id": row.decided_by_user_id,
        "decided_by_role": row.decided_by_role,
        "decision_notes": row.decision_notes,
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


class GuideAssignmentService:
    def __init__(self, db: Session):
        self.db = db
        self.dashboard = GuideDashboardService(db)

    # ------------------------------------------------------------------ #
    # helpers                                                            #
    # ------------------------------------------------------------------ #
    def _guide_profiles(self, guide_id: int) -> list[int]:
        return self.dashboard._catalog_profile_ids(guide_id)

    def _guide_user(self, guide_user_id: int) -> User | None:
        return self.db.get(User, guide_user_id)

    def _guide_region(self, guide_user_id: int) -> str | None:
        """Region used to decide which Regional Manager may review this guide."""
        user = self._guide_user(guide_user_id)
        if user is not None and (user.region or "").strip():
            return user.region
        row = (
            self.db.query(HostGuide)
            .filter(HostGuide.guide_user_id == guide_user_id)
            .first()
        )
        return row.region if row is not None else None

    def _guide_identity(self, guide_user_id: int) -> dict:
        user = self._guide_user(guide_user_id)
        name = None
        if user is not None:
            name = f"{user.firstName or ''} {user.lastName or ''}".strip() or None
        if name is None:
            link = (
                self.db.query(HostGuide)
                .filter(HostGuide.guide_user_id == guide_user_id)
                .first()
            )
            if link is not None:
                name = link.full_name
            elif user is not None:
                name = user.email
        return {
            "user_id": guide_user_id,
            "name": name,
            "email": user.email if user is not None else None,
            "region": self._guide_region(guide_user_id),
        }

    def _assignment_experience(self, assignment: HostExperienceGuide) -> dict | None:
        """Describe the experience behind an assignment.

        ``host_experience_guides.experience_id`` can address a host experience,
        another guide's listing, or an entry in the traveller catalogue; all
        three are resolved so the guide's list never drops an assignment.
        """
        try:
            raw_id = int(assignment.experience_id)
        except (TypeError, ValueError):
            return None

        experience, listing = self.dashboard._resolve_assignment_target(assignment)
        if experience is not None:
            return {
                "experience_id": HOST_EXPERIENCE_ID_OFFSET + int(experience.id),
                "name": experience.title,
                "experience_type": (experience.category or "").strip() or None,
                "category": _activity_type(experience.category),
                "location": experience.city,
                "is_active": bool(experience.is_active),
                "public_slug": (
                    f"host-{experience.slug}"
                    if getattr(experience, "slug", None)
                    else f"host-{experience.id}"
                ),
                "record": "host_experience",
            }
        if listing is not None:
            return {
                "experience_id": 200_000 + int(listing.id),
                "name": listing.title,
                "experience_type": (listing.category or "").strip() or None,
                "category": _activity_type(listing.category),
                "location": listing.area or listing.city,
                "is_active": bool(listing.is_active),
                "public_slug": f"guide-{listing.id}",
                "record": "guide_listing",
            }

        catalogue = _catalogue_experience(raw_id)
        if catalogue is not None:
            return {
                "experience_id": int(catalogue["id"]),
                "name": catalogue.get("title") or "",
                "experience_type": (catalogue.get("category") or "").strip() or None,
                "category": _activity_type(catalogue.get("category")),
                "location": catalogue.get("city") or "",
                "is_active": True,
                "public_slug": catalogue.get("slug"),
                "record": "catalogue",
            }
        return None

    def _get_owned_assignment(self, guide_id: int, assignment_id: int):
        """An assignment is the guide's only if it targets one of their profiles."""
        profile_ids = self._guide_profiles(guide_id)
        if not profile_ids:
            raise HTTPException(
                status_code=404, detail="Experience assignment not found"
            )
        assignment = (
            self.db.query(HostExperienceGuide)
            .filter(
                HostExperienceGuide.id == assignment_id,
                HostExperienceGuide.guide_id.in_(profile_ids),
            )
            .first()
        )
        if assignment is None:
            raise HTTPException(
                status_code=404, detail="Experience assignment not found"
            )
        return assignment

    def _details_for(self, assignment_id: int):
        return (
            self.db.query(GuideExperienceAssignmentDetails)
            .filter(GuideExperienceAssignmentDetails.assignment_id == assignment_id)
            .first()
        )

    def _latest_request(self, assignment_id: int, status: str | None = None):
        query = self.db.query(GuideAssignmentChangeRequest).filter(
            GuideAssignmentChangeRequest.assignment_id == assignment_id
        )
        if status is not None:
            query = query.filter(GuideAssignmentChangeRequest.status == status)
        return query.order_by(GuideAssignmentChangeRequest.submitted_at.desc()).first()

    @staticmethod
    def _status_label(experience: dict) -> str:
        if experience["is_active"]:
            return "Assigned · Live"
        return "Assigned · Hidden"

    def _audit(
        self,
        entity_type: str,
        entity_id: int,
        action: str,
        actor: User | None,
        details: dict,
    ) -> None:
        self.db.add(
            WorkflowAuditLog(
                entity_type=entity_type,
                entity_id=entity_id,
                action=action,
                actor_user_id=int(actor.id) if actor is not None else None,
                actor_role=actor.role if actor is not None else None,
                details=details,
            )
        )

    # ------------------------------------------------------------------ #
    # guide-facing reads                                                 #
    # ------------------------------------------------------------------ #
    def list_my_experiences(self, guide_id: int) -> list[dict]:
        """Every experience assigned to this guide, and nobody else's."""
        profile_ids = self._guide_profiles(guide_id)
        if not profile_ids:
            return []

        assignments = (
            self.db.query(HostExperienceGuide)
            .filter(HostExperienceGuide.guide_id.in_(profile_ids))
            .order_by(HostExperienceGuide.created_at.desc())
            .all()
        )

        identity = self._guide_identity(guide_id)
        out: list[dict] = []
        for assignment in assignments:
            experience = self._assignment_experience(assignment)
            if experience is None:
                continue

            details = self._details_for(assignment.id)
            pending = self._latest_request(assignment.id, CHANGE_REQUEST_PENDING)
            latest = (
                self.db.query(GuideAssignmentChangeRequest)
                .filter(
                    GuideAssignmentChangeRequest.assignment_id == assignment.id,
                    GuideAssignmentChangeRequest.status != CHANGE_REQUEST_PENDING,
                )
                .order_by(GuideAssignmentChangeRequest.decided_at.desc())
                .first()
            )

            out.append(
                {
                    "assignment_id": assignment.id,
                    "guide_user_id": guide_id,
                    "experience_id": experience["experience_id"],
                    "experience_name": experience["name"],
                    "experience_type": experience["experience_type"]
                    or experience["category"].replace("_", " ").title(),
                    "category": experience["category"],
                    "location": experience["location"],
                    "status": "assigned",
                    "status_label": self._status_label(experience),
                    "public_slug": experience["public_slug"],
                    "record": experience["record"],
                    "is_primary": bool(assignment.is_primary),
                    "assigned_at": (
                        assignment.created_at.isoformat()
                        if assignment.created_at
                        else None
                    ),
                    "assigned_guide": identity,
                    "guide_details": _values_from_details(details),
                    "guide_details_updated_at": (
                        details.updated_at.isoformat()
                        if details is not None and details.updated_at
                        else None
                    ),
                    "pending_request": _request_to_dict(pending) if pending else None,
                    "last_decision": _request_to_dict(latest) if latest else None,
                    "can_edit": True,
                }
            )
        return out

    def list_my_requests(self, guide_id: int) -> list[dict]:
        rows = (
            self.db.query(GuideAssignmentChangeRequest)
            .filter(GuideAssignmentChangeRequest.guide_user_id == guide_id)
            .order_by(GuideAssignmentChangeRequest.created_at.desc())
            .all()
        )
        out = []
        for row in rows:
            assignment = self.db.get(HostExperienceGuide, row.assignment_id)
            experience = (
                self._assignment_experience(assignment)
                if assignment is not None
                else None
            )
            out.append(
                {
                    **_request_to_dict(row),
                    "experience_name": experience["name"] if experience else None,
                    "experience_id": experience["experience_id"] if experience else None,
                }
            )
        return out

    # ------------------------------------------------------------------ #
    # guide-facing writes                                                #
    # ------------------------------------------------------------------ #
    def submit_change_request(
        self, guide: User, assignment_id: int, payload: dict
    ) -> dict:
        """Store a proposed edit; nothing live changes until approval."""
        assignment = self._get_owned_assignment(int(guide.id), assignment_id)

        proposed = {
            key: value
            for key, value in _normalise(payload or {}).items()
            if key in ASSIGNMENT_EDITABLE_FIELDS
        }
        if not proposed:
            raise HTTPException(
                status_code=422, detail="No editable fields were provided"
            )

        current = _values_from_details(self._details_for(assignment.id))
        changed = {
            key: value for key, value in proposed.items() if current.get(key) != value
        }
        if not changed:
            raise HTTPException(
                status_code=422, detail="Your proposed values match the live data"
            )

        duplicate = self._latest_request(assignment.id, CHANGE_REQUEST_PENDING)
        if duplicate is not None:
            raise HTTPException(
                status_code=422,
                detail="A change request for this experience is already awaiting review",
            )

        previous = {key: current.get(key) for key in changed}

        row = GuideAssignmentChangeRequest(
            assignment_id=assignment.id,
            guide_user_id=int(guide.id),
            previous_values=previous,
            proposed_values=changed,
            status=CHANGE_REQUEST_PENDING,
            submitted_at=datetime.now(timezone.utc),
        )
        self.db.add(row)
        self.db.flush()
        self._audit(
            ENTITY_CHANGE_REQUEST,
            row.id,
            "change_request_submitted",
            guide,
            {
                "assignment_id": assignment.id,
                "guide_user_id": int(guide.id),
                "fields": sorted(changed),
                "previous": previous,
                "proposed": changed,
            },
        )
        self.db.commit()
        self.db.refresh(row)
        return _request_to_dict(row)

    # ------------------------------------------------------------------ #
    # Regional Manager queue                                             #
    # ------------------------------------------------------------------ #
    def list_requests_for_review(
        self, reviewer: User, status_filter: str | None = None
    ) -> list[dict]:
        from app.core.roles import ADMIN, REGIONAL_HEAD

        query = self.db.query(GuideAssignmentChangeRequest)
        if status_filter:
            query = query.filter(GuideAssignmentChangeRequest.status == status_filter)
        rows = query.order_by(GuideAssignmentChangeRequest.created_at.desc()).all()

        out = []
        for row in rows:
            assignment = self.db.get(HostExperienceGuide, row.assignment_id)
            experience = (
                self._assignment_experience(assignment)
                if assignment is not None
                else None
            )
            guide = self._guide_identity(row.guide_user_id)

            if reviewer.role == REGIONAL_HEAD:
                if not reviewer.region:
                    raise HTTPException(
                        status_code=403, detail="Regional head has no assigned region"
                    )
                if not _same_region(guide.get("region"), reviewer.region):
                    continue
            elif reviewer.role != ADMIN:
                raise HTTPException(status_code=403, detail="Not permitted")

            out.append(
                {
                    **_request_to_dict(row),
                    "guide_name": guide.get("name"),
                    "guide_email": guide.get("email"),
                    "guide_region": guide.get("region"),
                    "experience_name": experience["name"] if experience else None,
                    "experience_type": (
                        experience["experience_type"] if experience else None
                    ),
                    "experience_id": (
                        experience["experience_id"] if experience else None
                    ),
                    "location": experience["location"] if experience else None,
                    "experience_status": (
                        self._status_label(experience) if experience else None
                    ),
                }
            )
        return out

    def review_request(
        self, reviewer: User, request_id: int, decision: str, notes: str | None
    ) -> dict:
        """Approve (apply the proposed values) or reject (keep live data)."""
        from app.core.roles import ADMIN, REGIONAL_HEAD

        row = self.db.get(GuideAssignmentChangeRequest, request_id)
        if row is None:
            raise HTTPException(status_code=404, detail="Change request not found")
        if row.status != CHANGE_REQUEST_PENDING:
            raise HTTPException(
                status_code=422, detail="This request has already been reviewed"
            )

        guide = self._guide_identity(row.guide_user_id)
        if reviewer.role == REGIONAL_HEAD:
            if not reviewer.region:
                raise HTTPException(
                    status_code=403, detail="Regional head has no assigned region"
                )
            if not _same_region(guide.get("region"), reviewer.region):
                raise HTTPException(
                    status_code=403,
                    detail="This guide is outside your region",
                )
        elif reviewer.role != ADMIN:
            raise HTTPException(status_code=403, detail="Not permitted")

        notes = (notes or "").strip() or None
        if decision == CHANGE_REQUEST_REJECTED and not notes:
            raise HTTPException(
                status_code=422,
                detail="Review notes are required when rejecting a change request",
            )

        assignment = self.db.get(HostExperienceGuide, row.assignment_id)
        if assignment is None:
            raise HTTPException(
                status_code=404, detail="The assigned experience no longer exists"
            )

        now = datetime.now(timezone.utc)
        row.status = decision
        row.decided_at = now
        row.decided_by_user_id = int(reviewer.id)
        row.decided_by_role = reviewer.role
        row.decision_notes = notes

        if decision == CHANGE_REQUEST_APPROVED:
            details = self._details_for(row.assignment_id)
            if details is None:
                details = GuideExperienceAssignmentDetails(
                    assignment_id=row.assignment_id,
                    guide_user_id=row.guide_user_id,
                    **_values_from_details(None),
                )
                self.db.add(details)
            for key, value in (row.proposed_values or {}).items():
                if key in GUIDE_EDITABLE_FIELDS:
                    setattr(details, key, value)
            details.updated_at = now
            self.db.flush()
            self._audit(
                ENTITY_DETAILS,
                details.id,
                "assignment_details_updated",
                reviewer,
                {
                    "assignment_id": row.assignment_id,
                    "request_id": row.id,
                    "fields": sorted((row.proposed_values or {}).keys()),
                },
            )

        self._audit(
            ENTITY_CHANGE_REQUEST,
            row.id,
            "change_request_approved"
            if decision == CHANGE_REQUEST_APPROVED
            else "change_request_rejected",
            reviewer,
            {
                "assignment_id": row.assignment_id,
                "guide_user_id": row.guide_user_id,
                "decision_notes": notes,
            },
        )
        self.db.commit()
        self.db.refresh(row)
        return {
            **_request_to_dict(row),
            "guide_name": guide.get("name"),
            "guide_email": guide.get("email"),
            "guide_region": guide.get("region"),
        }


def _normalise_region(value: str | None) -> str:
    from app.api.v1.operations import _normalize_region

    return _normalize_region(value)


def _same_region(left: str | None, right: str | None) -> bool:
    from app.api.v1.operations import _same_region as same

    return same(left, right)
