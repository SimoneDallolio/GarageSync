"""Servizio centralizzato per la composizione e l'invio di email transazionali via Google SMTP (smtp.gmail.com)."""

import html
import logging
import smtplib
import ssl
from datetime import datetime
from email.message import EmailMessage

from sqlalchemy import select

from app.core.config import settings
from app.db.session import SessionLocal
from app.models.domain import GroupMember, User, Vehicle

logger = logging.getLogger("garagesync.email")


def _format_datetime(dt: datetime) -> str:
    """Formatta la data e l'ora in una stringa leggibile in italiano."""
    return dt.strftime("%d/%m/%Y alle %H:%M")


def build_booking_notification_content(
    vehicle_name: str,
    license_plate: str,
    user_name: str,
    start_time: datetime,
    end_time: datetime,
    notes: str | None = None,
) -> tuple[str, str, str]:
    """Costruisce Subject, Plain Text e HTML per la notifica di nuova prenotazione."""
    start_str = _format_datetime(start_time)
    end_str = _format_datetime(end_time)
    subject = f"[GarageSync] Nuova Prenotazione: {vehicle_name} ({start_str})"

    notes_text = f"• Note: {notes}" if notes else "• Note: Nessuna nota inserita"
    plain_text = f"""Ciao,

È stata inserita una nuova prenotazione per un veicolo del tuo gruppo su GarageSync:

• Veicolo: {vehicle_name}
• Targa: {license_plate}
• Prenotato da: {user_name}
• Inizio turno: {start_str}
• Fine turno: {end_str}
{notes_text}

Puoi visualizzare il calendario aggiornato e i dettagli accedendo al portale GarageSync.

---
Questo messaggio è generato automaticamente dal sistema GarageSync e non è abilitato alla ricezione di risposte. Per comunicazioni o assistenza contatta l'amministratore del gruppo.
"""

    notes_html = (
        f'<p style="margin: 4px 0;"><strong>Note:</strong> {html.escape(notes)}</p>'
        if notes
        else ""
    )

    html_content = f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>{html.escape(subject)}</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b;">
  <div style="max-width: 560px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
    <div style="background-color: #0f172a; padding: 20px 24px;">
      <h1 style="color: #ffffff; margin: 0; font-size: 18px; font-weight: 700; letter-spacing: -0.02em;">GarageSync</h1>
      <p style="color: #94a3b8; margin: 4px 0 0 0; font-size: 13px;">Notifica Nuova Prenotazione</p>
    </div>
    <div style="padding: 24px;">
      <p style="margin-top: 0; font-size: 15px; line-height: 1.5;">
        Ciao, un membro del tuo gruppo ha appena registrato un turno di utilizzo per un veicolo.
      </p>

      <div style="background-color: #f1f5f9; border-radius: 12px; padding: 16px; margin: 20px 0; font-size: 14px; line-height: 1.6;">
        <p style="margin: 4px 0;"><strong>Veicolo:</strong> {html.escape(vehicle_name)} (<span style="font-family: monospace;">{html.escape(license_plate)}</span>)</p>
        <p style="margin: 4px 0;"><strong>Prenotato da:</strong> {html.escape(user_name)}</p>
        <p style="margin: 4px 0;"><strong>Inizio:</strong> {html.escape(start_str)}</p>
        <p style="margin: 4px 0;"><strong>Fine:</strong> {html.escape(end_str)}</p>
        {notes_html}
      </div>

      <p style="font-size: 13px; color: #64748b; line-height: 1.5; margin-bottom: 0;">
        Accedi a GarageSync per visualizzare la disponibilità completa sulla mappa e sul calendario.
      </p>
    </div>
    <div style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 14px 24px; text-align: center; font-size: 12px; color: #94a3b8; line-height: 1.5;">
      Questo messaggio è generato automaticamente dal sistema GarageSync e non è abilitato alla ricezione di risposte.<br>
      Per informazioni o supporto rivolgiti all'amministratore del gruppo.
    </div>
  </div>
</body>
</html>"""

    return subject, plain_text, html_content


def send_booking_notification_email_smtp(
    recipients: list[str],
    vehicle_name: str,
    license_plate: str = "",
    user_name: str = "",
    start_time: datetime | None = None,
    end_time: datetime | None = None,
    notes: str | None = None,
) -> int:
    """Invia la notifica di nuova prenotazione via Google SMTP (smtp.gmail.com).

    Utilizza autenticazione STARTTLS su porta 587 con l'account garagesync.app@gmail.com.
    """
    valid_recipients = list(set([r.strip() for r in recipients if r and "@" in r]))
    if not valid_recipients:
        logger.warning(
            "Nessun destinatario valido per la notifica della prenotazione di '%s' (ricevuti: %s): invio saltato.",
            vehicle_name,
            recipients,
        )
        return 0

    if not settings.SMTP_HOST:
        logger.warning("SMTP_HOST non configurato: notifica email saltata.")
        return 0

    sender_email = settings.SMTP_FROM_EMAIL or settings.SMTP_USER
    if not sender_email:
        logger.warning("Nessun indirizzo mittente SMTP configurato (SMTP_FROM_EMAIL o SMTP_USER): invio saltato.")
        return 0

    if not settings.SMTP_USER or not settings.SMTP_PASSWORD:
        logger.warning(
            "Credenziali SMTP incomplete (SMTP_USER=%s, SMTP_PASSWORD impostata=%s): invio non possibile su Gmail.",
            settings.SMTP_USER,
            bool(settings.SMTP_PASSWORD),
        )
        return 0

    sender_name = settings.SMTP_FROM_NAME or "GarageSync Notifications"
    from_header = f"{sender_name} <{sender_email}>"
    reply_to_header = settings.SMTP_REPLY_TO or "noreply@garagesync.app"

    subject, plain_text, html_content = build_booking_notification_content(
        vehicle_name=vehicle_name,
        license_plate=license_plate,
        user_name=user_name,
        start_time=start_time or datetime.now(),
        end_time=end_time or datetime.now(),
        notes=notes,
    )

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = from_header
    msg["To"] = from_header
    msg["Reply-To"] = reply_to_header
    msg.set_content(plain_text)
    msg.add_alternative(html_content, subtype="html")

    try:
        context = ssl.create_default_context()
        if settings.SMTP_SSL:
            server = smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, context=context, timeout=15)
        else:
            server = smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15)
            server.ehlo()
            if settings.SMTP_TLS:
                server.starttls(context=context)
                server.ehlo()

        server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.sendmail(sender_email, valid_recipients, msg.as_string())
        server.quit()

        logger.info(
            "Notifica email inviata con successo tramite Gmail SMTP a %d destinatari: %s",
            len(valid_recipients),
            valid_recipients,
        )
        return len(valid_recipients)
    except Exception as smtp_err:
        logger.exception(
            "Errore durante l'invio SMTP per '%s' verso %s: %s",
            vehicle_name,
            valid_recipients,
            smtp_err,
        )
        return 0


def notify_group_members_on_booking(
    group_id: int,
    creator_user_id: int,
    vehicle_id: int,
    start_time: datetime,
    end_time: datetime,
) -> None:
    """BackgroundTask sicuro con sessione database indipendente SessionLocal().

    Recupera i dati aggiornati del veicolo e filtra i membri del gruppo destinatari
    aprendo e chiudendo una sessione DB dedicata per non interferire con la richiesta HTTP originaria.
    """
    db = SessionLocal()
    try:
        # Recupera dati aggiornati del veicolo
        vehicle = db.scalar(select(Vehicle).where(Vehicle.id == vehicle_id))
        if not vehicle:
            logger.warning(
                "BackgroundTask notifica: veicolo con id=%s non trovato nel DB: invio saltato.",
                vehicle_id,
            )
            return

        creator = db.scalar(select(User).where(User.id == creator_user_id))
        user_name = creator.full_name if creator else "Un membro del gruppo"

        # Interroga i membri del gruppo verificando le condizioni di notifica
        stmt = (
            select(User.id, User.email, User.email_notifications_enabled, GroupMember.notify_on_booking)
            .join(GroupMember, GroupMember.user_id == User.id)
            .where(GroupMember.group_id == group_id)
        )
        members = db.execute(stmt).all()

        recipients: list[str] = []
        for uid, email, email_enabled, group_notify in members:
            if uid == creator_user_id:
                # Esclusione intenzionale del creatore
                continue
            if not email_enabled:
                logger.warning(
                    "Utente %s (id=%s) ha disabilitato le notifiche email globali: notifica saltata per questo utente.",
                    email,
                    uid,
                )
                continue
            if group_notify is False:
                logger.warning(
                    "Utente %s (id=%s) ha disabilitato le notifiche per il gruppo %s: notifica saltata per questo utente.",
                    email,
                    uid,
                    group_id,
                )
                continue
            if email and "@" in email:
                recipients.append(email.strip())

        if not recipients:
            logger.warning(
                "Nessun destinatario idoneo trovato per il gruppo %s (escluso il creatore id=%s): notifica non inviata.",
                group_id,
                creator_user_id,
            )
            return

        logger.info(
            "Esecuzione notifica email in background per %d destinatari nel gruppo %s | vehicle_id=%s",
            len(recipients),
            group_id,
            vehicle_id,
        )

        send_booking_notification_email_smtp(
            recipients=recipients,
            vehicle_name=f"{vehicle.brand} {vehicle.model}",
            license_plate=vehicle.license_plate,
            user_name=user_name,
            start_time=start_time,
            end_time=end_time,
            notes=vehicle.notes,
        )
    except Exception as exc:
        logger.exception("Errore imprevisto durante l'elaborazione del task di notifica email: %s", exc)
    finally:
        db.close()
