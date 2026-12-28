from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse
from sqlalchemy import inspect, text
from app.core.config import settings
from app.core.database import Base, engine, SessionLocal
from app.core.schema_sync import sync_missing_columns
from app import models  # noqa: F401  (registers all models on Base.metadata)
from app.core.middleware import (
    SecurityHeadersMiddleware,
    RequestLoggingMiddleware,
    InputValidationMiddleware,
    HTTPSEnforcementMiddleware,
)
from app.api.v1 import (
    auth,
    bookings,
    public,
    ai,
    profile,
    admin,
    content,
    operations,
    host,
    host_guides,
    guide,
    guide_profile,
    experience_workflow,
    reviews,
    messages,
    regional_manager,
    agencies,
    operation_manager,
    lockups,
)
import os
import logging
import threading
import time
import traceback
from datetime import datetime, timezone, timedelta

logger = logging.getLogger(__name__)


def _daily_reset_loop() -> None:
    """Background thread: reset booked_capacity to 0 for all guides once per
    24-hour cycle so booking slots refresh automatically every day."""
    from app.core.time import NEPAL_TZ

    while True:
        try:
            # The business day is the Nepal calendar day, not UTC: run at local
            # midnight so a same-day booking is never reset mid-trip.
            now = datetime.now(NEPAL_TZ)
            next_midnight = (now + timedelta(days=1)).replace(
                hour=0, minute=0, second=0, microsecond=0
            )
            sleep_seconds = (next_midnight - now).total_seconds()
            time.sleep(max(sleep_seconds, 60))
            db = SessionLocal()
            try:
                from app.services.booking_service import BookingService

                reset_count = BookingService(db).reset_daily_capacity()
                logger.info(
                    f"Daily capacity reset: {reset_count} guide rows refreshed."
                )
            finally:
                db.close()
        except Exception as e:
            logger.warning(f"Daily reset loop error: {e}")
            time.sleep(300)  # Retry in 5 minutes on failure


# Initialize FastAPI app with security settings
app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json" if settings.DEBUG else None,
    docs_url="/api/v1/docs" if settings.DEBUG else None,
    redoc_url="/api/v1/redoc" if settings.DEBUG else None,
)

# Add security middleware (order matters!)
app.add_middleware(HTTPSEnforcementMiddleware)
app.add_middleware(InputValidationMiddleware)
app.add_middleware(RequestLoggingMiddleware)
app.add_middleware(SecurityHeadersMiddleware)

# Configure CORS with strict settings
cors_origins = settings.cors_origins
logger.info(f"Configured CORS origins: {cors_origins}")

if cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH"],
        allow_headers=["Content-Type", "Authorization"],
        max_age=600,  # Cache preflight for 10 minutes
    )

# Include routers
app.include_router(
    auth.router, prefix=f"{settings.API_V1_STR}/auth", tags=["authentication"]
)
app.include_router(
    bookings.router, prefix=f"{settings.API_V1_STR}/bookings", tags=["bookings"]
)
app.include_router(
    reviews.router, prefix=f"{settings.API_V1_STR}/reviews", tags=["reviews"]
)
app.include_router(host.router, prefix=settings.API_V1_STR, tags=["host"])
app.include_router(host_guides.router, prefix=settings.API_V1_STR, tags=["host-guides"])
app.include_router(guide.router, prefix=settings.API_V1_STR, tags=["guide"])
app.include_router(
    guide_profile.router, prefix=settings.API_V1_STR, tags=["guide-profile"]
)
app.include_router(messages.router, prefix=settings.API_V1_STR, tags=["messages"])
app.include_router(
    experience_workflow.router, prefix=settings.API_V1_STR, tags=["experience-workflow"]
)
app.include_router(
    regional_manager.router,
    prefix=settings.API_V1_STR,
    tags=["regional-manager"],
)
app.include_router(public.router, prefix=f"{settings.API_V1_STR}", tags=["public"])
app.include_router(agencies.router, prefix=f"{settings.API_V1_STR}", tags=["agencies"])
app.include_router(ai.router, prefix=f"{settings.API_V1_STR}/ai", tags=["ai"])
app.include_router(
    profile.router, prefix=f"{settings.API_V1_STR}/profile", tags=["profile"]
)
app.include_router(admin.router, prefix=f"{settings.API_V1_STR}/admin", tags=["admin"])
app.include_router(
    content.router, prefix=f"{settings.API_V1_STR}/content", tags=["content"]
)
app.include_router(
    operations.router, prefix=f"{settings.API_V1_STR}/operations", tags=["operations"]
)
app.include_router(
    operation_manager.router,
    prefix=settings.API_V1_STR,
    tags=["operation-manager"],
)
app.include_router(
    lockups.router, prefix=settings.API_V1_STR, tags=["lockups"]
)

# Static file mounting with restrictions
uploads_dir = os.path.join(os.path.dirname(__file__), "..", "uploads")
try:
    os.makedirs(uploads_dir, exist_ok=True)
    app.mount("/uploads", StaticFiles(directory=uploads_dir), name="uploads")
except PermissionError:
    # If uploads dir can't be created, continue without file serving
    # (common in containerized environments with read-only filesystems)
    logger.warning(f"Could not create uploads directory at {uploads_dir}")
except Exception as e:
    logger.warning(f"Could not mount uploads directory: {e}")


def _ensure_workflow_columns(inspector, engine_) -> None:
    """Add TRD workflow columns to pre-existing SQLite/Postgres tables.

    ``Base.metadata.create_all`` creates new tables but never adds a column to
    a table that already exists.  Development databases (and deployed ones
    upgraded in place) therefore need additive ALTERs for the change-approval
    workflow.  Every statement is additive, so the migration stays reversible
    by dropping the columns.
    """
    # Use TIMESTAMP (not DATETIME, which is not a PostgreSQL type) so the same
    # additive statements work on SQLite and PostgreSQL.  Each column gets its
    # own transaction: one failing ALTER must not roll back the other columns.
    additions = {
        "guide_assignment_change_requests": {
            "reference": "VARCHAR(24)",
            "province": "VARCHAR(60)",
            "base_version": "INTEGER DEFAULT 0",
            "before_snapshot": "JSON",
            "after_snapshot": "JSON",
            "request_note": "TEXT",
            "applied_at": "TIMESTAMP",
            "applied_version": "INTEGER",
            "withdrawn_at": "TIMESTAMP",
            "idempotency_key": "VARCHAR(64)",
        },
        "guide_experience_assignment_details": {
            "max_guests": "INTEGER",
            "row_version": "INTEGER DEFAULT 0",
        },
        "workflow_audit_logs": {
            "from_status": "VARCHAR",
            "to_status": "VARCHAR",
            "request_id": "VARCHAR(64)",
        },
    }
    tables = set(inspector.get_table_names())
    for table, columns in additions.items():
        if table not in tables:
            continue
        try:
            existing = {column["name"] for column in inspector.get_columns(table)}
        except Exception as exc:  # pragma: no cover - depends on DB availability
            logger.warning(f"Could not inspect {table}: {exc}")
            continue
        for name, ddl in columns.items():
            if name in existing:
                continue
            try:
                with engine_.begin() as connection:
                    connection.execute(
                        text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}")
                    )
            except Exception as exc:  # pragma: no cover - depends on DB availability
                logger.warning(f"Could not add {table}.{name}: {exc}")


@app.on_event("startup")
def ensure_database_schema() -> None:
    """Create database tables if they don't exist yet.

    This guarantees the `users` (and other) tables exist wherever the app can
    reach the configured database, so registrations actually have somewhere to
    be stored. Failures are logged (not fatal) so the app still boots and can
    report a clear error on DB-dependent requests instead of crashing.
    """
    try:
        Base.metadata.create_all(bind=engine)
        # Additive drift repair: add any model column missing from an existing
        # table so queries never fail on an outdated schema (see schema_sync).
        try:
            added = sync_missing_columns(engine, Base.metadata)
            if added:
                logger.info("Schema sync added columns: %s", ", ".join(added))
        except Exception as exc:  # pragma: no cover - depends on DB availability
            logger.error(f"Schema sync failed: {exc}")
        inspector = inspect(engine)
        # Add credential-lifecycle columns to guide_applications if missing
        # (mirrors the host_applications columns so guides can be approved
        # and provisioned a login account by a regional head/admin).
        guide_app_columns = {
            column["name"] for column in inspector.get_columns("guide_applications")
        }
        if guide_app_columns:
            with engine.begin() as connection:
                for name, ddl in {
                    "credential_token_hash": "VARCHAR",
                    "credential_password_hash": "VARCHAR",
                    "details_json": "TEXT",
                    "user_id": "INTEGER",
                    "reviewed_by": "VARCHAR",
                    "review_note": "VARCHAR",
                    "reviewed_at": "DATETIME",
                }.items():
                    if name not in guide_app_columns:
                        connection.execute(
                            text(
                                f"ALTER TABLE guide_applications ADD COLUMN {name} {ddl}"
                            )
                        )
        # Add the workflow columns introduced by the change-approval TRD to
        # databases created before it (create_all only creates whole tables).
        _ensure_workflow_columns(inspector, engine)
        # Guide-editable response time shown on the public profile.
        try:
            guide_columns = {
                column["name"] for column in inspector.get_columns("guides")
            }
            if guide_columns and "response_time" not in guide_columns:
                with engine.begin() as connection:
                    connection.execute(
                        text("ALTER TABLE guides ADD COLUMN response_time VARCHAR")
                    )
        except Exception as exc:  # pragma: no cover - depends on DB availability
            logger.warning(f"Could not add guides.response_time: {exc}")
        # A booking can name the agency it was made through. Additive, so an
        # existing database keeps every booking it already has.
        try:
            booking_columns = {
                column["name"] for column in inspector.get_columns("bookings")
            }
            booking_additions = {
                "agency_id": "INTEGER",
                "payment_status": "VARCHAR NOT NULL DEFAULT 'unpaid'",
                "payment_method": "VARCHAR",
                "paid_amount": "FLOAT",
                "payment_reference": "VARCHAR",
                "paid_at": "DATETIME",
            }
            if booking_columns:
                with engine.begin() as connection:
                    for column_name, ddl in booking_additions.items():
                        if column_name not in booking_columns:
                            connection.execute(
                                text(
                                    f"ALTER TABLE bookings ADD COLUMN {column_name} {ddl}"
                                )
                            )
        except Exception as exc:  # pragma: no cover - depends on DB availability
            logger.warning(f"Could not add booking payment/agency columns: {exc}")
        logger.info("Database schema verified/created successfully.")
        # Seed per-day capacity rows for all active guide listings so bookings
        # for today and future days respect the max_guests capacity.
        try:
            from app.models.guide_daily_capacity import GuideDailyCapacity
            from app.services.booking_service import BookingService
            from app.models.guide_listing import GuideListing

            db = SessionLocal()
            try:
                from app.core.time import today_local

                listings = (
                    db.query(GuideListing)
                    .filter(GuideListing.is_active.is_(True))
                    .all()
                )
                local_today = today_local()
                today = datetime(
                    local_today.year,
                    local_today.month,
                    local_today.day,
                    tzinfo=timezone.utc,
                )
                for listing in listings:
                    existing = (
                        db.query(GuideDailyCapacity)
                        .filter(
                            GuideDailyCapacity.guide_user_id == listing.guide_user_id,
                            GuideDailyCapacity.booking_date == today,
                        )
                        .first()
                    )
                    if existing is None:
                        row = GuideDailyCapacity(
                            guide_user_id=listing.guide_user_id,
                            booking_date=today,
                            max_capacity=int(listing.max_guests or 10),
                            booked_capacity=0,
                            is_active=True,
                        )
                        db.add(row)
                db.commit()
                logger.info(
                    f"Seeded daily capacity for {len(listings)} active listings."
                )
            finally:
                db.close()
        except Exception as e:
            logger.warning(f"Could not seed daily capacity: {e}")

        # Start the background daily-reset thread (midnight UTC refresh).
        try:
            t = threading.Thread(
                target=_daily_reset_loop, daemon=True, name="daily-capacity-reset"
            )
            t.start()
            logger.info("Daily capacity reset scheduler started.")
        except Exception as e:
            logger.warning(f"Could not start daily reset scheduler: {e}")
    except Exception as e:  # pragma: no cover - depends on DB availability
        logger.error(f"Could not create/verify database schema: {e}")


@app.get("/")
def root() -> dict:
    """Root endpoint - API info"""
    return {
        "name": settings.PROJECT_NAME,
        "status": "running",
        "api_base": settings.API_V1_STR,
        "health": "/health",
        "docs": settings.API_V1_STR + "/docs" if settings.DEBUG else None,
    }


@app.get("/health")
def health_check() -> dict:
    """Health check endpoint for deployment monitoring"""
    return {"status": "ok", "environment": settings.ENV}


@app.get("/api/v1/health")
def api_health_check() -> dict:
    """API health check endpoint"""
    return {"status": "ok", "version": "1.0"}


_READY_TABLES = (
    "users",
    "bookings",
    "guides",
    "special_booking_requests",
    "payment_events",
)


@app.get("/health/ready")
def readiness_check() -> JSONResponse:
    """Readiness probe: database reachable and required tables present.

    Load balancers and uptime monitors can poll this endpoint.  A 503 means
    the instance cannot serve data and should be removed from rotation.
    """
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        tables = set(inspect(engine).get_table_names())
        missing = [name for name in _READY_TABLES if name not in tables]
        if missing:
            logger.error("Readiness check failed: missing tables %s", missing)
            return JSONResponse(
                status_code=503,
                content={"status": "error", "missing_tables": missing},
            )
        return JSONResponse(status_code=200, content={"status": "ok", "database": "up"})
    except Exception as exc:
        logger.error("Readiness check failed: %s", exc)
        return JSONResponse(
            status_code=503, content={"status": "error", "database": "down"}
        )


@app.exception_handler(Exception)
async def general_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Log the full error server-side and return a safe response to the client."""
    request_id = getattr(request.state, "request_id", None)
    logger.error(
        "Unhandled exception | request_id=%s | method=%s | path=%s | %s: %s\n%s",
        request_id,
        request.method,
        request.url.path,
        type(exc).__name__,
        exc,
        traceback.format_exc(),
    )
    if settings.DEBUG:
        raise exc
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error", "request_id": request_id},
        headers={"X-Request-ID": request_id} if request_id else None,
    )
