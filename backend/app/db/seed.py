"""Script di seed per popolare il database con dati di test iniziali."""

import logging
import sys
from datetime import datetime

from sqlalchemy import select

from app.core.security import hash_password
from app.db.init_db import init_db
from app.db.session import SessionLocal
from app.models.domain import Group, GroupMember, GroupRole, User, Vehicle

logger = logging.getLogger("garagesync.seed")


def seed_data() -> None:
    """Popola il database con dati di prova se non sono già presenti."""
    init_db()

    db = SessionLocal()
    try:
        # 1. Verifica/Crea utente di test
        test_email = "test@garagesync.com"
        existing_user = db.scalar(select(User).where(User.email == test_email))

        if existing_user is None:
            user = User(
                email=test_email,
                full_name="Simone Test",
                hashed_password=hash_password("password123"),
                created_at=datetime.utcnow(),
            )
            db.add(user)
            db.commit()
            db.refresh(user)
            logger.info("Utente di test creato: %s (password: password123)", test_email)
        else:
            user = existing_user
            logger.info("Utente di test già esistente: %s", test_email)

        # 2. Verifica/Crea gruppo di prova
        invite_code = "SYNC2026"
        group = db.scalar(select(Group).where(Group.invite_code == invite_code))
        if group is None:
            group = Group(
                name="GarageSync Team",
                invite_code=invite_code,
                created_at=datetime.utcnow(),
            )
            db.add(group)
            db.commit()
            db.refresh(group)

            membership = GroupMember(
                user_id=user.id,
                group_id=group.id,
                role=GroupRole.ADMIN,
                can_add_vehicle=True,
                can_remove_vehicle=True,
                notify_on_booking=True,
                joined_at=datetime.utcnow(),
            )
            db.add(membership)
            db.commit()
            logger.info("Gruppo di prova creato: %s (codice: %s)", group.name, invite_code)
        else:
            logger.info("Gruppo di prova già esistente: %s", group.name)

        # 3. Verifica/Crea veicoli di test
        plate_personal = "GS001AA"
        if not db.scalar(select(Vehicle).where(Vehicle.license_plate == plate_personal)):
            v_personal = Vehicle(
                brand="Fiat",
                model="500e",
                license_plate=plate_personal,
                vehicle_type="auto",
                notes="Veicolo personale elettrico per spostamenti urbani.",
                owner_id=user.id,
                latitude=44.6471,
                longitude=10.9252,
                location_name="Modena Centro",
                location_updated_at=datetime.utcnow(),
            )
            db.add(v_personal)
            logger.info("Veicolo personale creato: %s %s (%s)", v_personal.brand, v_personal.model, plate_personal)

        plate_group = "GS002BB"
        if not db.scalar(select(Vehicle).where(Vehicle.license_plate == plate_group)):
            v_group = Vehicle(
                brand="Ford",
                model="Transit Custom",
                license_plate=plate_group,
                vehicle_type="furgone",
                notes="Furgone condiviso del gruppo GarageSync Team per trasporto carichi.",
                owner_id=user.id,
                group_id=group.id,
                latitude=44.6305,
                longitude=10.9412,
                location_name="Campus Universitario Modena",
                location_updated_at=datetime.utcnow(),
            )
            db.add(v_group)
            logger.info("Veicolo di gruppo creato: %s %s (%s)", v_group.brand, v_group.model, plate_group)

        plate_bike = "GS003CC"
        if not db.scalar(select(Vehicle).where(Vehicle.license_plate == plate_bike)):
            v_bike = Vehicle(
                brand="Piaggio",
                model="Liberty 125",
                license_plate=plate_bike,
                vehicle_type="biciclo",
                notes="Scooter agile per spostamenti rapidi e commissioni.",
                owner_id=user.id,
                group_id=group.id,
                latitude=44.6420,
                longitude=10.9300,
                location_name="Stazione FS Modena",
                location_updated_at=datetime.utcnow(),
            )
            db.add(v_bike)
            logger.info("Biciclo di gruppo creato: %s %s (%s)", v_bike.brand, v_bike.model, plate_bike)

        db.commit()
        logger.info("Operazione di seeding completata con successo.")
    except Exception as exc:
        db.rollback()
        logger.exception("Errore durante il seeding dei dati: %s", exc)
        raise
    finally:
        db.close()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, stream=sys.stdout)
    seed_data()
