#!/usr/bin/env python3
"""Simulatore GPS per veicoli GarageSync.

Invia periodicamente (ogni 5 secondi) le coordinate GPS lungo un percorso realistico
verso l'endpoint POST /api/v1/telemetry di GarageSync, utilizzando autenticazione X-Device-Key.
Supporta pausa/ripresa da riga di comando (INVIO per alternare lo stato).
"""

import argparse
import json
import math
import select
import sys
import time
import urllib.error
import urllib.request

# Percorso circolare/ad anello attorno a Modena (centro storico, viali e tangenziale)
WAYPOINTS = [
    (44.6471, 10.9252),  # Piazza Grande / Duomo di Modena
    (44.6485, 10.9298),  # Corso Martiri della Libertà
    (44.6521, 10.9345),  # Largo Garibaldi
    (44.6558, 10.9320),  # Viale Caduti in Guerra
    (44.6582, 10.9265),  # Stazione FS di Modena
    (44.6545, 10.9180),  # Parco Novi Sad / Foro Boario
    (44.6492, 10.9125),  # Viale Berengario
    (44.6430, 10.9155),  # Piazzale Risorgimento
    (44.6415, 10.9210),  # Viale delle Rimembranze
    (44.6440, 10.9250),  # Rientro verso il centro
]


def interpolate_points(points: list[tuple[float, float]], steps_between: int = 4) -> list[tuple[float, float]]:
    """Genera una traiettoria fluida con punti intermedi tra i waypoint."""
    route: list[tuple[float, float]] = []
    num_points = len(points)
    for i in range(num_points):
        lat1, lon1 = points[i]
        lat2, lon2 = points[(i + 1) % num_points]
        for step in range(steps_between):
            ratio = step / float(steps_between)
            curr_lat = lat1 + (lat2 - lat1) * ratio
            curr_lon = lon1 + (lon2 - lon1) * ratio
            route.append((round(curr_lat, 6), round(curr_lon, 6)))
    return route


def is_enter_pressed() -> bool:
    """Verifica non bloccante per pressione tasto su stdin (supporta Windows e POSIX)."""
    if sys.platform == "win32":
        import msvcrt
        if msvcrt.kbhit():
            ch = msvcrt.getch()
            # In caso di tasti speciali o INVIO (\r / \n) o spazio
            if ch in (b"\r", b"\n", b" "):
                return True
        return False
    else:
        ready, _, _ = select.select([sys.stdin], [], [], 0)
        if ready:
            sys.stdin.readline()
            return True
        return False


def send_telemetry(base_url: str, device_uid: str, api_key: str, lat: float, lon: float) -> tuple[bool, str]:
    """Invia le coordinate all'endpoint HTTP di GarageSync."""
    url = f"{base_url.rstrip('/')}/telemetry"
    if not url.startswith("http://") and not url.startswith("https://"):
        url = f"http://{url}"

    payload = {
        "device_uid": device_uid,
        "latitude": lat,
        "longitude": lon,
    }
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={
            "Content-Type": "application/json",
            "X-Device-Key": api_key,
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=10) as response:
            status = response.getcode()
            body = response.read().decode("utf-8")
            return (True, f"{status} OK: {body}")
    except urllib.error.HTTPError as exc:
        err_msg = exc.read().decode("utf-8") if exc.fp else str(exc)
        return (False, f"HTTP {exc.code}: {err_msg}")
    except Exception as exc:
        return (False, f"Errore di connessione: {exc}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Simulatore GPS per veicoli GarageSync.")
    parser.add_argument(
        "--device-uid",
        "-d",
        required=True,
        help="ID univoco del dispositivo registrato nel veicolo (es. TRACKER-KIA-01)",
    )
    parser.add_argument(
        "--api-key",
        "-k",
        required=True,
        help="Chiave API segreta del dispositivo (device_api_key generata da GarageSync)",
    )
    parser.add_argument(
        "--url",
        "-u",
        default="http://localhost:8000/api/v1",
        help="URL base dell'API di GarageSync (default: http://localhost:8000/api/v1)",
    )
    parser.add_argument(
        "--interval",
        "-i",
        type=float,
        default=5.0,
        help="Intervallo di trasmissione in secondi (default: 5.0)",
    )

    args = parser.parse_args()

    route = interpolate_points(WAYPOINTS, steps_between=5)
    total_steps = len(route)
    index = 0
    paused = False

    print("=" * 65)
    print(" 🚗 GarageSync GPS Simulator")
    print(f" • Dispositivo:   {args.device_uid}")
    print(f" • Endpoint:      {args.url}/telemetry")
    print(f" • Intervallo:    {args.interval} secondi")
    print(f" • Waypoint rotta: {total_steps} tappe (Modena Centro/Viali)")
    print(" • Premi INVIO o SPAZIO per mettere in PAUSA o RIPRENDERE")
    print(" • Premi Ctrl+C per uscire")
    print("=" * 65)

    try:
        while True:
            # Controllo input utente non bloccante per toggle pausa
            if is_enter_pressed():
                paused = not paused
                status_str = "⏸️ IN PAUSA" if paused else "▶️ ATTIVO (Ripresa trasmissione)"
                print(f"\n[INFO] Simulazione {status_str} (premi INVIO per alternare)...\n")

            if not paused:
                lat, lon = route[index]
                timestamp_str = time.strftime("%H:%M:%S")
                success, response_msg = send_telemetry(args.url, args.device_uid, args.api_key, lat, lon)

                icon = "📡 [TRASMESSO]" if success else "❌ [ERRORE]"
                print(f"[{timestamp_str}] {icon} Step {index + 1}/{total_steps} -> lat: {lat:.6f}, lon: {lon:.6f} | Risposta: {response_msg}")

                index = (index + 1) % total_steps

            # Attesa a piccoli step da 0.2s per rilevare tempestivamente il toggle pausa da tastiera
            elapsed = 0.0
            step_sleep = 0.2
            while elapsed < args.interval:
                time.sleep(step_sleep)
                elapsed += step_sleep
                if is_enter_pressed():
                    paused = not paused
                    status_str = "⏸️ IN PAUSA" if paused else "▶️ ATTIVO (Ripresa trasmissione)"
                    print(f"\n[INFO] Simulazione {status_str} (premi INVIO per alternare)...\n")
                    break

    except KeyboardInterrupt:
        print("\n[INFO] Simulatore GPS interrotto dall'utente. Arrivederci!")
        sys.exit(0)


if __name__ == "__main__":
    main()

#py simulator/gps_simulator.py --device-uid TRACKER-KIA-01 --api-key vzUYMrIZZ7Fz6f9ORjWG6ORRx-OA7U-N