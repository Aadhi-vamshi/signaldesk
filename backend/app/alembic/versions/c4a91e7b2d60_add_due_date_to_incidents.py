"""add due date to incidents

Revision ID: c4a91e7b2d60
Revises: b63d5abe4ffb
"""

import sqlalchemy as sa
from alembic import op

revision = "c4a91e7b2d60"
down_revision = "b63d5abe4ffb"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "incident",
        sa.Column("due_date", sa.Date(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("incident", "due_date")
