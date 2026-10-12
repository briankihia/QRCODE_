
import os
import django
import json

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'attendance_system.settings')
django.setup()

from django.test import Client

client = Client()

# 1. Login
login_url = '/api/auth/login/'
print(f"Testing POST {login_url}")
response = client.post(login_url, {'username': 'testuser', 'password': 'password123'}, content_type='application/json')
print(f"Status: {response.status_code}")
if response.status_code != 200:
    print(f"Error: {response.content}")
    exit(1)

data = response.json()
access_token = data.get('access')
if not access_token:
    print("No access token returned!")
    exit(1)

print(f"Got access token: {access_token[:10]}...")

# 2. Get Profile
profile_url = '/api/auth/profile/'
print(f"Testing GET {profile_url}")
# Pass token in Authorization header
auth_headers = {'HTTP_AUTHORIZATION': f'Bearer {access_token}'}
response = client.get(profile_url, **auth_headers)
print(f"Status: {response.status_code}")
if response.status_code == 200:
    print(f"Profile: {response.json()}")
else:
    print(f"Error: {response.content}")
