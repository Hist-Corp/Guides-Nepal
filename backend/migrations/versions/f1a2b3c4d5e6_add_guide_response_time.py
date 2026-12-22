"""add_guide_response_time

Add a nullable ``response_time`` column to the catalog ``guides`` table.
The guide edits it in the live preview of their public profile.

Revision ID: f1a2b3c4d5e6
Revises: d2e3f4a5b6c7
Create Date: 2026-12-17
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "f1a2b3c4d5e6"
down_revision: Union[str, Sequence[str], None] = "d2e3f4a5b6c7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("guides", sa.Column("response_time", sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column("guides", "response_time")
