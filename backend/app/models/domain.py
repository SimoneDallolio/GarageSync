"""Modelli SQLAlchemy e relazioni del dominio GarageSync."""

import enum

from sqlalchemy import Boolean, Column, DateTime, Enum, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import relationship

from app.db.session import Base
from app.utils.datetime import utc_now


class GroupRole(str, enum.Enum):
    """Ruoli disponibili per un membro di un gruppo."""

    ADMIN = "ADMIN"
    MEMBER = "MEMBER"
    DRIVER = "DRIVER"


class GroupMember(Base):
    """Associazione utente-gruppo, con ruolo e permessi granulari."""

    __tablename__ = "group_members"

    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    group_id = Column(Integer, ForeignKey("groups.id", ondelete="CASCADE"), primary_key=True)
    role = Column(Enum(GroupRole, name="group_role"), default=GroupRole.MEMBER, nullable=False)
    can_add_vehicle = Column(Boolean, default=False, nullable=False)
    can_remove_vehicle = Column(Boolean, default=False, nullable=False)
    
    notify_on_booking = Column(Boolean, default=True) # PRESPOSIZIONE FUTURA: Preferenze per notifiche via Email/API

    joined_at = Column(DateTime, default=utc_now, nullable=False)

    user = relationship("User", back_populates="group_associations")
    group = relationship("Group", back_populates="member_associations")


class User(Base):
    """Utente registrato nella piattaforma."""

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(255), nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)
    google_tokens = Column(Text, nullable=True)  # JSON serializzato dei token OAuth2, includendo access_token, refresh_token e scopes
    google_access_token = Column(Text, nullable=True) # Token di accesso OAuth2 per Google Calendar
    google_refresh_token = Column(Text, nullable=True) # Token di refresh OAuth2 per Google Calendar
    email_notifications_enabled = Column(Boolean, default=True, nullable=False)
    can_create_groups = Column(Boolean, default=True, nullable=False)

    personal_vehicles = relationship("Vehicle", back_populates="owner")
    group_associations = relationship(
        "GroupMember", back_populates="user", cascade="all, delete-orphan"
    )
    bookings = relationship(
        "Booking",
        back_populates="user",
        cascade="all, delete-orphan",
        foreign_keys="[Booking.user_id]",
    )
    assigned_bookings = relationship(
        "Booking",
        back_populates="driver",
        foreign_keys="[Booking.driver_id]",
    )


class Group(Base):
    """Gruppo collaborativo identificato da un codice di invito univoco."""

    __tablename__ = "groups"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    invite_code = Column(String(64), unique=True, index=True, nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    member_associations = relationship(
        "GroupMember", back_populates="group", cascade="all, delete-orphan"
    )
    vehicles = relationship("Vehicle", back_populates="group", cascade="all, delete-orphan")


class Vehicle(Base):
    """Veicolo personale oppure condiviso con un gruppo."""

    __tablename__ = "vehicles"

    id = Column(Integer, primary_key=True, index=True)
    brand = Column(String(100), nullable=False)
    model = Column(String(120), nullable=False)
    license_plate = Column(String(20), unique=True, index=True, nullable=False)
    vehicle_type = Column(String(20), default="auto", nullable=False)
    notes = Column(Text, nullable=True)
    fuel_type = Column(String(50), nullable=True)
    next_revision_date = Column(DateTime, nullable=True)
    tire_type = Column(String(50), nullable=True)
    permissions = Column(JSON, nullable=True)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    group_id = Column(Integer, ForeignKey("groups.id", ondelete="CASCADE"), nullable=True)
    # Posizione opzionale, pronta per la visualizzazione su OpenStreetMap.
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    location_name = Column(String(255), nullable=True)
    location_updated_at = Column(DateTime, nullable=True)

    # Dispositivo GPS / Telemetria
    device_uid = Column(String(100), unique=True, index=True, nullable=True)
    device_api_key = Column(String(100), nullable=True)

    owner = relationship("User", back_populates="personal_vehicles")
    group = relationship("Group", back_populates="vehicles")
    bookings = relationship("Booking", back_populates="vehicle", cascade="all, delete-orphan")


class Booking(Base):
    """Intervallo di prenotazione di un veicolo da parte di un utente."""

    __tablename__ = "bookings"

    id = Column(Integer, primary_key=True, index=True)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    driver_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    start_time = Column(DateTime, nullable=False)
    end_time = Column(DateTime, nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)
    google_event_id = Column(String(255), nullable=True, index=True)

    vehicle = relationship("Vehicle", back_populates="bookings")
    user = relationship("User", back_populates="bookings", foreign_keys=[user_id])
    driver = relationship("User", back_populates="assigned_bookings", foreign_keys=[driver_id])
