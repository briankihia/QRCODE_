#!/usr/bin/env bash
# Exit on error
set -o errexit

# Navigate to the inner project directory where requirements.txt and manage.py are located
cd attendance_system

# Install dependencies
pip install -r requirements.txt

# Collect static files
python manage.py collectstatic --no-input

# Run migrations
python manage.py migrate
