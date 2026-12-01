"""Create guide assignment details, change requests and audit log.

Revision ID: c1d2e3f4a5b6
Revises: b80589107d7f
Create Date: 2026-12-01
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "c1d2e3f4a5b6"
down_revision: Union[str, None] = "b80589107d7f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "guide_experience_assignment_details",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("assignment_id", sa.Integer(), nullable=False),
        sa.Column("guide_user_id", sa.Integer(), nullable=False),
        sa.Column("guide_bio", sa.Text(), nullable=True),
        sa.Column("languages", sa.JSON(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("availability", sa.Text(), nullable=True),
        sa.Column("certifications", sa.JSON(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now()
        ),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["assignment_id"], ["host_experience_guides.id"]),
        sa.ForeignKeyConstraint(["guide_user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "assignment_id", name="uq_guide_assignment_details_assignment"
        ),
    )
    op.create_index(
        "ix_guide_experience_assignment_details_id",
        "guide_experience_assignment_details",
        ["id"],
    )
    op.create_index(
        "ix_guide_experience_assignment_details_assignment_id",
        "guide_experience_assignment_details",
        ["assignment_id"],
    )
    op.create_index(
        "ix_guide_experience_assignment_details_guide_user_id",
        "guide_experience_assignment_details",
        ["guide_user_id"],
    )

    op.create_table(
        "guide_assignment_change_requests",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("assignment_id", sa.Integer(), nullable=False),
        sa.Column("guide_user_id", sa.Integer(), nullable=False),
        sa.Column("previous_values", sa.JSON(), nullable=False),
        sa.Column("proposed_values", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column(
            "submitted_at", sa.DateTime(timezone=True), server_default=sa.func.now()
        ),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decided_by_user_id", sa.Integer(), nullable=True),
        sa.Column("decided_by_role", sa.String(), nullable=True),
        sa.Column("decision_notes", sa.Text(), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now()
        ),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["assignment_id"], ["host_experience_guides.id"]),
        sa.ForeignKeyConstraint(["guide_user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_guide_assignment_change_requests_id",
        "guide_assignment_change_requests",
        ["id"],
    )
    op.create_index(
        "ix_guide_assignment_change_requests_assignment_id",
        "guide_assignment_change_requests",
        ["assignment_id"],
    )
    op.create_index(
        "ix_guide_assignment_change_requests_guide_user_id",
        "guide_assignment_change_requests",
        ["guide_user_id"],
    )
    op.create_index(
        "ix_guide_assignment_change_requests_status",
        "guide_assignment_change_requests",
        ["status"],
    )

    op.create_table(
        "workflow_audit_logs",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("entity_type", sa.String(), nullable=False),
        sa.Column("entity_id", sa.Integer(), nullable=False),
        sa.Column("action", sa.String(), nullable=False),
        sa.Column("actor_user_id", sa.Integer(), nullable=True),
        sa.Column("actor_role", sa.String(), nullable=True),
        sa.Column("details", sa.JSON(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now()
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_workflow_audit_logs_id", "workflow_audit_logs", ["id"])
    op.create_index(
        "ix_workflow_audit_logs_entity_type", "workflow_audit_logs", ["entity_type"]
    )
    op.create_index(
        "ix_workflow_audit_logs_entity_id", "workflow_audit_logs", ["entity_id"]
    )
    op.create_index("ix_workflow_audit_logs_action", "workflow_audit_logs", ["action"])


def downgrade() -> None:
    op.drop_index("ix_workflow_audit_logs_action", table_name="workflow_audit_logs")
    op.drop_index("ix_workflow_audit_logs_entity_id", table_name="workflow_audit_logs")
    op.drop_index(
        "ix_workflow_audit_logs_entity_type", table_name="workflow_audit_logs"
    )
    op.drop_index("ix_workflow_audit_logs_id", table_name="workflow_audit_logs")
    op.drop_table("workflow_audit_logs")

    op.drop_index(
        "ix_guide_assignment_change_requests_status",
        table_name="guide_assignment_change_requests",
    )
    op.drop_index(
        "ix_guide_assignment_change_requests_guide_user_id",
        table_name="guide_assignment_change_requests",
    )
    op.drop_index(
        "ix_guide_assignment_change_requests_assignment_id",
        table_name="guide_assignment_change_requests",
    )
    op.drop_index(
        "ix_guide_assignment_change_requests_id",
        table_name="guide_assignment_change_requests",
    )
    op.drop_table("guide_assignment_change_requests")

    op.drop_index(
        "ix_guide_experience_assignment_details_guide_user_id",
        table_name="guide_experience_assignment_details",
    )
    op.drop_index(
        "ix_guide_experience_assignment_details_assignment_id",
        table_name="guide_experience_assignment_details",
    )
    op.drop_index(
        "ix_guide_experience_assignment_details_id",
        table_name="guide_experience_assignment_details",
    )
    op.drop_table("guide_experience_assignment_details")
