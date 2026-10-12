from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient
from rest_framework import status
from .models import User, LectureSession, AttendanceRecord
from .services import generate_qr_payload
import json
import datetime
from cryptography.fernet import Fernet
from django.conf import settings

class LecturerLogicTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        
        # Create Lecturer
        self.lecturer = User.objects.create_user(
            username='lecturer1', password='password123', role='LECTURER'
        )
        
        # Create Student
        self.student = User.objects.create_user(
            username='student1', password='password123', role='STUDENT'
        )
        
        # URLs
        self.start_url = reverse('start_session')
        self.end_url = reverse('end_session')
        self.scan_url = reverse('attendance_scan')
        
    def test_start_and_end_session(self):
        self.client.force_authenticate(user=self.lecturer)
        
        # Start Session
        data = {
            'course_code': 'CS101',
            'latitude': 10.000000,
            'longitude': 20.000000
        }
        response = self.client.post(self.start_url, data)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        session_id = response.data['id']
        
        # Check session exists and is active
        session = LectureSession.objects.get(id=session_id)
        self.assertTrue(session.is_active)
        self.assertEqual(float(session.latitude), 10.0)
        
        # End Session
        data_end = {'session_id': session_id}
        response = self.client.post(self.end_url, data_end)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        session.refresh_from_db()
        self.assertFalse(session.is_active)

    def test_qr_verification_success(self):
        # 1. Start Session at specific location
        session = LectureSession.objects.create(
            lecturer=self.lecturer, course_code='CS102',
            latitude=1.2921, longitude=36.8219 # Nairobi
        )
        
        # 2. Generate Valid QR Payload (Student)
        payload = generate_qr_payload(self.student)
        
        # 3. Lecturer Verify (Within 50m)
        self.client.force_authenticate(user=self.lecturer)
        data = {
            'payload': payload,
            'session_id': session.id,
            'lecturer_latitude': 1.2921, # Same spot
            'lecturer_longitude': 36.8219
        }
        
        response = self.client.post(self.scan_url, data)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("Scan successful", response.data['message'])
        self.assertEqual(response.data['student']['registration_number'], self.student.username)
        
        # Check record created
        record = AttendanceRecord.objects.get(student=self.student, session=session)
        self.assertTrue(record.lecturer_scanned)

    def test_qr_verification_distance_fail(self):
        # Session at Location A
        session = LectureSession.objects.create(
            lecturer=self.lecturer, course_code='CS103',
            latitude=0.0, longitude=0.0
        )
        
        # Lecturer at Location B (Far away)
        # 1 degree lat is ~111km
        self.client.force_authenticate(user=self.lecturer)
        payload = generate_qr_payload(self.student)
        
        data = {
            'payload': payload,
            'session_id': session.id,
            'lecturer_latitude': 1.0, 
            'lecturer_longitude': 0.0
        }
        
        response = self.client.post(self.scan_url, data)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("too far", response.data['error'])

    def test_stats_view(self):
        session = LectureSession.objects.create(
            lecturer=self.lecturer, course_code='CS104'
        )
        # Create records
        # Student 1: scanned only
        AttendanceRecord.objects.create(student=self.student, session=session, lecturer_scanned=True, biometric_verified=False)
        
        self.client.force_authenticate(user=self.lecturer)
        url = reverse('session_stats', args=[session.id])
        response = self.client.get(url)
        
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data['scanned_pending']), 1)
        self.assertEqual(len(response.data['fully_verified']), 0)
