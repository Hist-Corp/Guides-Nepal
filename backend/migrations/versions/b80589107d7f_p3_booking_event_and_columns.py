"""p3_booking_event_and_columns

Revision ID: b80589107d7f
Revises: f8a9b0c1d2e3
Create Date: 2026-11-28 14:04:25.037868

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "b80589107d7f"
down_revision: Union[str, Sequence[str], None] = "f8a9b0c1d2e3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "bookings", sa.Column("client_reference", sa.String(length=64), nullable=True)
    )
    op.add_column("bookings", sa.Column("total_price", sa.Float(), nullable=True))
    op.add_column(
        "bookings",
        sa.Column("currency", sa.String(length=3), nullable=True, server_default="EUR"),
    )
    op.add_column(
        "bookings", sa.Column("start_time", sa.String(length=5), nullable=True)
    )
    op.add_column("bookings", sa.Column("notes", sa.Text(), nullable=True))
    op.add_column("bookings", sa.Column("contact_phone", sa.String(), nullable=True))
    op.add_column(
        "bookings", sa.Column("cancellation_reason", sa.Text(), nullable=True)
    )
    op.create_index(
        "uq_bookings_user_client_ref",
        "bookings",
        ["user_id", "client_reference"],
        unique=True,
        postgresql_where=sa.text("client_reference IS NOT NULL"),
        sqlite_where=sa.text("client_reference IS NOT NULL"),
    )
    op.create_table(
        "booking_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "booking_id", sa.Integer(), sa.ForeignKey("bookings.id"), nullable=False
        ),
        sa.Column("from_status", sa.String(), nullable=True),
        sa.Column("to_status", sa.String(), nullable=False),
        sa.Column("actor_id", sa.Integer(), nullable=True),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now()
        ),
    )
    op.create_index("ix_booking_events_booking_id", "booking_events", ["booking_id"])


def downgrade() -> None:
    op.drop_index("ix_booking_events_booking_id", table_name="booking_events")
    op.drop_table("booking_events")
    op.drop_index("uq_bookings_user_client_ref", table_name="bookings")
    for col in (
        "cancellation_reason",
        "contact_phone",
        "notes",
        "start_time",
        "currency",
        "total_price",
        "client_reference",
    ):
        op.drop_column("bookings", col)
