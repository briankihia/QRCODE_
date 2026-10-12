from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient
from rest_framework import status
from .models import User, LectureSession, AttendanceRecord
import json
import numpy as np
import cv2
import base64
from unittest.mock import patch, MagicMock

# Mock face_recognition to avoid needing the actual library/models for tests
# We are testing the API logic, not the library itself.
class FaceRecognitionTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        
        # Create Student
        self.student = User.objects.create_user(
            username='student1', password='password123', role='STUDENT'
        )
        self.client.force_authenticate(user=self.student)
        
        self.register_url = reverse('face_register')
        self.verify_url = reverse('face_verify')
        
        # Create Dummy Image (1x1 pixel black image)
        img = np.zeros((100, 100, 3), dtype=np.uint8)
        _, buffer = cv2.imencode('.jpg', img)
        self.dummy_image_b64 = base64.b64encode(buffer).decode('utf-8')
        
        # Create Session
        self.lecturer = User.objects.create_user(username='lecturer', role='LECTURER')
        self.session = LectureSession.objects.create(lecturer=self.lecturer, course_code='CS101')

    @patch('api.views.face_recognition')
    def test_face_register_success(self, mock_fr):
        # Mock encoding return
        mock_fr.face_encodings.return_value = [np.array([0.1]*128)]
        
        data = {'image': self.dummy_image_b64}
        response = self.client.post(self.register_url, data)
        
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        # Reload student to check field
        self.student.refresh_from_db()
        self.assertTrue(len(self.student.face_encoding) > 0)

    @patch('api.views.face_recognition')
    def test_face_register_no_face(self, mock_fr):
        # Mock no face detected
        mock_fr.face_locations.return_value = []
        mock_fr.face_encodings.return_value = []
        
        data = {'image': self.dummy_image_b64}
        response = self.client.post(self.register_url, data)
        
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    @patch('api.views.face_recognition')
    def test_face_verify_success(self, mock_fr):
        # 1. Register face first (manually in DB)
        self.student.face_encoding = [0.1]*128
        self.student.save()
        
        # 2. Setup Attendance Record (as if scanned by lecturer)
        AttendanceRecord.objects.create(
            student=self.student, session=self.session, lecturer_scanned=True, biometric_verified=False
        )
        
        # 3. Mock verification match
        mock_fr.face_encodings.return_value = [np.array([0.1]*128)]
        # compare_faces returns a list of booleans
        mock_fr.compare_faces.return_value = [True]
        
        data = {
            'session_id': self.session.id,
            'image': self.dummy_image_b64
        }
        response = self.client.post(self.verify_url, data)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['status'], 'VERIFIED')
        
        # Check DB
        record = AttendanceRecord.objects.get(student=self.student, session=self.session)
        self.assertTrue(record.biometric_verified)

    @patch('api.views.face_recognition')
    def test_face_verify_fail_no_match(self, mock_fr):
         # 1. Register face
        self.student.face_encoding = [0.1]*128
        self.student.save()
        
        # 2. Setup Record
        AttendanceRecord.objects.create(
            student=self.student, session=self.session, lecturer_scanned=True
        )
        
        # 3. Mock mismatch
        mock_fr.face_encodings.return_value = [np.array([0.9]*128)]
        mock_fr.compare_faces.return_value = [False]
        
        data = {
            'session_id': self.session.id,
            'image': self.dummy_image_b64
        }
        response = self.client.post(self.verify_url, data)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
