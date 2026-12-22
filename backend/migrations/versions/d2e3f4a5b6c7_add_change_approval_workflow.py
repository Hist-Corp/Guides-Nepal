"""Add change-approval envelope, immutable versions, and audit transitions.

Revision ID: d2e3f4a5b6c7
Revises: c1d2e3f4a5b6
Create Date: 2026-12-05

Implements the TRD's Phase 1 schema:

- ``experience_change_requests`` envelope fields (reference, frozen province,
  base version, before/after snapshots, applied/withdrawn timestamps, and the
  idempotency key),
- optimistic-lock ``row_version`` and guide-described ``max_guests`` on the
  assignment details,
- the immutable ``guide_experience_assignment_versions`` history,
- from/to status and correlation id on ``workflow_audit_logs``.

Every operation is additive, so the downgrade only drops what this revision
created.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "d2e3f4a5b6c7"
down_revision: Union[str, None] = "c1d2e3f4a5b6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("guide_experience_assignment_details") as batch:
        batch.add_column(sa.Column("max_guests", sa.Integer(), nullable=True))
        batch.add_column(
            sa.Column(
                "row_version",
                sa.Integer(),
                nullable=False,
                server_default=sa.text("0"),
            )
        )

    with op.batch_alter_table("guide_assignment_change_requests") as batch:
        batch.add_column(sa.Column("reference", sa.String(length=24), nullable=True))
        batch.add_column(sa.Column("province", sa.String(length=60), nullable=True))
        batch.add_column(
            sa.Column(
                "base_version",
                sa.Integer(),
                nullable=False,
                server_default=sa.text("0"),
            )
        )
        batch.add_column(sa.Column("before_snapshot", sa.JSON(), nullable=True))
        batch.add_column(sa.Column("after_snapshot", sa.JSON(), nullable=True))
        batch.add_column(sa.Column("request_note", sa.Text(), nullable=True))
        batch.add_column(
            sa.Column("applied_at", sa.DateTime(timezone=True), nullable=True)
        )
        batch.add_column(sa.Column("applied_version", sa.Integer(), nullable=True))
        batch.add_column(
            sa.Column("withdrawn_at", sa.DateTime(timezone=True), nullable=True)
        )
        batch.add_column(
            sa.Column("idempotency_key", sa.String(length=64), nullable=True)
        )

    op.create_index(
        "uq_guide_assignment_change_requests_reference",
        "guide_assignment_change_requests",
        ["reference"],
        unique=True,
    )
    op.create_index(
        "ix_guide_assignment_change_requests_province",
        "guide_assignment_change_requests",
        ["province"],
    )
    op.create_index(
        "uq_guide_assignment_change_requests_idempotency",
        "guide_assignment_change_requests",
        ["idempotency_key"],
        unique=True,
    )

    with op.batch_alter_table("workflow_audit_logs") as batch:
        batch.add_column(sa.Column("from_status", sa.String(), nullable=True))
        batch.add_column(sa.Column("to_status", sa.String(), nullable=True))
        batch.add_column(sa.Column("request_id", sa.String(length=64), nullable=True))

    op.create_table(
        "guide_experience_assignment_versions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("assignment_id", sa.Integer(), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("snapshot", sa.JSON(), nullable=False),
        sa.Column("change_request_id", sa.Integer(), nullable=True),
        sa.Column("created_by_user_id", sa.Integer(), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now()
        ),
        sa.ForeignKeyConstraint(["assignment_id"], ["host_experience_guides.id"]),
        sa.ForeignKeyConstraint(
            ["change_request_id"], ["guide_assignment_change_requests.id"]
        ),
        sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "assignment_id", "version", name="uq_guide_assignment_version"
        ),
    )
    op.create_index(
        "ix_guide_experience_assignment_versions_id",
        "guide_experience_assignment_versions",
        ["id"],
    )
    op.create_index(
        "ix_guide_experience_assignment_versions_assignment_id",
        "guide_experience_assignment_versions",
        ["assignment_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_guide_experience_assignment_versions_assignment_id",
        table_name="guide_experience_assignment_versions",
    )
    op.drop_index(
        "ix_guide_experience_assignment_versions_id",
        table_name="guide_experience_assignment_versions",
    )
    op.drop_table("guide_experience_assignment_versions")

    with op.batch_alter_table("workflow_audit_logs") as batch:
        batch.drop_column("request_id")
        batch.drop_column("to_status")
        batch.drop_column("from_status")

    op.drop_index(
        "uq_guide_assignment_change_requests_idempotency",
        table_name="guide_assignment_change_requests",
    )
    op.drop_index(
        "ix_guide_assignment_change_requests_province",
        table_name="guide_assignment_change_requests",
    )
    op.drop_index(
        "uq_guide_assignment_change_requests_reference",
        table_name="guide_assignment_change_requests",
    )

    with op.batch_alter_table("guide_assignment_change_requests") as batch:
        batch.drop_column("idempotency_key")
        batch.drop_column("withdrawn_at")
        batch.drop_column("applied_version")
        batch.drop_column("applied_at")
        batch.drop_column("request_note")
        batch.drop_column("after_snapshot")
        batch.drop_column("before_snapshot")
        batch.drop_column("base_version")
        batch.drop_column("province")
        batch.drop_column("reference")

    with op.batch_alter_table("guide_experience_assignment_details") as batch:
        batch.drop_column("row_version")
        batch.drop_column("max_guests")
