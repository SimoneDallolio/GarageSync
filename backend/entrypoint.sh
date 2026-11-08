#!/bin/sh
set -e

echo "Attesa disponibilità database PostgreSQL..."
python -c "
import sys, time, psycopg2
from app.core.config import settings

url = settings.DATABASE_URL
for _ in range(30):
    try:
        conn = psycopg2.connect(url)
        conn.close()
        sys.exit(0)
    except Exception:
        time.sleep(1)
sys.exit(1)
"

echo "Esecuzione migrazioni database Alembic..."
alembic upgrade head

echo "Avvio Uvicorn server..."
exec uvicorn main:app --host 0.0.0.0 --port 8000 --reload