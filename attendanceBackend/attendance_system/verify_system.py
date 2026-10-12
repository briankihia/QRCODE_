import os
import django
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "attendance_system.settings")
django.setup()

from rest_framework.test import APIClient
from api.models import User, LectureSession, AttendanceRecord
from django.contrib.auth import get_user_model

# Clean up
User.objects.all().delete()
LectureSession.objects.all().delete()

# Create Users
lecturer = User.objects.create_user(username='prof_x', password='password', role='LECTURER')
student = User.objects.create_user(username='logan', password='password', role='STUDENT', primary_device_id='device_123')

print("Users created.")

# Client
client = APIClient()

# 1. Start Session (Lecturer)
client.force_authenticate(user=lecturer)
response = client.post('/api/sessions/start/', {
    'course_code': 'CS101',
    'latitude': 40.7128,
    'longitude': -74.0060
})
print(f"Start Session: {response.status_code}")
if response.status_code != 201:
    print(response.data)
    exit(1)
session_id = response.data['id']

# 2. Handshake Scan (Lecturer scans Student)
# Student is nearby (same location)
response = client.post('/api/verify/scan/', {
    'student_id': student.id,
    'session_id': session_id,
    'student_latitude': 40.7128,
    'student_longitude': -74.0060
})
print(f"Handshake Scan (Nearby): {response.status_code}")
if response.status_code != 200:
    print(response.data)
    exit(1)

# Verify AttendanceRecord created and lecturer_scanned=True
record = AttendanceRecord.objects.get(student=student, session_id=session_id)
print(f"Record Created: {record}, Scanned: {record.lecturer_scanned}")

# 3. Biometric Verification (Student)
client.force_authenticate(user=student)
# Case A: Wrong Device
response = client.post('/api/verify/biometric/', {
    'session_id': session_id,
    'device_id': 'device_999' # Wrong device
})
print(f"Biometric (Wrong Device): {response.status_code}, Status: {response.data.get('status')}")

# Case B: Correct Device
response = client.post('/api/verify/biometric/', {
    'session_id': session_id,
    'device_id': 'device_123'
})
print(f"Biometric (Correct Device): {response.status_code}, Status: {response.data.get('status')}")

record.refresh_from_db()
print(f"Final Verification State: {record.biometric_verified}")
