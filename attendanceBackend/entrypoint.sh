#!/bin/sh

# Navigate to the directory containing manage.py
cd attendance_system

echo "Applying database migrations..."
python manage.py migrate --noinput

echo "Collecting static assets..."
python manage.py collectstatic --noinput --clear || true

echo "Starting Daphne server on port $PORT..."
daphne -b 0.0.0.0 -p ${PORT:-8000} attendance_system.asgi:application
