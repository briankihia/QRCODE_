#!/bin/sh

# Navigate to the directory containing manage.py
cd attendance_system

echo "Applying database migrations..."
python manage.py migrate --noinput

echo "Starting Daphne server on port $PORT..."
# Using the command from your description
daphne -b 0.0.0.0 -p ${PORT:-8000} attendance_system.asgi:application
