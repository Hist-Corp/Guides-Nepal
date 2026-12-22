#!/usr/bin/env python3
"""Workaround: call the _activate_guide_account logic directly, bypassing the
circular import in app.api.v1.operations / app.api.v1.public.

Replicates seed_frontend_guide_accounts.py + _activate_guide_account logic
without importing app.api.v1.* modules.
"""

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

from app import models  # noqa: F401  (register all models for create_all)
from app.core.database import Base, SessionLocal, engine
from app.core.roles import GUIDE
from app.core.security import get_password_hash
from app.models.guide import Guide
from app.models.guide_application import GuideApplication
from app.models.guide_listing import GuideProfile
from app.models.host_guide import HostGuide
from app.models.user import User

ACCOUNTS_PATH = Path(__file__).resolve().parent / "data" / "guide_accounts.json"


def _split_name(full_name):
    parts = (full_name or "").strip().split(" ", 1)
    return (parts[0] if parts else "Guide", parts[1] if len(parts) > 1 else "")


def _details_for(account):
    return {
        "source": "frontend_catalog",
        "catalog_guide_id": account["catalog_guide_id"],
        "catalog_guide_name": account["name"],
        "catalog_name_is_unique": bool(account.get("catalog_name_is_unique", True)),
        "region": account.get("region"),
        "city": account.get("city"),
        "cities": account.get("cities") or [],
        "languages": account.get("languages") or [],
        "role": account.get("role"),
        "bio": account.get("bio"),
        "image": account.get("image"),
        "rating": account.get("rating"),
        "reviews": account.get("reviews"),
        "expertise_areas": ["tour"],
        "default_max_guests": 10,
        "onboarding_completed": True,
    }


def _activate_guide_account(db, app, guide_user, reviewer=None):
    details = (
        json.loads(app.details_json or "{}")
        if isinstance(app.details_json, str)
        else (app.details_json or {})
    )
    if not isinstance(details, dict):
        details = {}

    guide_user.role = GUIDE
    guide_user.is_active = True
    if details.get("region"):
        guide_user.region = details["region"]
    if details.get("bio") and not guide_user.bio:
        guide_user.bio = details["bio"]
    if details.get("image") and not guide_user.avatar_url:
        guide_user.avatar_url = details["image"]

    # Resolve/create public catalog profile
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
        if catalog_id is not None and db.get(Guide, catalog_id) is None:
            profile.id = catalog_id
        db.add(profile)
        db.flush()
    else:
        profile.verified = True
        profile.is_active = True
        if not profile.image:
            profile.image = str(details.get("image") or "/images/placeholder.svg")

    # Host-guide ownership link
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

    # Onboarding profile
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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--pending",
        action="store_true",
        help="Create the accounts inactive and leave them in the Regional Head approval queue.",
    )
    parser.add_argument("--email", help="Only sync one guide account email.")
    args = parser.parse_args()

    if not ACCOUNTS_PATH.is_file():
        raise SystemExit(
            f"Missing {ACCOUNTS_PATH}. Run `node scripts/export-frontend-guides.mjs` first."
        )
    accounts = json.loads(ACCOUNTS_PATH.read_text(encoding="utf-8"))
    if not isinstance(accounts, list) or not accounts:
        raise SystemExit("Guide account manifest is empty or invalid.")

    if args.email:
        wanted = args.email.strip().lower()
        accounts = [a for a in accounts if a["email"].lower() == wanted]
        if not accounts:
            raise SystemExit(f"No guide account in the manifest matches {args.email}")

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    created = updated = approved_count = pending_count = 0
    try:
        for account in accounts:
            approved = not args.pending
            email = account["email"].strip().lower()
            first, last = _split_name(account["name"])
            hashed = get_password_hash(account["password"])
            user = db.query(User).filter(User.email == email).first()
            if user is None:
                user = User(
                    email=email,
                    firstName=first,
                    lastName=last,
                    hashed_password=hashed,
                    role=GUIDE,
                    region=account.get("region"),
                    bio=account.get("bio"),
                    avatar_url=account.get("image"),
                    is_active=approved,
                )
                db.add(user)
                db.commit()
                db.refresh(user)
                created += 1
            else:
                user.role = GUIDE
                user.hashed_password = hashed
                user.is_active = approved
                user.region = account.get("region") or user.region
                user.bio = user.bio or account.get("bio")
                user.avatar_url = user.avatar_url or account.get("image")
                user.firstName = first
                user.lastName = last
                db.commit()
                updated += 1

            # Upsert application
            application = (
                db.query(GuideApplication)
                .filter(GuideApplication.email == user.email)
                .order_by(GuideApplication.id.desc())
                .first()
            )
            details = _details_for(account)
            if application is not None:
                try:
                    existing = json.loads(application.details_json or "{}")
                except (TypeError, json.JSONDecodeError):
                    existing = {}
                if isinstance(existing, dict):
                    details = {**existing, **details}
                application.region = account.get("region")
                application.city = account.get("city")
                application.full_name = account["name"]
                application.status = "approved" if approved else "pending"
                application.user_id = user.id
                application.details_json = json.dumps(details)
            else:
                application = GuideApplication(
                    full_name=account["name"],
                    email=user.email,
                    city=account.get("city"),
                    region=account.get("region"),
                    status="approved" if approved else "pending",
                    details_json=json.dumps(details),
                    credential_password_hash=get_password_hash(account["password"]),
                    user_id=user.id,
                )
                db.add(application)

            if approved:
                application.reviewed_by = (
                    account.get("reviewed_by") or "seed:regional-manager"
                )
                application.reviewed_at = datetime.now(timezone.utc)
            db.commit()
            db.refresh(application)

            if approved:
                reviewer = None
                if account.get("reviewed_by"):
                    reviewer = (
                        db.query(User)
                        .filter(User.email == account["reviewed_by"])
                        .first()
                    )
                _activate_guide_account(db, application, user, reviewer)
                approved_count += 1
                state = f"approved by {application.reviewed_by}"
            else:
                pending_count += 1
                state = "pending Regional Head review"

            print(
                f"  {account['catalog_guide_id']:>4}  {account['name']:<12} "
                f"{email:<34} {account.get('region') or '-':<22} {state}"
            )

        print(
            f"\nDone: {created} created, {updated} updated, "
            f"{approved_count} approved, {pending_count} pending."
        )
    finally:
        db.close()


if __name__ == "__main__":
    main()
