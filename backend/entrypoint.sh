#!/bin/sh
set -e #interrompe lo script se un comando fallisce

echo "Attesa disponibilità database PostgreSQL..."
python -c "
import sys, time, psycopg2
from app.core.config import settings

url = settings.DATABASE_URL
for _ in range(30):  # 30 tentativi di connessione al database
    try:
        conn = psycopg2.connect(url) #apre e chiude la connessione al db per veficiare che sia pronto
        conn.close()
        sys.exit(0)
    except Exception:
        time.sleep(1)
sys.exit(1)
"

echo "Esecuzione migrazioni database Alembic..."
alembic upgrade head #applica migrazioni pending al db 

echo "Avvio Uvicorn server..."
exec uvicorn main:app --host 0.0.0.0 --port 8000 --reload #shell sostiuita a un processo uvicorn 