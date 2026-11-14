"""remove_viewer_from_group_role_enum

Revision ID: d9e5f3c2b1a0
Revises: c8d4e2a1b9f3
Create Date: 2026-11-14 10:20:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = 'd9e5f3c2b1a0'
down_revision: Union[str, None] = 'c8d4e2a1b9f3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()

    # 1. Se esistono record con role = 'VIEWER', li converte preventivamente in 'MEMBER'
    bind.execute(sa.text("UPDATE group_members SET role = 'MEMBER' WHERE role::text = 'VIEWER';"))

    # 2. In PostgreSQL, per rimuovere un valore da un enum nativo è necessario ricreare il tipo
    # Creiamo un tipo provvisorio group_role_new con i soli valori ammessi: ADMIN, MEMBER, DRIVER
    try:
        bind.execute(sa.text("CREATE TYPE group_role_new AS ENUM ('ADMIN', 'MEMBER', 'DRIVER');"))
        # Rimuove il default prima del cast
        bind.execute(sa.text("ALTER TABLE group_members ALTER COLUMN role DROP DEFAULT;"))
        # Converte la colonna role al nuovo tipo
        bind.execute(sa.text("ALTER TABLE group_members ALTER COLUMN role TYPE group_role_new USING role::text::group_role_new;"))
        # Elimina il vecchio tipo group_role
        bind.execute(sa.text("DROP TYPE group_role;"))
        # Rinomina group_role_new in group_role
        bind.execute(sa.text("ALTER TYPE group_role_new RENAME TO group_role;"))
        # Ripristina il default
        bind.execute(sa.text("ALTER TABLE group_members ALTER COLUMN role SET DEFAULT 'MEMBER'::group_role;"))
    except Exception as exc:
        # Se siamo in ambiente non-postgres o il tipo è già stato aggiornato
        pass


def downgrade() -> None:
    bind = op.get_bind()
    try:
        bind.execute(sa.text("CREATE TYPE group_role_old AS ENUM ('ADMIN', 'MEMBER', 'DRIVER', 'VIEWER');"))
        bind.execute(sa.text("ALTER TABLE group_members ALTER COLUMN role DROP DEFAULT;"))
        bind.execute(sa.text("ALTER TABLE group_members ALTER COLUMN role TYPE group_role_old USING role::text::group_role_old;"))
        bind.execute(sa.text("DROP TYPE group_role;"))
        bind.execute(sa.text("ALTER TYPE group_role_old RENAME TO group_role;"))
        bind.execute(sa.text("ALTER TABLE group_members ALTER COLUMN role SET DEFAULT 'MEMBER'::group_role;"))
    except Exception:
        pass
