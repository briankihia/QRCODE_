from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient
from rest_framework import status
from .models import User, LectureSession, AttendanceRecord

class SessionHistoryTests(TestCase):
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
        
        # Create Sessions
        self.session1 = LectureSession.objects.create(
            lecturer=self.lecturer, course_code='CS101', course_name='Intro to CS',
            venue='Hall A'
        )
        self.session2 = LectureSession.objects.create(
            lecturer=self.lecturer, course_code='CS102', course_name='Data Structures',
            venue='Hall B'
        )
        
        # Create Attendance
        AttendanceRecord.objects.create(
            student=self.student, session=self.session1, 
            lecturer_scanned=True, biometric_verified=True
        )
        
        self.list_url = reverse('lecturer_sessions')
        self.detail_url = reverse('lecturer_session_details', args=[self.session1.id])
        
    def test_list_sessions(self):
        self.client.force_authenticate(user=self.lecturer)
        response = self.client.get(self.list_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 2)
        # Check ordering (newest first)
        self.assertEqual(response.data[0]['id'], self.session2.id)
        
    def test_session_detail(self):
        self.client.force_authenticate(user=self.lecturer)
        response = self.client.get(self.detail_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['course_name'], 'Intro to CS')
        self.assertEqual(len(response.data['attendance_records']), 1)
        self.assertEqual(response.data['attendance_records'][0]['student_username'], 'student1')
        self.assertTrue(response.data['attendance_records'][0]['biometric_verified'])

    def test_only_lecturer_can_access(self):
        self.client.force_authenticate(user=self.student)
        response = self.client.get(self.list_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        
    def test_cannot_access_other_lecturer_session(self):
        other_lecturer = User.objects.create_user(username='other', role='LECTURER')
        self.client.force_authenticate(user=other_lecturer)
        response = self.client.get(self.detail_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
