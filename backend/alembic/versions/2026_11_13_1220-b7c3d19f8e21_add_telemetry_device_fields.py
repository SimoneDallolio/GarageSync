"""add_telemetry_device_fields_to_vehicles

Revision ID: b7c3d19f8e21
Revises: a671d622653b
Create Date: 2026-11-13 12:20:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = 'b7c3d19f8e21'
down_revision: Union[str, None] = 'a671d622653b'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_columns = {col["name"] for col in inspector.get_columns("vehicles")}
    existing_indexes = {idx["name"] for idx in inspector.get_indexes("vehicles")}

    if "device_uid" not in existing_columns:
        op.add_column('vehicles', sa.Column('device_uid', sa.String(length=100), nullable=True))

    if "device_api_key" not in existing_columns:
        op.add_column('vehicles', sa.Column('device_api_key', sa.String(length=100), nullable=True))

    index_name = op.f('ix_vehicles_device_uid')
    if index_name not in existing_indexes and 'ix_vehicles_device_uid' not in existing_indexes:
        op.create_index(index_name, 'vehicles', ['device_uid'], unique=True)


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_columns = {col["name"] for col in inspector.get_columns("vehicles")}
    existing_indexes = {idx["name"] for idx in inspector.get_indexes("vehicles")}

    index_name = op.f('ix_vehicles_device_uid')
    if index_name in existing_indexes or 'ix_vehicles_device_uid' in existing_indexes:
        op.drop_index(index_name, table_name='vehicles')

    if "device_api_key" in existing_columns:
        op.drop_column('vehicles', 'device_api_key')

    if "device_uid" in existing_columns:
        op.drop_column('vehicles', 'device_uid')
