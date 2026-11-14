"""add_can_create_groups_to_users

Revision ID: e1f2a3b4c5d6
Revises: d9e5f3c2b1a0
Create Date: 2026-11-14 10:45:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = 'e1f2a3b4c5d6'
down_revision: Union[str, None] = 'd9e5f3c2b1a0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    user_columns = [col["name"] for col in inspector.get_columns("users")]

    if "can_create_groups" not in user_columns:
        op.add_column(
            "users",
            sa.Column(
                "can_create_groups",
                sa.Boolean(),
                nullable=False,
                server_default=sa.text("true"),
            ),
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    user_columns = [col["name"] for col in inspector.get_columns("users")]

    if "can_create_groups" in user_columns:
        op.drop_column("users", "can_create_groups")
