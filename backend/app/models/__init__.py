"""Modelli ORM di GarageSync.

Esporta esplicitamente i modelli di dominio registrati su Base.metadata.
"""

from app.models.domain import Base, Booking, Group, GroupMember, GroupRole, User, Vehicle

__all__ = [ # lista esplicita dei modelli ORM esportati per evitare importazioni non intenzionali
    "Base",
    "User",
    "Group",
    "GroupMember",
    "GroupRole",
    "Vehicle",
    "Booking",
]
