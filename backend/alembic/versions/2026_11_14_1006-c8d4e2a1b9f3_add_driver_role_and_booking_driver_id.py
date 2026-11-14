"""add_driver_role_and_booking_driver_id

Revision ID: c8d4e2a1b9f3
Revises: b7c3d19f8e21
Create Date: 2026-11-14 10:06:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = 'c8d4e2a1b9f3'
down_revision: Union[str, None] = 'b7c3d19f8e21'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()

    # 1. Aggiunge il valore 'DRIVER' all'enum PostgreSQL group_role se non già presente
    # In PostgreSQL, ALTER TYPE ... ADD VALUE non può essere eseguito all'interno di un blocco di transazione normale
    # se non con commit precedente o controllo.
    try:
        bind.execute(sa.text("ALTER TYPE group_role ADD VALUE IF NOT EXISTS 'DRIVER';"))
    except Exception:
        # Se già presente o DB SQLite/altro tipo
        pass

    # 2. Aggiunge la colonna driver_id a bookings se assente
    inspector = sa.inspect(bind)
    existing_columns = {col["name"] for col in inspector.get_columns("bookings")}
    existing_indexes = {idx["name"] for idx in inspector.get_indexes("bookings")}

    if "driver_id" not in existing_columns:
        op.add_column(
            'bookings',
            sa.Column('driver_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        )
        # Popola le prenotazioni pregresse impostando driver_id = user_id
        bind.execute(sa.text("UPDATE bookings SET driver_id = user_id WHERE driver_id IS NULL;"))

    index_name = op.f('ix_bookings_driver_id')
    if index_name not in existing_indexes and 'ix_bookings_driver_id' not in existing_indexes:
        op.create_index(index_name, 'bookings', ['driver_id'], unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_columns = {col["name"] for col in inspector.get_columns("bookings")}
    existing_indexes = {idx["name"] for idx in inspector.get_indexes("bookings")}

    index_name = op.f('ix_bookings_driver_id')
    if index_name in existing_indexes or 'ix_bookings_driver_id' in existing_indexes:
        op.drop_index(index_name, table_name='bookings')

    if "driver_id" in existing_columns:
        op.drop_column('bookings', 'driver_id')
