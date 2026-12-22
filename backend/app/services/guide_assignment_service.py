"""Guide-specific assignment data and its Regional Manager approval workflow.

The guide dashboard's "My Listed Experiences" shows every experience assigned
to the signed-in guide.  A guide may describe their own contribution to those
experiences (bio, languages, notes, availability, certifications, stated
capacity), but those edits are proposals: they are stored on a change request
and only written to :class:`GuideExperienceAssignmentDetails` when a Regional
Manager approves, so unapproved text never reaches a traveller-facing page.

The workflow follows the TRD state machine:

    draft -> pending -> approved (applied in the same transaction)
                     -> changes_requested -> pending
                     -> rejected
    draft|pending|changes_requested -> withdrawn

Every transition is appended to :class:`WorkflowAuditLog`, and every approved
change writes an immutable :class:`GuideExperienceAssignmentVersion` row.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.regions import province_for_city, same_province
from app.core.roles import ADMIN, REGIONAL_HEAD
from app.models.guide_assignment import (
    CHANGE_REQUEST_PENDING,
    GUIDE_EDITABLE_FIELDS,
    GUIDE_EDITABLE_STATUSES,
    OPEN_STATUSES,
    STATUS_APPROVED,
    STATUS_CHANGES_REQUESTED,
    STATUS_DRAFT,
    STATUS_PENDING,
    STATUS_REJECTED,
    STATUS_WITHDRAWN,
    WITHDRAWABLE_STATUSES,
    GuideAssignmentChangeRequest,
    GuideExperienceAssignmentDetails,
    GuideExperienceAssignmentVersion,
    WorkflowAuditLog,
)
from app.models.guide_listing import GuideListing, GuideProfile
from app.models.host_guide import HostExperienceGuide, HostGuide
from app.models.message import Notification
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
INT_FIELDS = frozenset({"max_guests"})

FIELD_LABELS = {
    "guide_bio": "Guide bio for this experience",
    "languages": "Languages spoken",
    "notes": "Notes for travellers",
    "availability": "Availability",
    "certifications": "Certifications",
    "max_guests": "Maximum guests",
}
FIELD_ORDER = (
    "guide_bio",
    "languages",
    "notes",
    "availability",
    "certifications",
    "max_guests",
)


def _blank_values() -> dict:
    """Default guide-contributed values for an assignment with no details row."""
    return {
        "guide_bio": None,
        "languages": [],
        "notes": None,
        "availability": None,
        "certifications": [],
        "max_guests": None,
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


def _clean_int(value) -> int | None:
    if value is None or value == "":
        return None
    try:
        number = int(value)
    except (TypeError, ValueError):
        raise HTTPException(status_code=422, detail="Maximum guests must be a number")
    if number < 1 or number > 100:
        raise HTTPException(
            status_code=422, detail="Maximum guests must be between 1 and 100"
        )
    return number


def _normalise(values: dict, *, strict: bool = False) -> dict:
    """Coerce a payload onto the stored shape for the editable allowlist."""
    out = {}
    for field in GUIDE_EDITABLE_FIELDS:
        if field not in values:
            continue
        raw = values[field]
        if field in LIST_FIELDS:
            out[field] = _clean_list(raw)
        elif field in INT_FIELDS:
            out[field] = _clean_int(raw)
        else:
            out[field] = _clean_text(raw)
    if strict:
        unknown = set(values) - set(GUIDE_EDITABLE_FIELDS) - {"submit", "request_note"}
        if unknown:
            raise HTTPException(
                status_code=422,
                detail=(
                    "These fields are not editable by guides: "
                    + ", ".join(sorted(unknown))
                ),
            )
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
        "max_guests": details.max_guests,
    }


def _value_type(field: str) -> str:
    if field in LIST_FIELDS:
        return "json"
    if field in INT_FIELDS:
        return "number"
    return "string"


def _request_to_dict(row: GuideAssignmentChangeRequest) -> dict:
    proposed = row.proposed_values or {}
    return {
        "id": row.id,
        "reference": row.reference,
        "assignment_id": row.assignment_id,
        "guide_user_id": row.guide_user_id,
        "province": row.province,
        "base_version": int(row.base_version or 0),
        "previous_values": row.previous_values or {},
        "proposed_values": proposed,
        "before_snapshot": row.before_snapshot or {},
        "after_snapshot": row.after_snapshot or {},
        "changed_fields": sorted(
            str(key) for key in proposed if key in GUIDE_EDITABLE_FIELDS
        ),
        "request_note": row.request_note,
        "status": row.status,
        "submitted_at": row.submitted_at.isoformat() if row.submitted_at else None,
        "decided_at": row.decided_at.isoformat() if row.decided_at else None,
        "decided_by_user_id": row.decided_by_user_id,
        "decided_by_role": row.decided_by_role,
        "decision_notes": row.decision_notes,
        "applied_at": row.applied_at.isoformat() if row.applied_at else None,
        "applied_version": row.applied_version,
        "withdrawn_at": row.withdrawn_at.isoformat() if row.withdrawn_at else None,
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
            "display_name": name,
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
            province = getattr(experience, "province", None) or province_for_city(
                experience.city
            )
            return {
                "experience_id": HOST_EXPERIENCE_ID_OFFSET + int(experience.id),
                "record_id": int(experience.id),
                "name": experience.title,
                "experience_type": (experience.category or "").strip() or None,
                "category": _activity_type(experience.category),
                "location": experience.city,
                "city": experience.city,
                "province": province,
                "is_active": bool(experience.is_active),
                "public_slug": (
                    f"host-{experience.slug}"
                    if getattr(experience, "slug", None)
                    else f"host-{experience.id}"
                ),
                "record": "host_experience",
            }
        if listing is not None:
            province = province_for_city(listing.city) or province_for_city(
                listing.area
            )
            return {
                "experience_id": 200_000 + int(listing.id),
                "record_id": int(listing.id),
                "name": listing.title,
                "experience_type": (listing.category or "").strip() or None,
                "category": _activity_type(listing.category),
                "location": listing.area or listing.city,
                "city": listing.city,
                "province": province,
                "is_active": bool(listing.is_active),
                "public_slug": f"guide-{listing.id}",
                "record": "guide_listing",
            }

        catalogue = _catalogue_experience(raw_id)
        if catalogue is not None:
            return {
                "experience_id": int(catalogue["id"]),
                "record_id": int(catalogue["id"]),
                "name": catalogue.get("title") or "",
                "experience_type": (catalogue.get("category") or "").strip() or None,
                "category": _activity_type(catalogue.get("category")),
                "location": catalogue.get("city") or "",
                "city": catalogue.get("city") or "",
                "province": province_for_city(catalogue.get("city")),
                "is_active": True,
                "public_slug": catalogue.get("slug"),
                "record": "catalogue",
            }
        return None

    def _request_province(
        self, row: GuideAssignmentChangeRequest, assignment: HostExperienceGuide | None
    ) -> str | None:
        """Frozen CR province, falling back to the experience/guide region."""
        if (row.province or "").strip():
            return row.province
        if assignment is not None:
            experience = self._assignment_experience(assignment)
            if experience and experience.get("province"):
                return experience["province"]
        return self._guide_region(row.guide_user_id)

    def _get_owned_assignment(self, guide_id: int, assignment_id: int):
        """An assignment is the guide's only if it targets one of their profiles."""
        profile_ids = self._guide_profiles(guide_id)
        if not profile_ids:
            # Return 404 rather than 403 so an out-of-scope id never leaks
            # whether the assignment exists.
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

    def _profile_for_guide(self, guide_id: int) -> GuideProfile | None:
        return (
            self.db.query(GuideProfile)
            .filter(GuideProfile.guide_user_id == guide_id)
            .first()
        )

    def _current_values(self, guide_id: int, assignment_id: int) -> tuple[dict, int]:
        """Live values plus the optimistic-lock version they were read at."""
        details = self._details_for(assignment_id)
        if details is not None:
            return _values_from_details(details), int(details.row_version or 0)
        # No row yet: pre-fill from the guide's onboarding profile so the first
        # edit form is not blank (the request requires a pre-filled form).
        values = _blank_values()
        profile = self._profile_for_guide(guide_id)
        if profile is not None:
            values["guide_bio"] = profile.bio
            values["languages"] = list(profile.languages or [])
            values["max_guests"] = profile.default_max_guests or None
        return values, 0

    def _ensure_details(self, assignment: HostExperienceGuide, guide_id: int):
        details = self._details_for(assignment.id)
        if details is not None:
            return details
        values = _blank_values()
        profile = self._profile_for_guide(guide_id)
        if profile is not None:
            values["guide_bio"] = profile.bio
            values["languages"] = list(profile.languages or [])
            values["max_guests"] = profile.default_max_guests or None
        details = GuideExperienceAssignmentDetails(
            assignment_id=assignment.id,
            guide_user_id=guide_id,
            row_version=0,
            **values,
        )
        self.db.add(details)
        self.db.flush()
        return details

    def _open_request(self, assignment_id: int):
        return (
            self.db.query(GuideAssignmentChangeRequest)
            .filter(
                GuideAssignmentChangeRequest.assignment_id == assignment_id,
                GuideAssignmentChangeRequest.status.in_(list(OPEN_STATUSES)),
            )
            .order_by(GuideAssignmentChangeRequest.created_at.desc())
            .first()
        )

    def _latest_request(self, assignment_id: int, status: str | None = None):
        query = self.db.query(GuideAssignmentChangeRequest).filter(
            GuideAssignmentChangeRequest.assignment_id == assignment_id
        )
        if status is not None:
            query = query.filter(GuideAssignmentChangeRequest.status == status)
        return query.order_by(GuideAssignmentChangeRequest.created_at.desc()).first()

    def _latest_decided(self, assignment_id: int):
        return (
            self.db.query(GuideAssignmentChangeRequest)
            .filter(
                GuideAssignmentChangeRequest.assignment_id == assignment_id,
                GuideAssignmentChangeRequest.status.notin_(list(OPEN_STATUSES)),
            )
            .order_by(GuideAssignmentChangeRequest.decided_at.desc())
            .first()
        )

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
        *,
        from_status: str | None = None,
        to_status: str | None = None,
        request_id: str | None = None,
    ) -> None:
        self.db.add(
            WorkflowAuditLog(
                entity_type=entity_type,
                entity_id=entity_id,
                action=action,
                from_status=from_status,
                to_status=to_status,
                actor_user_id=int(actor.id) if actor is not None else None,
                actor_role=actor.role if actor is not None else None,
                request_id=request_id,
                details=details,
            )
        )

    def _notify(
        self, user_id: int | None, kind: str, title: str, body: str, data: dict
    ):
        if not user_id:
            return
        self.db.add(
            Notification(
                user_id=int(user_id),
                type=kind,
                title=title[:200],
                body=body,
                data=json.dumps(data),
            )
        )

    def _notify_region_managers(
        self, province: str | None, title: str, body: str, data: dict
    ):
        if not province:
            return
        managers = (
            self.db.query(User)
            .filter(User.role == REGIONAL_HEAD, User.is_active.is_(True))
            .all()
        )
        for manager in managers:
            if same_province(manager.region, province):
                self._notify(manager.id, "change_request.submitted", title, body, data)

    def _next_reference(self, row: GuideAssignmentChangeRequest) -> str:
        year = datetime.now(timezone.utc).year
        self.db.flush()
        return f"CR-{year}-{int(row.id):06d}"

    # ------------------------------------------------------------------ #
    # guide-facing reads                                                 #
    # ------------------------------------------------------------------ #
    def _assignment_row(
        self, guide_id: int, assignment: HostExperienceGuide
    ) -> dict | None:
        experience = self._assignment_experience(assignment)
        if experience is None:
            return None

        details = self._details_for(assignment.id)
        values, version = self._current_values(guide_id, assignment.id)
        pending = self._open_request(assignment.id)
        latest = self._latest_decided(assignment.id)
        identity = self._guide_identity(guide_id)

        last_updated = (
            details.updated_at
            if details is not None and details.updated_at
            else assignment.created_at
        )
        allowed_actions = ["view"]
        if pending is None:
            allowed_actions.append("request_change")
        else:
            allowed_actions.append("view_request")

        return {
            "assignment_id": assignment.id,
            "guide_user_id": guide_id,
            "experience_id": experience["experience_id"],
            "experience_name": experience["name"],
            "experience_type": experience["experience_type"]
            or experience["category"].replace("_", " ").title(),
            "category": experience["category"],
            "location": experience["location"],
            "city": experience.get("city"),
            "province": experience.get("province"),
            "status": "assigned",
            "status_label": self._status_label(experience),
            "public_slug": experience["public_slug"],
            "record": experience["record"],
            "is_primary": bool(assignment.is_primary),
            "assigned_at": (
                assignment.created_at.isoformat() if assignment.created_at else None
            ),
            "assigned_guide": identity,
            "guide_details": values,
            "guide_details_version": version,
            "guide_details_updated_at": (
                details.updated_at.isoformat()
                if details is not None and details.updated_at
                else None
            ),
            "pending_request": _request_to_dict(pending) if pending else None,
            "pending_change": _request_to_dict(pending) if pending else None,
            "last_decision": _request_to_dict(latest) if latest else None,
            "allowed_actions": allowed_actions,
            "can_edit": pending is None or pending.status == STATUS_CHANGES_REQUESTED,
            "last_updated_at": last_updated.isoformat() if last_updated else None,
        }

    def _all_assignment_rows(
        self, guide_id: int, assignment_id: int | None = None
    ) -> list[dict]:
        profile_ids = self._guide_profiles(guide_id)
        if not profile_ids:
            return []
        query = self.db.query(HostExperienceGuide).filter(
            HostExperienceGuide.guide_id.in_(profile_ids)
        )
        if assignment_id is not None:
            query = query.filter(HostExperienceGuide.id == assignment_id)
        assignments = query.order_by(HostExperienceGuide.created_at.desc()).all()
        out = []
        for assignment in assignments:
            row = self._assignment_row(guide_id, assignment)
            if row is not None:
                out.append(row)
        return out

    def list_my_experiences_page(
        self,
        guide_id: int,
        *,
        status: str | None = None,
        experience_type: list[str] | None = None,
        city: str | None = None,
        province: str | None = None,
        q: str | None = None,
        has_pending: bool | None = None,
        sort: str = "updated_at",
        page: int = 1,
        page_size: int = 20,
    ) -> dict:
        """Paginated, server-filtered read model for the guide dashboard."""
        rows = self._all_assignment_rows(guide_id)

        if status and status != "all":
            if status == "pending":
                rows = [r for r in rows if r["pending_request"]]
            elif status == "active":
                rows = [r for r in rows if not r["pending_request"]]
            else:
                rows = [
                    r
                    for r in rows
                    if (r["last_decision"] or {}).get("status") == status
                ]
        if experience_type:
            wanted = {item.strip().lower() for item in experience_type if item.strip()}
            rows = [
                r
                for r in rows
                if (r["experience_type"] or "").lower() in wanted
                or (r["category"] or "").lower() in wanted
            ]
        if city:
            rows = [
                r for r in rows if (r["city"] or "").lower() == city.strip().lower()
            ]
        if province:
            rows = [r for r in rows if same_province(r["province"], province)]
        if q:
            needle = q.strip().lower()
            rows = [r for r in rows if needle in (r["experience_name"] or "").lower()]
        if has_pending is not None:
            rows = [r for r in rows if bool(r["pending_request"]) is has_pending]

        if sort == "title":
            rows.sort(key=lambda r: (r["experience_name"] or "").lower())
        elif sort == "submitted_at":
            rows.sort(
                key=lambda r: (r["pending_request"] or {}).get("submitted_at") or "",
                reverse=True,
            )
        else:
            rows.sort(key=lambda r: r["last_updated_at"] or "", reverse=True)

        total = len(rows)
        page = max(int(page or 1), 1)
        page_size = max(1, min(int(page_size or 20), 100))
        start = (page - 1) * page_size
        return {
            "items": rows[start : start + page_size],
            "page": page,
            "page_size": page_size,
            "total": total,
            "server_time": datetime.now(timezone.utc).isoformat(),
        }

    def list_my_experiences(self, guide_id: int) -> list[dict]:
        """Legacy list endpoint: every assignment, unfiltered."""
        return self.list_my_experiences_page(guide_id, page_size=100)["items"]

    def get_my_experience(self, guide_id: int, assignment_id: int) -> dict:
        assignment = self._get_owned_assignment(guide_id, assignment_id)
        row = self._assignment_row(guide_id, assignment)
        if row is None:
            raise HTTPException(
                status_code=404, detail="Experience assignment not found"
            )
        return row

    def get_meta(self, guide_id: int) -> dict:
        """Form-control catalogue: types, cities, provinces, languages, certs."""
        rows = self._all_assignment_rows(guide_id)
        types: dict[str, str] = {}
        cities: set[str] = set()
        provinces: set[str] = set()
        languages: set[str] = set()
        certifications: set[str] = set()
        for row in rows:
            label = row["experience_type"] or ""
            if label:
                types.setdefault(row["category"] or label.lower(), label)
            if row.get("city"):
                cities.add(row["city"])
            if row.get("province"):
                provinces.add(row["province"])
            details = row["guide_details"]
            languages.update(details.get("languages") or [])
            certifications.update(details.get("certifications") or [])
        profile = self._profile_for_guide(guide_id)
        if profile is not None:
            languages.update(profile.languages or [])
        return {
            "experience_types": [
                {"code": code, "label": label}
                for code, label in sorted(types.items(), key=lambda item: item[1])
            ],
            "cities": sorted(cities),
            "provinces": sorted(provinces),
            "languages": sorted(languages),
            "certifications": sorted(certifications),
            "editable_fields": list(ASSIGNMENT_EDITABLE_FIELDS),
            "field_labels": FIELD_LABELS,
        }

    def list_my_requests(self, guide_id: int, status: str | None = None) -> list[dict]:
        query = self.db.query(GuideAssignmentChangeRequest).filter(
            GuideAssignmentChangeRequest.guide_user_id == guide_id
        )
        if status:
            query = query.filter(GuideAssignmentChangeRequest.status == status)
        rows = query.order_by(GuideAssignmentChangeRequest.created_at.desc()).all()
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
                    "experience_id": (
                        experience["experience_id"] if experience else None
                    ),
                }
            )
        return out

    def get_my_request(self, guide_id: int, request_id: int) -> dict:
        row = self.db.get(GuideAssignmentChangeRequest, request_id)
        if row is None or int(row.guide_user_id) != int(guide_id):
            raise HTTPException(status_code=404, detail="Change request not found")
        assignment = self.db.get(HostExperienceGuide, row.assignment_id)
        experience = (
            self._assignment_experience(assignment) if assignment is not None else None
        )
        return {
            **_request_to_dict(row),
            "experience_name": experience["name"] if experience else None,
            "experience_id": experience["experience_id"] if experience else None,
            "allowed_actions": self._guide_actions(row),
        }

    @staticmethod
    def _guide_actions(row: GuideAssignmentChangeRequest) -> list[str]:
        actions = ["view"]
        if row.status in GUIDE_EDITABLE_STATUSES:
            actions.append("edit")
            actions.append("submit")
        if row.status in WITHDRAWABLE_STATUSES:
            actions.append("withdraw")
        return actions

    # ------------------------------------------------------------------ #
    # guide-facing writes                                                #
    # ------------------------------------------------------------------ #
    def create_change_request(
        self, guide: User, assignment_id: int, payload: dict
    ) -> dict:
        """Store a proposed edit; nothing live changes until approval."""
        assignment = self._get_owned_assignment(int(guide.id), assignment_id)
        submit = bool((payload or {}).get("submit", True))
        request_note = _clean_text((payload or {}).get("request_note"))

        proposed = _normalise(payload or {}, strict=True)
        if not proposed:
            raise HTTPException(
                status_code=422, detail="No editable fields were provided"
            )

        current, base_version = self._current_values(int(guide.id), assignment.id)
        changed = {
            key: value for key, value in proposed.items() if current.get(key) != value
        }
        if not changed:
            raise HTTPException(
                status_code=422, detail="Your proposed values match the live data"
            )

        if self._open_request(assignment.id) is not None:
            raise HTTPException(
                status_code=422,
                detail="A change request for this experience is already awaiting review",
            )

        experience = self._assignment_experience(assignment)
        province = (experience or {}).get("province") or self._guide_region(
            int(guide.id)
        )

        row = GuideAssignmentChangeRequest(
            assignment_id=assignment.id,
            guide_user_id=int(guide.id),
            province=province,
            base_version=base_version,
            previous_values={key: current.get(key) for key in changed},
            proposed_values=changed,
            before_snapshot=current,
            after_snapshot={**current, **changed},
            request_note=request_note,
            status=STATUS_DRAFT if not submit else STATUS_PENDING,
            submitted_at=None if not submit else datetime.now(timezone.utc),
        )
        self.db.add(row)
        self.db.flush()
        row.reference = self._next_reference(row)

        self._audit(
            ENTITY_CHANGE_REQUEST,
            row.id,
            "change_request_created",
            guide,
            {
                "assignment_id": assignment.id,
                "guide_user_id": int(guide.id),
                "fields": sorted(changed),
                "previous": row.previous_values,
                "proposed": changed,
            },
            from_status=None,
            to_status=row.status,
            request_id=row.reference,
        )
        if submit:
            self._after_submit(row, assignment, guide)

        self.db.commit()
        self.db.refresh(row)
        return _request_to_dict(row)

    def _after_submit(
        self,
        row: GuideAssignmentChangeRequest,
        assignment: HostExperienceGuide,
        guide: User,
        *,
        action: str = "change_request_submitted",
        from_status: str = STATUS_DRAFT,
    ) -> None:
        experience = self._assignment_experience(assignment)
        title = experience["name"] if experience else "an assigned experience"
        guide_name = self._guide_identity(int(guide.id)).get("name") or guide.email
        self._audit(
            ENTITY_CHANGE_REQUEST,
            row.id,
            action,
            guide,
            {
                "assignment_id": assignment.id,
                "fields": sorted(row.proposed_values or {}),
            },
            from_status=from_status,
            to_status=STATUS_PENDING,
            request_id=row.reference,
        )
        self._notify(
            int(guide.id),
            "change_request.submitted",
            "Submitted for review",
            f"Your changes to {title} are waiting for the Regional Manager.",
            {"entity_type": ENTITY_CHANGE_REQUEST, "entity_id": row.id},
        )
        self._notify_region_managers(
            row.province,
            "New change request",
            f"{guide_name} proposed changes to {title}.",
            {"entity_type": ENTITY_CHANGE_REQUEST, "entity_id": row.id},
        )

    def _load_owned_request(self, guide_id: int, request_id: int):
        row = self.db.get(GuideAssignmentChangeRequest, request_id)
        if row is None or int(row.guide_user_id) != int(guide_id):
            raise HTTPException(status_code=404, detail="Change request not found")
        return row

    def update_change_request(
        self, guide: User, request_id: int, payload: dict
    ) -> dict:
        row = self._load_owned_request(int(guide.id), request_id)
        if row.status not in GUIDE_EDITABLE_STATUSES:
            raise HTTPException(
                status_code=409, detail="This request can no longer be edited"
            )
        assignment = self.db.get(HostExperienceGuide, row.assignment_id)
        if assignment is None:
            raise HTTPException(
                status_code=410, detail="The assigned experience no longer exists"
            )

        current, version = self._current_values(int(guide.id), assignment.id)
        if int(row.base_version or 0) != version:
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "VERSION_CONFLICT",
                    "message": "The experience changed while you were editing.",
                    "current_version": version,
                },
            )

        proposed = _normalise(payload or {}, strict=True)
        if not proposed:
            raise HTTPException(
                status_code=422, detail="No editable fields were provided"
            )
        changed = {
            key: value for key, value in proposed.items() if current.get(key) != value
        }
        if not changed:
            raise HTTPException(
                status_code=422, detail="Your proposed values match the live data"
            )

        previous_status = row.status
        row.previous_values = {key: current.get(key) for key in changed}
        row.proposed_values = changed
        row.before_snapshot = current
        row.after_snapshot = {**current, **changed}
        if "request_note" in (payload or {}):
            row.request_note = _clean_text(payload.get("request_note"))
        self._audit(
            ENTITY_CHANGE_REQUEST,
            row.id,
            "change_request_updated",
            guide,
            {"fields": sorted(changed)},
            from_status=previous_status,
            to_status=row.status,
            request_id=row.reference,
        )
        self.db.commit()
        self.db.refresh(row)
        return _request_to_dict(row)

    def submit_change_request(self, guide: User, request_id: int) -> dict:
        row = self._load_owned_request(int(guide.id), request_id)
        if row.status not in GUIDE_EDITABLE_STATUSES:
            raise HTTPException(
                status_code=409, detail="This request has already been submitted"
            )
        assignment = self.db.get(HostExperienceGuide, row.assignment_id)
        if assignment is None:
            raise HTTPException(
                status_code=410, detail="The assigned experience no longer exists"
            )

        current, version = self._current_values(int(guide.id), assignment.id)
        if int(row.base_version or 0) != version:
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "VERSION_CONFLICT",
                    "message": "The experience changed while you were editing.",
                    "current_version": version,
                },
            )
        changed = {
            key: value
            for key, value in (row.proposed_values or {}).items()
            if current.get(key) != value
        }
        if not changed:
            raise HTTPException(
                status_code=422,
                detail="Your proposed values match the live data",
            )

        previous_status = row.status
        row.previous_values = {key: current.get(key) for key in changed}
        row.proposed_values = changed
        row.before_snapshot = current
        row.after_snapshot = {**current, **changed}
        row.status = STATUS_PENDING
        row.submitted_at = datetime.now(timezone.utc)
        self._after_submit(
            row,
            assignment,
            guide,
            action=(
                "change_request_resubmitted"
                if previous_status == STATUS_CHANGES_REQUESTED
                else "change_request_submitted"
            ),
            from_status=previous_status,
        )
        self.db.commit()
        self.db.refresh(row)
        return _request_to_dict(row)

    def withdraw_change_request(self, guide: User, request_id: int) -> dict:
        row = self._load_owned_request(int(guide.id), request_id)
        if row.status not in WITHDRAWABLE_STATUSES:
            raise HTTPException(
                status_code=409, detail="This request can no longer be withdrawn"
            )
        previous_status = row.status
        now = datetime.now(timezone.utc)
        row.status = STATUS_WITHDRAWN
        row.withdrawn_at = now
        row.decided_at = now
        self._audit(
            ENTITY_CHANGE_REQUEST,
            row.id,
            "change_request_withdrawn",
            guide,
            {"assignment_id": row.assignment_id},
            from_status=previous_status,
            to_status=STATUS_WITHDRAWN,
            request_id=row.reference,
        )
        assignment = self.db.get(HostExperienceGuide, row.assignment_id)
        experience = (
            self._assignment_experience(assignment) if assignment is not None else None
        )
        self._notify_region_managers(
            self._request_province(row, assignment),
            "Change request withdrawn",
            f"A guide withdrew their request for "
            f"{experience['name'] if experience else 'an experience'}.",
            {"entity_type": ENTITY_CHANGE_REQUEST, "entity_id": row.id},
        )
        self.db.commit()
        self.db.refresh(row)
        return _request_to_dict(row)

    # ------------------------------------------------------------------ #
    # Regional Manager queue                                             #
    # ------------------------------------------------------------------ #
    def _reviewer_region(self, reviewer: User) -> str | None:
        if reviewer.role != REGIONAL_HEAD:
            return None
        if not (reviewer.region or "").strip():
            raise HTTPException(
                status_code=403,
                detail={
                    "code": "NO_REGION",
                    "message": "Regional head has no assigned region",
                },
            )
        return reviewer.region

    def _assert_review_scope(
        self,
        reviewer: User,
        row: GuideAssignmentChangeRequest,
        assignment: HostExperienceGuide | None = None,
    ) -> None:
        if reviewer.role == ADMIN:
            return
        if reviewer.role != REGIONAL_HEAD:
            raise HTTPException(status_code=403, detail="Not permitted")
        region = self._reviewer_region(reviewer)
        if assignment is None:
            assignment = self.db.get(HostExperienceGuide, row.assignment_id)
        province = self._request_province(row, assignment)
        if not same_province(province, region):
            raise HTTPException(
                status_code=403, detail="This request is outside your region"
            )

    def _comparison_fields(self, row: GuideAssignmentChangeRequest) -> list[dict]:
        previous = row.previous_values or {}
        proposed = row.proposed_values or {}
        keys = set(previous) | set(proposed)
        out = []
        for field in FIELD_ORDER:
            if field not in keys:
                continue
            old = previous.get(field)
            new = proposed.get(field)
            out.append(
                {
                    "field_path": field,
                    "label": FIELD_LABELS.get(field, field.replace("_", " ").title()),
                    "value_type": _value_type(field),
                    "old_value": old,
                    "new_value": new,
                    "changed": old != new,
                    "review_sensitive": field in {"max_guests"},
                }
            )
        return out

    def _comparison(self, row: GuideAssignmentChangeRequest) -> dict:
        assignment = self.db.get(HostExperienceGuide, row.assignment_id)
        experience = (
            self._assignment_experience(assignment) if assignment is not None else None
        )
        guide = self._guide_identity(int(row.guide_user_id))
        details = self._details_for(row.assignment_id)
        current_version = int(details.row_version or 0) if details else 0
        pending_age = None
        if row.submitted_at is not None:
            submitted = row.submitted_at
            if submitted.tzinfo is None:
                submitted = submitted.replace(tzinfo=timezone.utc)
            pending_age = round(
                (datetime.now(timezone.utc) - submitted).total_seconds() / 3600, 1
            )
        return {
            **_request_to_dict(row),
            "current_version": current_version,
            "is_stale": int(row.base_version or 0) != current_version,
            "age_hours": pending_age,
            "guide": guide,
            "guide_name": guide.get("name"),
            "guide_email": guide.get("email"),
            "guide_region": guide.get("region"),
            "experience": {
                "id": experience["experience_id"] if experience else None,
                "title": experience["name"] if experience else None,
                "type": experience["category"] if experience else None,
                "experience_type": (
                    experience["experience_type"] if experience else None
                ),
                "city": experience.get("city") if experience else None,
                "province": experience.get("province") if experience else None,
                "lifecycle_status": (
                    "published"
                    if experience and experience.get("is_active")
                    else "unpublished"
                ),
                "live_status": self._status_label(experience) if experience else None,
            },
            "experience_name": experience["name"] if experience else None,
            "experience_type": (experience["experience_type"] if experience else None),
            "experience_id": experience["experience_id"] if experience else None,
            "location": experience["location"] if experience else None,
            "experience_status": (
                self._status_label(experience) if experience else None
            ),
            "fields": self._comparison_fields(row),
            "unchanged_count": max(
                len(ASSIGNMENT_EDITABLE_FIELDS) - len(row.proposed_values or {}), 0
            ),
            "allowed_actions": (
                ["approve", "reject", "request_changes", "comment"]
                if row.status in OPEN_STATUSES and row.status == STATUS_PENDING
                else ["comment"]
            ),
        }

    def list_requests_for_review(
        self,
        reviewer: User,
        status_filter: str | None = None,
    ) -> list[dict]:
        """Legacy queue endpoint: a plain list of comparison rows."""
        return self.list_requests_page(reviewer, status_filter, page_size=100)["items"]

    def list_requests_page(
        self,
        reviewer: User,
        status_filter: str | None = None,
        *,
        province: str | None = None,
        experience_type: str | None = None,
        guide_id: int | None = None,
        q: str | None = None,
        submitted_from: str | None = None,
        submitted_to: str | None = None,
        page: int = 1,
        page_size: int = 50,
    ) -> dict:
        query = self.db.query(GuideAssignmentChangeRequest)
        if status_filter:
            query = query.filter(GuideAssignmentChangeRequest.status == status_filter)
        if guide_id is not None:
            query = query.filter(GuideAssignmentChangeRequest.guide_user_id == guide_id)
        rows = query.order_by(
            GuideAssignmentChangeRequest.submitted_at.desc(),
            GuideAssignmentChangeRequest.created_at.desc(),
        ).all()

        region = (
            self._reviewer_region(reviewer) if reviewer.role == REGIONAL_HEAD else None
        )
        if reviewer.role not in (REGIONAL_HEAD, ADMIN):
            raise HTTPException(status_code=403, detail="Not permitted")

        out = []
        for row in rows:
            assignment = self.db.get(HostExperienceGuide, row.assignment_id)
            comparison = self._comparison(row)
            row_province = comparison["province"]
            if region is not None and not same_province(row_province, region):
                continue
            if province and not same_province(row_province, province):
                continue
            if experience_type:
                wanted = experience_type.strip().lower()
                if wanted not in {
                    (comparison.get("experience_type") or "").lower(),
                    (comparison.get("experience", {}).get("type") or "").lower(),
                }:
                    continue
            if q:
                needle = q.strip().lower()
                haystack = " ".join(
                    str(value or "")
                    for value in (
                        comparison.get("experience_name"),
                        comparison.get("guide_name"),
                        comparison.get("guide_email"),
                        comparison.get("reference"),
                    )
                ).lower()
                if needle not in haystack:
                    continue
            if (
                submitted_from
                and (comparison.get("submitted_at") or "") < submitted_from
            ):
                continue
            if submitted_to and (comparison.get("submitted_at") or "") > submitted_to:
                continue
            out.append(comparison)

        total = len(out)
        page = max(int(page or 1), 1)
        page_size = max(1, min(int(page_size or 50), 100))
        start = (page - 1) * page_size
        return {
            "items": out[start : start + page_size],
            "page": page,
            "page_size": page_size,
            "total": total,
        }

    def get_request_comparison(self, reviewer: User, request_id: int) -> dict:
        row = self.db.get(GuideAssignmentChangeRequest, request_id)
        if row is None:
            raise HTTPException(status_code=404, detail="Change request not found")
        self._assert_review_scope(reviewer, row)
        return self._comparison(row)

    def queue_counts(self, reviewer: User) -> dict:
        region = (
            self._reviewer_region(reviewer) if reviewer.role == REGIONAL_HEAD else None
        )
        rows = self.db.query(GuideAssignmentChangeRequest).all()
        counts = {"pending": 0, "changes_requested": 0, "decided_today": 0}
        today = datetime.now(timezone.utc).date()
        for row in rows:
            assignment = self.db.get(HostExperienceGuide, row.assignment_id)
            province = self._request_province(row, assignment)
            if region is not None and not same_province(province, region):
                continue
            if row.status == STATUS_PENDING:
                counts["pending"] += 1
            elif row.status == STATUS_CHANGES_REQUESTED:
                counts["changes_requested"] += 1
            if row.decided_at is not None:
                decided = row.decided_at
                if decided.tzinfo is None:
                    decided = decided.replace(tzinfo=timezone.utc)
                if decided.date() == today:
                    counts["decided_today"] += 1
        return counts

    def list_audit(self, reviewer: User, request_id: int) -> list[dict]:
        row = self.db.get(GuideAssignmentChangeRequest, request_id)
        if row is None:
            raise HTTPException(status_code=404, detail="Change request not found")
        self._assert_review_scope(reviewer, row)
        logs = (
            self.db.query(WorkflowAuditLog)
            .filter(
                WorkflowAuditLog.entity_type == ENTITY_CHANGE_REQUEST,
                WorkflowAuditLog.entity_id == request_id,
            )
            .order_by(WorkflowAuditLog.created_at.asc(), WorkflowAuditLog.id.asc())
            .all()
        )
        return [
            {
                "id": log.id,
                "action": log.action,
                "from_status": log.from_status,
                "to_status": log.to_status,
                "actor_user_id": log.actor_user_id,
                "actor_role": log.actor_role,
                "details": log.details or {},
                "created_at": log.created_at.isoformat() if log.created_at else None,
            }
            for log in logs
        ]

    def review_request(
        self,
        reviewer: User,
        request_id: int,
        decision: str | None,
        notes: str | None,
        expected_version: int | None = None,
        idempotency_key: str | None = None,
    ) -> dict:
        """Approve (apply now), reject (keep live data), or request changes."""
        if reviewer.role not in (REGIONAL_HEAD, ADMIN):
            raise HTTPException(status_code=403, detail="Not permitted")

        if decision == "request_changes":
            decision = STATUS_CHANGES_REQUESTED
        if decision not in (STATUS_APPROVED, STATUS_REJECTED, STATUS_CHANGES_REQUESTED):
            raise HTTPException(status_code=422, detail="Invalid decision")

        if idempotency_key:
            applied = (
                self.db.query(GuideAssignmentChangeRequest)
                .filter(GuideAssignmentChangeRequest.idempotency_key == idempotency_key)
                .first()
            )
            if applied is not None:
                return self._comparison(applied)

        row = self.db.get(GuideAssignmentChangeRequest, request_id)
        if row is None:
            raise HTTPException(status_code=404, detail="Change request not found")
        if row.status != STATUS_PENDING:
            raise HTTPException(
                status_code=422, detail="This request has already been reviewed"
            )

        assignment = self.db.get(HostExperienceGuide, row.assignment_id)
        if assignment is None:
            raise HTTPException(
                status_code=410,
                detail={
                    "code": "ASSIGNMENT_GONE",
                    "message": "The assigned experience no longer exists",
                },
            )
        self._assert_review_scope(reviewer, row, assignment)

        # Re-validate the region against the experience's current province: a
        # queue entry must not be decided after a provincial re-assignment.
        experience = self._assignment_experience(assignment)
        if (
            reviewer.role == REGIONAL_HEAD
            and experience
            and experience.get("province")
            and not same_province(experience["province"], reviewer.region)
        ):
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "REGION_REASSIGNED",
                    "message": "This experience moved to another region while pending.",
                },
            )

        notes = (notes or "").strip() or None
        if decision in (STATUS_REJECTED, STATUS_CHANGES_REQUESTED) and (
            not notes or len(notes) < 10
        ):
            raise HTTPException(
                status_code=422,
                detail="A review note of at least 10 characters is required for this decision",
            )

        details = self._details_for(row.assignment_id)
        current_version = int(details.row_version or 0) if details else 0

        if decision == STATUS_APPROVED:
            if (
                expected_version is not None
                and int(expected_version) != current_version
            ):
                raise HTTPException(
                    status_code=409,
                    detail={
                        "code": "VERSION_CONFLICT",
                        "message": (
                            f"This request was based on version {row.base_version}; "
                            f"the live record is now version {current_version}."
                        ),
                        "current_version": current_version,
                    },
                )
            if int(row.base_version or 0) != current_version:
                raise HTTPException(
                    status_code=409,
                    detail={
                        "code": "VERSION_CONFLICT",
                        "message": (
                            f"This request was based on version {row.base_version}; "
                            f"the live record is now version {current_version}."
                        ),
                        "current_version": current_version,
                        "changed_fields": sorted(row.proposed_values or {}),
                    },
                )

            details = self._ensure_details(assignment, int(row.guide_user_id))
            for key, value in (row.proposed_values or {}).items():
                if key in GUIDE_EDITABLE_FIELDS:
                    setattr(details, key, value)
            details.row_version = current_version + 1
            details.updated_at = datetime.now(timezone.utc)
            self.db.flush()

            self.db.add(
                GuideExperienceAssignmentVersion(
                    assignment_id=assignment.id,
                    version=details.row_version,
                    snapshot=_values_from_details(details),
                    change_request_id=row.id,
                    created_by_user_id=int(reviewer.id),
                )
            )
            row.applied_at = datetime.now(timezone.utc)
            row.applied_version = details.row_version
            self._audit(
                ENTITY_DETAILS,
                details.id,
                "assignment_details_updated",
                reviewer,
                {
                    "assignment_id": assignment.id,
                    "request_id": row.id,
                    "version": details.row_version,
                    "fields": sorted((row.proposed_values or {}).keys()),
                },
                from_status=str(current_version),
                to_status=str(details.row_version),
                request_id=row.reference,
            )

        previous_status = row.status
        now = datetime.now(timezone.utc)
        row.status = decision
        row.decided_at = now
        row.decided_by_user_id = int(reviewer.id)
        row.decided_by_role = reviewer.role
        row.decision_notes = notes
        if idempotency_key:
            row.idempotency_key = idempotency_key

        action = {
            STATUS_APPROVED: "change_request_approved",
            STATUS_REJECTED: "change_request_rejected",
            STATUS_CHANGES_REQUESTED: "change_request_changes_requested",
        }[decision]
        self._audit(
            ENTITY_CHANGE_REQUEST,
            row.id,
            action,
            reviewer,
            {
                "assignment_id": row.assignment_id,
                "guide_user_id": row.guide_user_id,
                "decision_notes": notes,
                "applied_version": row.applied_version,
            },
            from_status=previous_status,
            to_status=decision,
            request_id=row.reference,
        )

        title = {
            STATUS_APPROVED: "Your changes are live",
            STATUS_REJECTED: "Your change request was rejected",
            STATUS_CHANGES_REQUESTED: "Changes requested on your submission",
        }[decision]
        self._notify(
            int(row.guide_user_id),
            f"change_request.{decision}",
            title,
            notes or "Open the request to see the reviewer's decision.",
            {"entity_type": ENTITY_CHANGE_REQUEST, "entity_id": row.id},
        )

        self.db.commit()
        self.db.refresh(row)
        return self._comparison(row)


def _same_region(left: str | None, right: str | None) -> bool:
    return same_province(left, right)
