
import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'attendance_system.settings')
django.setup()

from django.contrib.auth import get_user_model
User = get_user_model()

username = 'testuser'
password = 'password123'
email = 'test@example.com'

if not User.objects.filter(username=username).exists():
    User.objects.create_user(username=username, email=email, password=password, role='STUDENT')
    print(f"User {username} created.")
else:
    print(f"User {username} already exists.")
