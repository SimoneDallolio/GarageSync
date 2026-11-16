"""Servizio centralizzato per la composizione e l'invio di email transazionali via Brevo HTTP API (con fallback SMTP)."""

import html
import json
import logging
import smtplib
import ssl
import urllib.error
import urllib.request
from datetime import datetime
from email.message import EmailMessage

from sqlalchemy import select

from app.core.config import settings
from app.db.session import SessionLocal
from app.models.domain import GroupMember, User, Vehicle

logger = logging.getLogger("garagesync.email")

BREVO_API_URL = "https://api.brevo.com/v3/smtp/email"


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
    <div style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 14px 24px; text-align: center; font-size: 12px; color: #94a3b8;">
      Questa è un'email generata automaticamente da GarageSync.
    </div>
  </div>
</body>
</html>"""

    return subject, plain_text, html_content


def send_email_brevo_api(
    recipients: list[str],
    subject: str,
    html_content: str,
) -> bool:
    """Invia un'email a uno o più destinatari tramite le API HTTP di Brevo (POST https://api.brevo.com/v3/smtp/email)."""
    if not settings.BREVO_API_KEY:
        logger.warning("BREVO_API_KEY non configurata nel file .env: invio via Brevo saltato.")
        return False

    sender_email = settings.EMAILS_FROM_EMAIL or settings.SMTP_USER
    if not sender_email:
        logger.warning("Nessun indirizzo mittente configurato (EMAILS_FROM_EMAIL o SMTP_USER): invio via Brevo saltato.")
        return False

    sender_name = settings.EMAILS_FROM_NAME or "GarageSync Notifications"

    payload = {
        "sender": {
            "name": sender_name,
            "email": sender_email,
        },
        "to": [{"email": r} for r in recipients],
        "subject": subject,
        "htmlContent": html_content,
    }

    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        BREVO_API_URL,
        data=data,
        headers={
            "api-key": settings.BREVO_API_KEY,
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=15) as response:
            status_code = response.getcode()
            response_body = response.read().decode("utf-8").strip()
            logger.info(
                "Email inviata con successo tramite Brevo API (HTTP %s): %s | Destinatari: %s",
                status_code,
                response_body,
                recipients,
            )
            return True
    except urllib.error.HTTPError as exc:
        err_msg = (exc.read().decode("utf-8") if exc.fp else str(exc)).strip()
        logger.exception(
            "Errore invio email Brevo API (HTTP %s): %s",
            exc.code,
            err_msg,
        )
        return False
    except Exception as exc:
        logger.exception("Errore di connessione o timeout verso Brevo API: %s", exc)
        return False


def _send_email_smtp_fallback(
    recipients: list[str],
    subject: str,
    plain_text: str,
    html_content: str,
    vehicle_name: str,
) -> int:
    """Invio tramite SMTP di fallback se Brevo API non è configurata o fallisce."""
    if not settings.SMTP_HOST:
        logger.warning("Né Brevo API né SMTP_HOST sono configurati: notifica email saltata.")
        return 0

    sender_email = settings.EMAILS_FROM_EMAIL or settings.SMTP_USER
    if not sender_email:
        logger.warning("SMTP_HOST è configurato ma manca il mittente (EMAILS_FROM_EMAIL o SMTP_USER): invio SMTP saltato.")
        return 0

    if not settings.SMTP_USER or not settings.SMTP_PASSWORD:
        logger.warning(
            "Credenziali SMTP incomplete (SMTP_USER=%s, SMTP_PASSWORD=%s): tentativo invio senza autenticazione.",
            bool(settings.SMTP_USER),
            bool(settings.SMTP_PASSWORD),
        )

    sender_name = settings.EMAILS_FROM_NAME or "GarageSync Notifications"
    from_header = f"{sender_name} <{sender_email}>"

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = from_header
    msg["To"] = from_header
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

        if settings.SMTP_USER and settings.SMTP_PASSWORD:
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)

        server.sendmail(sender_email, recipients, msg.as_string())
        server.quit()
        logger.info(
            "Notifica inviata con successo tramite fallback SMTP in BCC a: %s",
            recipients,
        )
        return len(recipients)
    except Exception as smtp_err:
        logger.exception(
            "Errore durante l'invio SMTP per '%s' verso %s: %s",
            vehicle_name,
            recipients,
            smtp_err,
        )
        return 0


def send_booking_notification_email_smtp(
    recipients: list[str],
    vehicle_name: str,
    license_plate: str = "",
    user_name: str = "",
    start_time: datetime | None = None,
    end_time: datetime | None = None,
    notes: str | None = None,
) -> int:
    """Invia la notifica di nuova prenotazione via Brevo HTTP API (con fallback su SMTP).

    I destinatari vengono validati e filtrati. In caso di errore o assenza di BREVO_API_KEY,
    utilizza il fallback SMTP preservando la resilienza del servizio.
    """
    valid_recipients = list(set([r.strip() for r in recipients if r and "@" in r]))
    if not valid_recipients:
        logger.warning(
            "Nessun destinatario valido per la notifica della prenotazione di '%s' (ricevuti: %s): invio saltato.",
            vehicle_name,
            recipients,
        )
        return 0

    subject, plain_text, html_content = build_booking_notification_content(
        vehicle_name=vehicle_name,
        license_plate=license_plate,
        user_name=user_name,
        start_time=start_time or datetime.now(),
        end_time=end_time or datetime.now(),
        notes=notes,
    )

    # 1. Tentativo con Brevo API (HTTP HTTPS 443)
    if settings.BREVO_API_KEY:
        try:
            success = send_email_brevo_api(
                recipients=valid_recipients,
                subject=subject,
                html_content=html_content,
            )
            if success:
                logger.info("Notifica email inviata con successo a: %s", valid_recipients)
                return len(valid_recipients)
            logger.warning("Invio con Brevo API non riuscito: tentativo con server SMTP di fallback...")
        except Exception as exc:
            logger.exception("Errore imprevisto durante l'invio con Brevo API: %s", exc)

    # 2. Fallback SMTP
    try:
        sent_count = _send_email_smtp_fallback(
            recipients=valid_recipients,
            subject=subject,
            plain_text=plain_text,
            html_content=html_content,
            vehicle_name=vehicle_name,
        )
        if sent_count > 0:
            logger.info("Notifica email inviata con successo a: %s", valid_recipients)
        return sent_count
    except Exception as exc:
        logger.exception("Errore imprevisto durante il fallback SMTP: %s", exc)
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
