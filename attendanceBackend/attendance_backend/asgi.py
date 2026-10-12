"""
ASGI config for attendance_backend project.

It exposes the ASGI callable as a module-level variable named ``application``.

For more information on this file, see
https://docs.djangoproject.com/en/5.2/howto/deployment/asgi/
"""

import os

import sys

# Add the inner project directory to sys.path so we can import 'api' and 'attendance_system'
current_path = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.append(os.path.join(current_path, 'attendance_system'))

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'attendance_system.settings')
# Import from the inner project
from attendance_system.asgi import application
