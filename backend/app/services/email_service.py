"""Servizio centralizzato per la composizione e l'invio di email tramite SMTP standard in copia nascosta (BCC)."""

import html
import logging
import smtplib
import ssl
from datetime import datetime
from email.message import EmailMessage

from app.core.config import settings

logger = logging.getLogger("garagesync.email")


def _format_datetime(dt: datetime) -> str:
    """Formatta la data e l'ora in una stringa leggibile in italiano."""
    return dt.strftime("%d/%m/%Y alle %H:%M")


def build_booking_notification_message_bcc(
    vehicle_name: str,
    license_plate: str,
    user_name: str,
    start_time: datetime,
    end_time: datetime,
    notes: str | None = None,
) -> EmailMessage:
    """Costruisce un EmailMessage multipart (Plain Text + HTML) inviato con destinatario To mittente."""
    start_str = _format_datetime(start_time)
    end_str = _format_datetime(end_time)
    subject = f"[GarageSync] Nuova Prenotazione: {vehicle_name} ({start_str})"

    msg = EmailMessage()
    msg["Subject"] = subject
    from_name = settings.EMAILS_FROM_NAME or "GarageSync Notifications"
    from_header = f"{from_name} <{settings.EMAILS_FROM_EMAIL}>"
    msg["From"] = from_header
    # Impostando To al mittente, gli effettivi destinatari (BCC) non vedono gli altri indirizzi
    # ed eventuali risposte o report di bounce non vengono inoltrati agli utenti
    msg["To"] = from_header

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
GarageSync - Gestione condivisa veicoli
"""

    notes_html = (
        f"<p style='margin: 4px 0;'><strong>Note:</strong> {html.escape(notes)}</p>"
        if notes
        else "<p style='margin: 4px 0; color: #64748b;'><em>Nessuna nota aggiuntiva</em></p>"
    )

    html_content = f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>{html.escape(subject)}</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b;">
  <div style="max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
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

    msg.set_content(plain_text)
    msg.add_alternative(html_content, subtype="html")
    return msg


def send_booking_notification_email_smtp(
    recipients: list[str],
    vehicle_name: str,
    license_plate: str,
    user_name: str,
    start_time: datetime,
    end_time: datetime,
    notes: str | None = None,
) -> int:
    """Invia la notifica di prenotazione ai membri in copia nascosta (BCC) tramite server SMTP.

    I destinatari vengono passati all'envelope SMTP (sendmail) mentre l'header To
    rimane intestato al mittente per preservare la privacy e prevenire mail di errore a catena.
    Restituisce il numero di destinatari per cui la trasmissione è riuscita.
    """
    # Rimuove email duplicate, vuote o sintatticamente non valide
    valid_recipients = list(set([r.strip() for r in recipients if r and "@" in r]))
    if not valid_recipients:
        logger.info("Nessun destinatario valido per la notifica della prenotazione di %s.", vehicle_name)
        return 0

    if not settings.SMTP_HOST:
        logger.warning(
            "SMTP_HOST non configurato nel file .env: notifica email per %s saltata.",
            vehicle_name,
        )
        return 0

    host = settings.SMTP_HOST
    port = settings.SMTP_PORT
    user = settings.SMTP_USER
    password = settings.SMTP_PASSWORD
    use_tls = settings.SMTP_TLS
    use_ssl = settings.SMTP_SSL
    from_email = settings.EMAILS_FROM_EMAIL

    try:
        msg = build_booking_notification_message_bcc(
            vehicle_name=vehicle_name,
            license_plate=license_plate,
            user_name=user_name,
            start_time=start_time,
            end_time=end_time,
            notes=notes,
        )

        context = ssl.create_default_context()

        if use_ssl:
            server = smtplib.SMTP_SSL(host, port, context=context, timeout=15)
        else:
            server = smtplib.SMTP(host, port, timeout=15)
            server.ehlo()
            if use_tls:
                server.starttls(context=context)
                server.ehlo()

        if user and password:
            server.login(user, password)

        # L'invio con server.send_message(..., to_addrs=valid_recipients)
        # o server.sendmail(from_email, valid_recipients, msg.as_string())
        # recapita ai valid_recipients in BCC senza esporli negli header MIME
        server.sendmail(from_email, valid_recipients, msg.as_string())
        server.quit()

        logger.info(
            "Notifica prenotazione inviata con successo via SMTP in BCC a %d destinatari per il veicolo %s.",
            len(valid_recipients),
            vehicle_name,
        )
        return len(valid_recipients)

    except Exception as smtp_err:
        logger.error(
            "Errore durante l'invio SMTP in BCC per '%s' verso %s: %s",
            vehicle_name,
            valid_recipients,
            str(smtp_err),
        )
        return 0
