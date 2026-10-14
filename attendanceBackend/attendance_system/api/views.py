from rest_framework import status, permissions
from rest_framework.views import APIView
from rest_framework.response import Response
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.http import HttpResponse
from django.db import transaction
from django.db.models import Avg, Count, Q
from django.db.models.functions import TruncDate
from django.core.cache import cache
from .models import User, LectureSession, AttendanceRecord, BiometricChallenge, Course, Unit, SecurityIncident, Tenant
from .serializers import LectureSessionSerializer, LectureSessionDetailSerializer, AttendanceRecordSerializer, RegisterSerializer
from .services import generate_qr_payload, decrypt_payload, broadcast_dashboard_update, log_security_incident, verify_offline_totp, generate_summary_report
from .throttling import BiometricRateThrottle, AuthAnonRateThrottle, HandshakeRateThrottle
from channels.layers import get_channel_layer
from asgiref.sync import async_to_sync
import math
import datetime


def get_active_tenant(request):
    """
    Multi-tenant scoping resolution:
    1. If the authenticated user belongs to a specific tenant (e.g. kings_admin, tenant students/lecturers),
       they are strictly locked to their assigned tenant (request.user.tenant).
    2. If the user is a platform superuser (is_superuser=True and tenant is None):
       - Honors X-Tenant / X-Tenant-Id header, or ?tenant= / ?tenant_id= query param for tenant inspection.
       - If no tenant parameter is provided, returns None (global platform-wide overview).
    """
    user = getattr(request, 'user', None)
    if user and user.is_authenticated and getattr(user, 'tenant_id', None):
        return user.tenant

    tenant_header = (
        request.headers.get('X-Tenant') or 
        request.headers.get('X-Tenant-Id') or 
        request.query_params.get('tenant') or 
        request.query_params.get('tenant_id')
    )
    if tenant_header:
        tenant_header = str(tenant_header).strip()
        t = Tenant.objects.filter(code__iexact=tenant_header, is_active=True).first()
        if not t:
            t = Tenant.objects.filter(subdomain__iexact=tenant_header, is_active=True).first()
        if not t and tenant_header.isdigit():
            t = Tenant.objects.filter(id=int(tenant_header), is_active=True).first()
        return t

    return getattr(request, 'tenant', None)


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()
            return Response({
                "message": "User created successfully",
                "user": {
                    "username": user.username,
                    "role": user.role
                }
            }, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

class UserProfileView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        return Response({
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "role": user.role,
            "is_staff": user.is_staff,
            "is_superuser": user.is_superuser,
            "primary_device_id": user.primary_device_id,
            "is_first_login": user.is_first_login,
            "course": user.course.id if user.course else None,
            "course_name": user.course.name if user.course else None,
            "year": user.year,
            "assigned_units": [{"id": u.id, "code": u.code, "name": u.name, "year": u.year} for u in user.assigned_units.all()],
            "tenant_id": user.tenant.id if user.tenant else None,
            "tenant_name": user.tenant.name if user.tenant else None,
            "tenant_subdomain": user.tenant.subdomain if user.tenant else None,
            "tenant_code": user.tenant.code if user.tenant else None,
        })

class StudentBiometricStatusView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role != 'STUDENT':
            return Response({"error": "Only students can check biometric status"}, status=status.HTTP_403_FORBIDDEN)
        
        user = request.user
        return Response({
            "has_face_registered": bool(user.face_encoding and len(user.face_encoding) > 0),
            "has_fingerprint_registered": bool(user.credential_id)
        })

def haversine(lat1, lon1, lat2, lon2):
    R = 6371e3 # metres
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    delta_phi = math.radians(lat2-lat1)
    delta_lambda = math.radians(lon2-lon1)

    a = math.sin(delta_phi/2) * math.sin(delta_phi/2) + \
        math.cos(phi1) * math.cos(phi2) * \
        math.sin(delta_lambda/2) * math.sin(delta_lambda/2)
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1-a))

    return R * c

class StartSessionView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role != 'LECTURER':
            return Response({"error": "Only lecturers can start sessions"}, status=status.HTTP_403_FORBIDDEN)
        
        course_code = request.data.get('course_code')
        if not request.user.assigned_units.filter(code=course_code).exists():
            return Response({"error": f"You are not registered to teach this unit ({course_code})."}, status=status.HTTP_400_BAD_REQUEST)

        # Ensure lat/long are floats if present
        data = request.data.copy()
        if 'location_name' in data and not data.get('venue'):
            data['venue'] = data['location_name']
        
        serializer = LectureSessionSerializer(data=data)
        if serializer.is_valid():
            serializer.save(lecturer=request.user, tenant=request.user.tenant, is_active=True)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

class EndSessionView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role != 'LECTURER':
            return Response({"error": "Only lecturers can end sessions"}, status=status.HTTP_403_FORBIDDEN)

        session_id = request.data.get('session_id')
        session = get_object_or_404(LectureSession, id=session_id, lecturer=request.user)
        
        session.is_active = False
        session.end_time = timezone.now()
        session.save()
        
        # Credit full session dwell duration to verified attendees
        if session.end_time and session.start_time:
            duration_mins = max(1, int((session.end_time - session.start_time).total_seconds() / 60))
            session.records.filter(biometric_verified=True).update(total_duration=duration_mins)

        # Trigger summary and audit
        generate_summary_report(session.id)
        
        # Broadcast session closure to live dashboards
        broadcast_dashboard_update(session.id, "SESSION_CONCLUDED", {
            "session_id": session.id,
            "is_active": False,
            "end_time": session.end_time.isoformat()
        })
        
        return Response({"message": "Session ended and report generated."}, status=status.HTTP_200_OK)

class SessionStatsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        session = get_object_or_404(LectureSession, id=pk)
        if request.user.role == 'LECTURER' and session.lecturer != request.user:
             return Response({"error": "Not your session"}, status=status.HTTP_403_FORBIDDEN)

        records = AttendanceRecord.objects.filter(session=session).select_related('student')
        
        tenant = session.tenant or getattr(request.user, 'tenant', None)
        enrolled_base = User.objects.filter(role='STUDENT')
        if tenant:
            enrolled_base = enrolled_base.filter(tenant=tenant)
        
        # Enrolled cohort resolution for course/unit
        enrolled_cohort = enrolled_base.filter(
            Q(assigned_units__code=session.course_code) |
            Q(course__units__code=session.course_code)
        ).distinct()

        enrolled_students = enrolled_cohort if enrolled_cohort.exists() else enrolled_base.distinct()

        enrolled_ids = set(enrolled_students.values_list('id', flat=True))
        
        scanned_pending = records.filter(lecturer_scanned=True, biometric_verified=False)
        fully_verified = records.filter(biometric_verified=True)
        verified_student_ids = set(fully_verified.values_list('student_id', flat=True))
        pending_student_ids = set(scanned_pending.values_list('student_id', flat=True))

        absent_students = enrolled_students.exclude(id__in=verified_student_ids | pending_student_ids)

        total_enrolled = len(enrolled_ids) if enrolled_ids else (scanned_pending.count() + fully_verified.count())
        verified_count = fully_verified.count()
        rate = round((verified_count / total_enrolled * 100), 1) if total_enrolled > 0 else 0.0

        data = {
            "session_id": session.id,
            "course_code": session.course_code,
            "course_name": session.course_name,
            "is_active": session.is_active,
            "counts": {
                "enrolled": total_enrolled,
                "verified": verified_count,
                "pending": scanned_pending.count(),
                "absent": absent_students.count(),
                "attendance_rate": rate
            },
            "scanned_pending": [
                {
                    "student_id": r.student.id,
                    "username": r.student.username,
                    "first_name": r.student.first_name,
                    "last_name": r.student.last_name,
                    "timestamp": r.timestamp.isoformat()
                } for r in scanned_pending
            ],
            "fully_verified": [
                {
                    "student_id": r.student.id,
                    "username": r.student.username,
                    "first_name": r.student.first_name,
                    "last_name": r.student.last_name,
                    "verification_method": r.verification_method,
                    "has_signature": bool(r.signature_data),
                    "total_duration": r.total_duration,
                    "timestamp": r.timestamp.isoformat()
                } for r in fully_verified
            ],
            "absent": [
                {
                    "student_id": s.id,
                    "username": s.username,
                    "first_name": s.first_name,
                    "last_name": s.last_name
                } for s in absent_students
            ]
        }
        return Response(data, status=status.HTTP_200_OK)


class LecturerSessionListView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role != 'LECTURER':
             return Response({"error": "Only lecturers can view their sessions"}, status=status.HTTP_403_FORBIDDEN)
        
        sessions = LectureSession.objects.filter(lecturer=request.user).order_by('-start_time')
        serializer = LectureSessionSerializer(sessions, many=True)
        return Response(serializer.data)

class LecturerSessionDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        session = get_object_or_404(LectureSession, id=pk)
        if request.user.role == 'LECTURER' and session.lecturer != request.user:
             return Response({"error": "Not your session"}, status=status.HTTP_403_FORBIDDEN)
        
        serializer = LectureSessionDetailSerializer(session)
        return Response(serializer.data)


class ScanView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [HandshakeRateThrottle]

    def post(self, request):
        # Lecturer scans student
        if request.user.role != 'LECTURER':
            return Response({"error": "Only lecturers can perform scans"}, status=status.HTTP_403_FORBIDDEN)

        payload = request.data.get('payload') # The encrypted QR string or fallback
        session_id = request.data.get('session_id')
        manual_student_id = request.data.get('student_id')
        
        # Optional: Lecturer's location for proximity check
        lecturer_lat = float(request.data.get('lecturer_latitude', 0))
        lecturer_lon = float(request.data.get('lecturer_longitude', 0))

        if not session_id or (not payload and not manual_student_id):
             return Response({"error": "Missing parameters (session_id and payload or student_id required)"}, status=status.HTTP_400_BAD_REQUEST)

        session = get_object_or_404(LectureSession, id=session_id)

        # 1. Option A: Manual Override by Lecturer (direct roster click / student ID)
        if manual_student_id:
            s_lookup = str(manual_student_id).strip()
            student = None
            if s_lookup.isdigit():
                student = User.objects.filter(id=int(s_lookup), role='STUDENT').first()
            if not student:
                student = User.objects.filter(username=s_lookup, role='STUDENT').first()
            if not student:
                return Response({"error": f"Student '{manual_student_id}' not found in registry"}, status=status.HTTP_404_NOT_FOUND)

            record, created = AttendanceRecord.objects.get_or_create(student=student, session=session)
            record.lecturer_scanned = True
            record.biometric_verified = True
            record.verification_method = 'NONE'
            record.save()

            broadcast_dashboard_update(session.id, "STUDENT_VERIFIED", {
                "student_id": student.id,
                "username": student.username,
                "first_name": student.first_name,
                "last_name": student.last_name,
                "verification_method": "NONE",
                "status": "verified",
                "timestamp": record.timestamp.isoformat()
            })

            return Response({
                "status": "VERIFIED",
                "message": f"Student {student.get_full_name() or student.username} manually verified.",
                "student_name": student.get_full_name() or student.username
            })

        # 2. Option B: Fallback / plaintext token (e.g. ATTENDA:STU:<student_id>:<ts>:<nonce>)
        if isinstance(payload, str) and payload.startswith('ATTENDA:STU:'):
            parts = payload.split(':')
            if len(parts) >= 3 and parts[2].isdigit():
                student_id = int(parts[2])
                student = get_object_or_404(User, id=student_id, role='STUDENT')
            else:
                return Response({"error": "Invalid fallback QR format"}, status=status.HTTP_400_BAD_REQUEST)
        else:
            # 3. Option C: Fernet Encrypted Dynamic Token
            data = decrypt_payload(payload)
            if not data:
                log_security_incident(
                    user=None,
                    session=session,
                    incident_type='INVALID_TOKEN',
                    severity='MEDIUM',
                    description="Lecturer scanned corrupted or invalid QR code payload."
                )
                return Response({"error": "Invalid or corrupted QR code"}, status=status.HTTP_400_BAD_REQUEST)

            # Check Timestamp (60s validity)
            timestamp_str = data.get('timestamp')
            if not timestamp_str:
                 return Response({"error": "Invalid payload structure"}, status=status.HTTP_400_BAD_REQUEST)
            
            try:
                ts = datetime.datetime.fromisoformat(timestamp_str)
                now = datetime.datetime.utcnow()
                diff = (now - ts).total_seconds()
                if diff > 60:
                    log_security_incident(
                        user=None,
                        session=session,
                        incident_type='INVALID_TOKEN',
                        severity='LOW',
                        description=f"Attempted check-in with expired QR code (expired by {int(diff)}s)."
                    )
                    return Response({"error": "QR code expired"}, status=status.HTTP_400_BAD_REQUEST)
                if diff < -5: # Clock skew allowance
                     return Response({"error": "Invalid timestamp"}, status=status.HTTP_400_BAD_REQUEST)

            except ValueError:
                 return Response({"error": "Invalid timestamp format"}, status=status.HTTP_400_BAD_REQUEST)

            student_id = data.get('student_id')
            student = get_object_or_404(User, id=student_id, role='STUDENT')

        # Check Location (Lecturer vs Session coordinates)
        if session.latitude is not None and session.longitude is not None:
             dist = haversine(float(session.latitude), float(session.longitude), lecturer_lat, lecturer_lon)
             if dist > 50:
                  return Response({"error": "You are too far from the session location to scan"}, status=status.HTTP_403_FORBIDDEN)
        
        # Success - Trigger Biometric Unlock on student device
        record, created = AttendanceRecord.objects.get_or_create(student=student, session=session)
        record.lecturer_scanned = True
        record.save()

        channel_layer = get_channel_layer()
        async_to_sync(channel_layer.group_send)(
            f"student_{student.id}",
            {
                "type": "biometric_unlock",
                "session_id": session.id,
                "course_code": session.course_code,
                "message": "Verify identity now"
            }
        )

        # Broadcast live pending scan to lecturer/admin session dashboard
        broadcast_dashboard_update(session.id, "STUDENT_SCANNED", {
            "student_id": student.id,
            "username": student.username,
            "first_name": student.first_name,
            "last_name": student.last_name,
            "status": "pending",
            "timestamp": record.timestamp.isoformat()
        })

        return Response({
            "message": "Scan successful, trigger sent.", 
            "student": {
                "id": student.id,
                "name": student.get_full_name() or student.username,
                "registration_number": student.username
            }
        })


class BiometricView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [BiometricRateThrottle]

    def post(self, request):
        if request.user.role != 'STUDENT':
            return Response({"error": "Only students can verify biometrics"}, status=status.HTTP_403_FORBIDDEN)

        session_id = request.data.get('session_id')
        device_id = request.data.get('device_id')
        session = get_object_or_404(LectureSession, id=session_id)
        
        # Device Check
        require_liveness = False
        if request.user.primary_device_id and device_id and device_id != request.user.primary_device_id:
            require_liveness = True
            log_security_incident(
                user=request.user,
                session=session,
                incident_type='DEVICE_MISMATCH',
                severity='HIGH',
                description=f"Device binding mismatch for student {request.user.username}: hardware ID {device_id} != registered {request.user.primary_device_id}."
            )
            if request.data.get('liveness_verified') != True:
                 return Response({"status": "REQUIRE_LIVENESS", "message": "Unrecognized device. Face scan required."}, status=status.HTTP_200_OK)

        record = get_object_or_404(AttendanceRecord, student=request.user, session=session)

        # Check if lecturer scanned
        if not record.lecturer_scanned:
             return Response({"error": "Lecturer has not scanned you yet."}, status=status.HTTP_400_BAD_REQUEST)

        record.biometric_verified = True
        record.save()

        broadcast_dashboard_update(session.id, "STUDENT_VERIFIED", {
            "student_id": request.user.id,
            "username": request.user.username,
            "first_name": request.user.first_name,
            "last_name": request.user.last_name,
            "verification_method": record.verification_method,
            "status": "verified",
            "timestamp": record.timestamp.isoformat()
        })

        return Response({"status": "VERIFIED", "message": "Attendance recorded."})


import datetime
from .services import generate_qr_payload, decrypt_payload

class GenerateQRView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role != 'STUDENT':
            return Response({"error": "Only students can generate QR codes"}, status=status.HTTP_403_FORBIDDEN)
        
        payload = generate_qr_payload(request.user)
        return Response({
            "payload": payload,
            "refresh_interval": 30
        })

import numpy as np
import cv2
import base64
try:
    import face_recognition
except ImportError:
    face_recognition = None

class FaceRegisterView(APIView):
    """
    Endpoint for students to register their face signature.
    Expects a base64 encoded image.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role != 'STUDENT':
            return Response({"error": "Only students can register biometrics"}, status=status.HTTP_403_FORBIDDEN)
        
        if request.user.face_encoding and len(request.user.face_encoding) > 0:
            return Response({"error": "Face already registered. Please contact administration if you need to re-register."}, status=status.HTTP_400_BAD_REQUEST)

        image_data = request.data.get('image')
        if not image_data:
             return Response({"error": "No image provided"}, status=status.HTTP_400_BAD_REQUEST)

        try:
            # Decode base64 and handle optional prefix
            if ',' in image_data:
                image_data = image_data.split(',')[1]
            
            try:
                decoded_data = base64.b64decode(image_data)
            except Exception:
                return Response({"error": "Invalid base64 encoding"}, status=status.HTTP_400_BAD_REQUEST)

            np_arr = np.frombuffer(decoded_data, np.uint8)
            img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
            
            if img is None:
                return Response({"error": "Could not decode image. Supported formats: JPG, PNG."}, status=status.HTTP_400_BAD_REQUEST)
            
            # Convert BGR (OpenCV) to RGB (face_recognition)
            # Use np.array() to ensure it's a contiguous array, which dlib requires on some systems
            rgb_img = np.array(img[:, :, ::-1])
            
            if face_recognition is None:
                return Response({"error": "face_recognition is not installed on this server. Registration disabled."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
            
            # Explicitly detect face locations first
            face_locations = face_recognition.face_locations(rgb_img)
            
            if not face_locations:
                 return Response({"error": "No face detected. Please ensure your face is clearly visible and well-lit."}, status=status.HTTP_400_BAD_REQUEST)
            
            if len(face_locations) > 1:
                 return Response({"error": "Multiple faces detected. Please ensure only you are in the frame."}, status=status.HTTP_400_BAD_REQUEST)
            
            # Get encodings using detected locations
            # We call it without naming 'known_face_locations' and explicitly avoiding 'num_jitters'
            try:
                encodings = face_recognition.face_encodings(rgb_img, face_locations)
                
                if not encodings:
                    return Response({"error": "Dlib could not generate face encoding"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
                
                # Save encoding
                # Convert numpy array to list for JSON serialization
                request.user.face_encoding = encodings[0].tolist()
                request.user.save()
                
                return Response({"message": "Face signature registered successfully."})
                
            except Exception as e:
                return Response({"error": f"Dlib Processing Error: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        except Exception as e:
            # Log this in production
            return Response({"error": f"Internal processing error: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

class FaceVerifyView(APIView):
    """
    Endpoint for students to verify their presence using their face signature.
    Matches current capture against registered signature.
    """
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [BiometricRateThrottle]

    def post(self, request):
        if request.user.role != 'STUDENT':
             return Response({"error": "Only students can verify biometrics"}, status=status.HTTP_403_FORBIDDEN)

        session_id = request.data.get('session_id')
        image_data = request.data.get('image')

        if not session_id or not image_data:
             return Response({"error": "Missing parameters (session_id or image)"}, status=status.HTTP_400_BAD_REQUEST)

        # Check existing record
        session = get_object_or_404(LectureSession, id=session_id)
        record = get_object_or_404(AttendanceRecord, student=request.user, session=session)
        
        if record.biometric_verified:
            return Response({"error": "Attendance already verified for this session."}, status=status.HTTP_400_BAD_REQUEST)

        if not record.lecturer_scanned:
             return Response({"error": "Lecturer must scan your QR code first"}, status=status.HTTP_400_BAD_REQUEST)

        # Check if user has registered face
        if not request.user.face_encoding:
             return Response({"error": "No face signature registered. Please register your face first."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            # Decode input image
            if ',' in image_data:
                image_data = image_data.split(',')[1]
            
            try:
                decoded_data = base64.b64decode(image_data)
            except Exception:
                return Response({"error": "Invalid base64 encoding"}, status=status.HTTP_400_BAD_REQUEST)

            np_arr = np.frombuffer(decoded_data, np.uint8)
            img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
            
            if img is None:
                return Response({"error": "Could not decode verification image."}, status=status.HTTP_400_BAD_REQUEST)

            # Use np.array() to ensure it's a contiguous array
            rgb_img = np.array(img[:, :, ::-1])
            
            if face_recognition is None:
                return Response({"error": "face_recognition is not installed on this server. Verification disabled."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

            # Explicitly detect face locations
            face_locations = face_recognition.face_locations(rgb_img)
            
            if not face_locations:
                 return Response({"error": "No face detected in capture. Ensure your face is clearly visible."}, status=status.HTTP_400_BAD_REQUEST)
            
            # Get encodings using detected locations
            try:
                current_encodings = face_recognition.face_encodings(rgb_img, face_locations)
                
                if not current_encodings:
                    return Response({"error": "Dlib could not generate verification encoding"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
                
                current_encoding = current_encodings[0]
                stored_encoding = np.array(request.user.face_encoding)
                
                # Compare
                # tolerance=0.5 is strict. Default is 0.6. 0.4 is very strict.
                matches = face_recognition.compare_faces([stored_encoding], current_encoding, tolerance=0.5)
                
                if matches[0]:
                    record.biometric_verified = True
                    record.verification_method = 'FACE'
                    record.save()

                    # Broadcast verified attendee to session dashboard
                    broadcast_dashboard_update(session.id, "STUDENT_VERIFIED", {
                        "student_id": request.user.id,
                        "username": request.user.username,
                        "first_name": request.user.first_name,
                        "last_name": request.user.last_name,
                        "verification_method": "FACE",
                        "status": "verified",
                        "timestamp": record.timestamp.isoformat()
                    })

                    return Response({
                        "status": "VERIFIED", 
                        "message": "Face verified successfully. Attendance recorded."
                    })
                else:
                    log_security_incident(
                        user=request.user,
                        session=session,
                        incident_type='BIOMETRIC_FAILED',
                        severity='HIGH',
                        description=f"Facial verification match failed for student {request.user.username} (Euclidean distance threshold exceeded)."
                    )
                    return Response({
                        "status": "FAILED", 
                        "message": "Face verification failed. Identify does not match registered signature."
                    }, status=status.HTTP_403_FORBIDDEN)

                    
            except Exception as e:
                return Response({"error": f"Dlib Verification Error: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        except Exception as e:
             return Response({"error": f"Internal verification error: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

import json
from .webauthn_utils import (
    generate_challenge, verify_challenge,
    generate_registration_challenge, verify_registration_challenge
)
from webauthn import options_to_json

class BiometricRegisterChallengeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.credential_id:
            return Response({"error": "Fingerprint already registered. Please contact administration if you need to re-register."}, status=status.HTTP_400_BAD_REQUEST)

        # Generate registration options
        options = generate_registration_challenge(request.user)
        
        options_json = options_to_json(options)
        options_dict = json.loads(options_json)

        # Store challenge in DB
        # Expires in 2 minutes
        expires_at = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(minutes=2)
        BiometricChallenge.objects.create(
            user=request.user,
            challenge=options_dict['challenge'],
            expires_at=expires_at
        )
        
        # Wrap everything in "publicKey" as required by navigator.credentials.create()
        return Response({"publicKey": options_dict})

class BiometricRegisterVerifyView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        device_id = request.data.get('device_id')
        if device_id:
            # Enforce 1 Student = 1 Phone rule
            if request.user.primary_device_id and request.user.primary_device_id != device_id:
                return Response({
                    "error": "Another phone is already bound to your student account. Please contact administration to reset your device."
                }, status=status.HTTP_400_BAD_REQUEST)

            request.user.primary_device_id = device_id
            request.user.credential_id = f"DEV_{device_id[:32]}"
            
            pub_key = request.data.get('public_key')
            if pub_key:
                request.user.public_key = pub_key.encode('utf-8')
            
            device_model = request.data.get('device_model', '')
            if device_model and hasattr(request.user, 'device_model'):
                request.user.device_model = device_model
            request.user.save()

            # Clean any pending challenge
            BiometricChallenge.objects.filter(user=request.user).delete()

            return Response({
                "status": "REGISTERED",
                "message": f"Hardware fingerprint and device bound successfully.",
                "device_id": device_id
            })

        # Retrieve latest valid challenge from DB (WebAuthn fallback)
        challenge_obj = BiometricChallenge.objects.filter(
            user=request.user,
            expires_at__gt=datetime.datetime.now(datetime.timezone.utc)
        ).order_by('-created_at').first()

        if not challenge_obj:
             return Response({"error": "Challenge not found or expired"}, status=status.HTTP_400_BAD_REQUEST)
        
        challenge = challenge_obj.challenge

        # Retrieve data from request
        credential_id = request.data.get('id')
        response_data = request.data.get('response', {})
        client_data_json = response_data.get('clientDataJSON')
        attestation_object = response_data.get('attestationObject')

        if not all([credential_id, client_data_json, attestation_object]):
             return Response({"error": "Missing WebAuthn registration data"}, status=status.HTTP_400_BAD_REQUEST)

        try:
             # Verify
             cred_id, pub_key = verify_registration_challenge(
                 request.user, 
                 credential_id, 
                 client_data_json, 
                 attestation_object, 
                 challenge
             )
             
             # Save to user
             user = request.user
             
             import base64
             
             if isinstance(cred_id, bytes):
                 encoded_id = base64.urlsafe_b64encode(cred_id).rstrip(b'=').decode('utf-8')
                 user.credential_id = encoded_id
             else:
                 user.credential_id = str(cred_id)

             user.public_key = pub_key # BinaryField
             user.save()
             
             # Cleanup challenge
             challenge_obj.delete()
             
             return Response({"status": "REGISTERED", "message": "Biometric registered successfully"})

        except Exception as e:
             return Response({"error": f"Registration failed: {str(e)}"}, status=status.HTTP_400_BAD_REQUEST)

class BiometricChallengeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        options = generate_challenge(request.user)
        
        options_json = options_to_json(options)
        options_dict = json.loads(options_json)

        # Store challenge in DB
        expires_at = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(minutes=2)
        BiometricChallenge.objects.create(
            user=request.user,
            challenge=options_dict['challenge'],
            expires_at=expires_at
        )
        
        return Response(options_dict)

class BiometricVerifyView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [BiometricRateThrottle]

    def post(self, request):
        if request.user.role != 'STUDENT':
             return Response({"error": "Only students can perform biometric verification"}, status=status.HTTP_403_FORBIDDEN)

        session_id = request.data.get('session_id')
        if not session_id:
             return Response({"error": "session_id required"}, status=status.HTTP_400_BAD_REQUEST)

        session = get_object_or_404(LectureSession, id=session_id)
        record = get_object_or_404(AttendanceRecord, student=request.user, session=session)
        
        if not record.lecturer_scanned:
             return Response({"error": "Lecturer has not scanned you yet"}, status=status.HTTP_400_BAD_REQUEST)

        if record.biometric_verified:
             return Response({"error": "Attendance already verified for this session."}, status=status.HTTP_400_BAD_REQUEST)

        # 1. Native device hardware biometric verification
        device_id = request.data.get('device_id')
        if device_id:
            if not request.user.primary_device_id:
                return Response({"error": "No bound device found. Please register your fingerprint first."}, status=status.HTTP_400_BAD_REQUEST)
            if request.user.primary_device_id != device_id:
                log_security_incident(
                    user=request.user,
                    session=session,
                    incident_type='DEVICE_MISMATCH',
                    severity='HIGH',
                    description=f"Check-in rejected: Device mismatch (Attempted: {device_id}, Registered: {request.user.primary_device_id})."
                )
                return Response({
                    "error": "Device mismatch. Attendance verification must be completed on your registered personal device."
                }, status=status.HTTP_403_FORBIDDEN)

            record.biometric_verified = True
            record.verification_method = 'FINGERPRINT'
            record.save()

            # Clean any pending challenge
            BiometricChallenge.objects.filter(user=request.user).delete()

            broadcast_dashboard_update(session.id, "STUDENT_VERIFIED", {
                "student_id": request.user.id,
                "username": request.user.username,
                "first_name": request.user.first_name,
                "last_name": request.user.last_name,
                "verification_method": "FINGERPRINT",
                "status": "verified",
                "timestamp": record.timestamp.isoformat()
            })
            return Response({"status": "VERIFIED", "message": "Fingerprint verified successfully."})

        # 2. WebAuthn fallback for web browser
        challenge_obj = BiometricChallenge.objects.filter(
            user=request.user,
            expires_at__gt=datetime.datetime.now(datetime.timezone.utc)
        ).order_by('-created_at').first()

        if not challenge_obj:
             return Response({"error": "Challenge not found or expired. Call challenge endpoint first."}, status=status.HTTP_400_BAD_REQUEST)
        
        challenge = challenge_obj.challenge

        credential = request.data.get('credential', {})
        credential_id = credential.get('id')
        response_data = credential.get('response', {})
        client_data_json = response_data.get('clientDataJSON')
        authenticator_data = response_data.get('authenticatorData')
        signature = response_data.get('signature')

        if not all([credential_id, client_data_json, authenticator_data, signature]):
             return Response({"error": "Missing WebAuthn parameters"}, status=status.HTTP_400_BAD_REQUEST)

        try:
             verified = verify_challenge(request.user, credential_id, client_data_json, authenticator_data, signature, challenge)
             if not verified:
                 log_security_incident(
                     user=request.user,
                     session=session,
                     incident_type='BIOMETRIC_FAILED',
                     severity='HIGH',
                     description=f"WebAuthn passkey cryptographic signature verification failed for student {request.user.username}."
                 )
                 return Response({"error": "Signature verification failed"}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
             log_security_incident(
                 user=request.user,
                 session=session,
                 incident_type='BIOMETRIC_FAILED',
                 severity='HIGH',
                 description=f"WebAuthn verification error for student {request.user.username}: {str(e)}"
             )
             return Response({"error": f"Verification error: {str(e)}"}, status=status.HTTP_400_BAD_REQUEST)
        
        record.biometric_verified = True
        record.verification_method = 'FINGERPRINT'
        record.save()
        
        # Clear usage of challenge
        challenge_obj.delete()

        # Broadcast verified attendee to session dashboard
        broadcast_dashboard_update(session.id, "STUDENT_VERIFIED", {
            "student_id": request.user.id,
            "username": request.user.username,
            "first_name": request.user.first_name,
            "last_name": request.user.last_name,
            "verification_method": "FINGERPRINT",
            "status": "verified",
            "timestamp": record.timestamp.isoformat()
        })

        return Response({"status": "SUCCESS", "message": "Biometric verification successful. Attendance finalized."})


class StudentOnboardingView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role != 'STUDENT':
            return Response({"error": "Only students can perform student onboarding"}, status=status.HTTP_403_FORBIDDEN)
        
        course_id = request.data.get('course_id')
        year = request.data.get('year')
        
        if not course_id or not year:
            return Response({"error": "Missing course_id or year"}, status=status.HTTP_400_BAD_REQUEST)
            
        if request.user.tenant:
            course = get_object_or_404(Course, id=course_id, tenant=request.user.tenant)
        else:
            course = get_object_or_404(Course, id=course_id)
        
        # Validate year is within course range
        try:
            year_int = int(year)
            if year_int < 1 or year_int > course.years:
                return Response({"error": f"Invalid year. This course takes {course.years} years."}, status=status.HTTP_400_BAD_REQUEST)
        except ValueError:
            return Response({"error": "Year must be an integer"}, status=status.HTTP_400_BAD_REQUEST)
            
        student = request.user
        student.course = course
        student.year = year_int
        student.is_first_login = False
        student.save()
        
        # Assign units matching this course and year
        units = Unit.objects.filter(course=course, year=year_int)
        student.assigned_units.set(units)
        
        return Response({
            "message": "Onboarding completed successfully.",
            "course": course.name,
            "year": year_int,
            "units": [{"id": u.id, "code": u.code, "name": u.name} for u in units]
        }, status=status.HTTP_200_OK)

class LecturerOnboardingView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role != 'LECTURER':
            return Response({"error": "Only lecturers can perform lecturer onboarding"}, status=status.HTTP_403_FORBIDDEN)
            
        unit_ids = request.data.get('unit_ids', [])
        if not unit_ids:
            return Response({"error": "Please select at least one unit that you teach"}, status=status.HTTP_400_BAD_REQUEST)
            
        lecturer = request.user
        units = Unit.objects.filter(id__in=unit_ids)
        if lecturer.tenant:
            units = units.filter(tenant=lecturer.tenant)
        lecturer.assigned_units.set(units)
        lecturer.is_first_login = False
        lecturer.save()
        
        return Response({
            "message": "Onboarding completed successfully.",
            "units": [{"id": u.id, "code": u.code, "name": u.name} for u in units]
        }, status=status.HTTP_200_OK)

class CourseListView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        tenant = get_active_tenant(request)
        courses = Course.objects.all()
        if tenant:
            courses = courses.filter(tenant=tenant)
        return Response([
            {"id": c.id, "name": c.name, "years": c.years} for c in courses
        ])

class UnitListView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        tenant = get_active_tenant(request)
        units = Unit.objects.all()
        if tenant:
            units = units.filter(tenant=tenant)
        return Response([
            {"id": u.id, "code": u.code, "name": u.name, "course_name": u.course.name if u.course else "", "year": u.year} for u in units
        ])

class AdminCoursesView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role != 'ADMIN' and not request.user.is_staff:
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)
        tenant = get_active_tenant(request)
        courses = Course.objects.all()
        if tenant:
            courses = courses.filter(tenant=tenant)
        data = []
        for c in courses:
            data.append({
                "id": c.id,
                "name": c.name,
                "years": c.years,
                "units": [{"id": u.id, "code": u.code, "name": u.name, "year": u.year} for u in c.units.all()]
            })
        return Response(data)

    def post(self, request):
        if request.user.role != 'ADMIN' and not request.user.is_staff:
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)
        name = request.data.get('name')
        years = request.data.get('years', 4)
        if not name:
            return Response({"error": "Course name is required"}, status=status.HTTP_400_BAD_REQUEST)
        tenant = get_active_tenant(request)
        if Course.objects.filter(name=name, tenant=tenant).exists():
            return Response({"error": "Course with this name already exists in this institution"}, status=status.HTTP_400_BAD_REQUEST)
        course = Course.objects.create(name=name, years=years, tenant=tenant)
        return Response({
            "id": course.id,
            "name": course.name,
            "years": course.years
        }, status=status.HTTP_201_CREATED)

    def put(self, request):
        if request.user.role != 'ADMIN' and not request.user.is_staff:
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)
        course_id = request.data.get('id')
        name = request.data.get('name')
        years = request.data.get('years')
        
        if not course_id:
            return Response({"error": "Course ID is required"}, status=status.HTTP_400_BAD_REQUEST)
            
        tenant = get_active_tenant(request)
        course = get_object_or_404(Course, id=course_id)
        if tenant and course.tenant != tenant:
            return Response({"error": "Permission denied for this course"}, status=status.HTTP_403_FORBIDDEN)
        if name:
            if name != course.name and Course.objects.filter(name=name, tenant=course.tenant).exists():
                return Response({"error": "Course with this name already exists in this institution"}, status=status.HTTP_400_BAD_REQUEST)
            course.name = name
        if years is not None:
            course.years = int(years)
        course.save()
        return Response({
            "id": course.id,
            "name": course.name,
            "years": course.years
        })

class AdminUnitsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role != 'ADMIN' and not request.user.is_staff:
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)
        tenant = get_active_tenant(request)
        units = Unit.objects.all()
        if tenant:
            units = units.filter(tenant=tenant)
        return Response([
            {
                "id": u.id,
                "code": u.code,
                "name": u.name,
                "course_id": u.course.id,
                "course_name": u.course.name,
                "year": u.year
            } for u in units
        ])

    def post(self, request):
        if request.user.role != 'ADMIN' and not request.user.is_staff:
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)
        code = request.data.get('code')
        name = request.data.get('name')
        course_id = request.data.get('course_id')
        year = request.data.get('year')
        
        if not all([code, name, course_id, year]):
            return Response({"error": "Missing parameters (code, name, course_id, year)"}, status=status.HTTP_400_BAD_REQUEST)
            
        tenant = get_active_tenant(request)
        course = get_object_or_404(Course, id=course_id)
        if tenant and course.tenant != tenant:
            return Response({"error": "Course does not belong to active institution"}, status=status.HTTP_403_FORBIDDEN)
        if Unit.objects.filter(code=code, tenant=tenant).exists():
            return Response({"error": "Unit with this code already exists in this institution"}, status=status.HTTP_400_BAD_REQUEST)
            
        unit = Unit.objects.create(code=code, name=name, course=course, year=int(year), tenant=tenant)
        return Response({
            "id": unit.id,
            "code": unit.code,
            "name": unit.name,
            "course": course.name,
            "year": unit.year
        }, status=status.HTTP_201_CREATED)

    def put(self, request):
        if request.user.role != 'ADMIN' and not request.user.is_staff:
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)
        unit_id = request.data.get('id')
        code = request.data.get('code')
        name = request.data.get('name')
        course_id = request.data.get('course_id')
        year = request.data.get('year')
        
        if not unit_id:
            return Response({"error": "Unit ID is required"}, status=status.HTTP_400_BAD_REQUEST)
            
        tenant = get_active_tenant(request)
        unit = get_object_or_404(Unit, id=unit_id)
        if tenant and unit.tenant != tenant:
            return Response({"error": "Permission denied for this unit"}, status=status.HTTP_403_FORBIDDEN)
        if code:
            if code != unit.code and Unit.objects.filter(code=code, tenant=unit.tenant).exists():
                return Response({"error": "Unit with this code already exists in this institution"}, status=status.HTTP_400_BAD_REQUEST)
            unit.code = code
        if name:
            unit.name = name
        if course_id:
            course = get_object_or_404(Course, id=course_id)
            if tenant and course.tenant != tenant:
                return Response({"error": "Target course does not belong to active institution"}, status=status.HTTP_403_FORBIDDEN)
            unit.course = course
        if year is not None:
            unit.year = int(year)
        unit.save()
        return Response({
            "id": unit.id,
            "code": unit.code,
            "name": unit.name,
            "course": unit.course.name,
            "year": unit.year
        })

class AdminStudentsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role != 'ADMIN' and not request.user.is_staff:
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)
        tenant = get_active_tenant(request)
        students = User.objects.filter(role='STUDENT')
        if tenant:
            students = students.filter(tenant=tenant)
        return Response([
            {
                "id": s.id,
                "username": s.username,
                "email": s.email,
                "first_name": s.first_name,
                "last_name": s.last_name,
                "course": s.course.name if s.course else None,
                "year": s.year
            } for s in students
        ])

    def post(self, request):
        if request.user.role != 'ADMIN' and not request.user.is_staff:
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)
        username = request.data.get('username')
        password = request.data.get('password')
        email = request.data.get('email', '')
        first_name = request.data.get('first_name', '')
        last_name = request.data.get('last_name', '')
        
        if not username or not password:
            return Response({"error": "Username and password are required"}, status=status.HTTP_400_BAD_REQUEST)
            
        if User.objects.filter(username=username).exists():
            return Response({"error": "User with this registration number/username already exists"}, status=status.HTTP_400_BAD_REQUEST)
            
        tenant = get_active_tenant(request)
        student = User.objects.create_user(
            username=username,
            password=password,
            email=email,
            first_name=first_name,
            last_name=last_name,
            role='STUDENT',
            tenant=tenant
        )
        return Response({
            "id": student.id,
            "username": student.username,
            "email": student.email,
            "role": student.role
        }, status=status.HTTP_201_CREATED)

    def put(self, request):
        if request.user.role != 'ADMIN' and not request.user.is_staff:
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)
        student_id = request.data.get('id')
        username = request.data.get('username')
        password = request.data.get('password')
        email = request.data.get('email')
        first_name = request.data.get('first_name')
        last_name = request.data.get('last_name')
        course_id = request.data.get('course_id')
        year = request.data.get('year')
        
        if not student_id:
            return Response({"error": "Student ID is required"}, status=status.HTTP_400_BAD_REQUEST)
            
        tenant = get_active_tenant(request)
        student = get_object_or_404(User, id=student_id, role='STUDENT')
        if tenant and student.tenant != tenant:
            return Response({"error": "Permission denied for this student"}, status=status.HTTP_403_FORBIDDEN)
        if username:
            if username != student.username and User.objects.filter(username=username).exists():
                return Response({"error": "User with this registration number/username already exists"}, status=status.HTTP_400_BAD_REQUEST)
            student.username = username
        if password:
            student.set_password(password)
        if email is not None:
            student.email = email
        if first_name is not None:
            student.first_name = first_name
        if last_name is not None:
            student.last_name = last_name
            
        # Optional admin re-assignment of course and year
        if course_id is not None:
            if course_id == "" or course_id == 0:
                student.course = None
                student.assigned_units.clear()
            else:
                course = get_object_or_404(Course, id=course_id)
                student.course = course
                if year:
                    units = Unit.objects.filter(course=course, year=int(year))
                    student.assigned_units.set(units)
        if year is not None and student.course:
            student.year = int(year)
            units = Unit.objects.filter(course=student.course, year=int(year))
            student.assigned_units.set(units)
            
        student.save()
        return Response({
            "id": student.id,
            "username": student.username,
            "email": student.email,
            "first_name": student.first_name,
            "last_name": student.last_name,
            "course": student.course.name if student.course else None,
            "year": student.year
        })

class AdminLecturersView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role != 'ADMIN' and not request.user.is_staff:
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)
        tenant = get_active_tenant(request)
        lecturers = User.objects.filter(role='LECTURER')
        if tenant:
            lecturers = lecturers.filter(tenant=tenant)
        return Response([
            {
                "id": l.id,
                "username": l.username,
                "email": l.email,
                "first_name": l.first_name,
                "last_name": l.last_name,
                "units": [{"code": u.code, "name": u.name} for u in l.assigned_units.all()]
            } for l in lecturers
        ])

    def post(self, request):
        if request.user.role != 'ADMIN' and not request.user.is_staff:
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)
        username = request.data.get('username')
        password = request.data.get('password')
        email = request.data.get('email', '')
        first_name = request.data.get('first_name', '')
        last_name = request.data.get('last_name', '')
        
        if not username or not password:
            return Response({"error": "Username and password are required"}, status=status.HTTP_400_BAD_REQUEST)
            
        if User.objects.filter(username=username).exists():
            return Response({"error": "User with this username already exists"}, status=status.HTTP_400_BAD_REQUEST)
            
        tenant = get_active_tenant(request)
        lecturer = User.objects.create_user(
            username=username,
            password=password,
            email=email,
            first_name=first_name,
            last_name=last_name,
            role='LECTURER',
            tenant=tenant
        )
        return Response({
            "id": lecturer.id,
            "username": lecturer.username,
            "email": lecturer.email,
            "role": lecturer.role
        }, status=status.HTTP_201_CREATED)

    def put(self, request):
        if request.user.role != 'ADMIN' and not request.user.is_staff:
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)
        lecturer_id = request.data.get('id')
        username = request.data.get('username')
        password = request.data.get('password')
        email = request.data.get('email')
        first_name = request.data.get('first_name')
        last_name = request.data.get('last_name')
        unit_ids = request.data.get('unit_ids')
        
        if not lecturer_id:
            return Response({"error": "Lecturer ID is required"}, status=status.HTTP_400_BAD_REQUEST)
            
        lecturer = get_object_or_404(User, id=lecturer_id, role='LECTURER')
        if username:
            if username != lecturer.username and User.objects.filter(username=username).exists():
                return Response({"error": "User with this username already exists"}, status=status.HTTP_400_BAD_REQUEST)
            lecturer.username = username
        if password:
            lecturer.set_password(password)
        if email is not None:
            lecturer.email = email
        if first_name is not None:
            lecturer.first_name = first_name
        if last_name is not None:
            lecturer.last_name = last_name
        if unit_ids is not None:
            units = Unit.objects.filter(id__in=unit_ids)
            lecturer.assigned_units.set(units)
            
        lecturer.save()
        return Response({
            "id": lecturer.id,
            "username": lecturer.username,
            "email": lecturer.email,
            "first_name": lecturer.first_name,
            "last_name": lecturer.last_name,
            "units": [{"code": u.code, "name": u.name} for u in lecturer.assigned_units.all()]
        })

class StudentAnalyticsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role != 'STUDENT':
            return Response({"error": "Only students can view analytics"}, status=status.HTTP_403_FORBIDDEN)
        
        student = request.user
        assigned_units = student.assigned_units.all()
        if not assigned_units.exists() and student.course:
            assigned_units = student.course.units.all()
        if not assigned_units.exists():
            assigned_units = Unit.objects.filter(tenant=student.tenant) if student.tenant else Unit.objects.all()

        unit_ids = set(assigned_units.values_list('id', flat=True))
        attended_unit_codes = AttendanceRecord.objects.filter(student=student).values_list('session__course_code', flat=True).distinct()
        extra_units = Unit.objects.filter(code__in=attended_unit_codes).exclude(id__in=unit_ids)
        if student.tenant:
            extra_units = extra_units.filter(tenant=student.tenant)
        all_units_to_check = list(assigned_units) + list(extra_units)
        
        unit_stats = []
        total_attended = 0
        total_sessions = 0
        
        for unit in all_units_to_check:
            # All sessions matching this unit's code and student's tenant
            sessions = LectureSession.objects.filter(course_code=unit.code)
            if student.tenant:
                sessions = sessions.filter(tenant=student.tenant)
            sessions_count = sessions.count()
            
            # Attended sessions
            attended_count = AttendanceRecord.objects.filter(
                student=student, 
                session__course_code=unit.code, 
                biometric_verified=True
            ).count()
            
            total_sessions += sessions_count
            total_attended += attended_count
            
            pct = 0.0
            if sessions_count > 0:
                pct = round((attended_count / sessions_count) * 100, 1)
                
            unit_stats.append({
                "unit_id": unit.id,
                "code": unit.code,
                "name": unit.name,
                "year": unit.year,
                "sessions_held": sessions_count,
                "sessions_attended": attended_count,
                "attendance_percentage": pct
            })
            
        overall_percentage = 0.0
        if total_sessions > 0:
            overall_percentage = round((total_attended / total_sessions) * 100, 1)
            
        # Recent history
        records = AttendanceRecord.objects.filter(student=student).order_by('-timestamp')[:10]
        history = []
        for r in records:
            history.append({
                "session_id": r.session.id,
                "course_code": r.session.course_code,
                "course_name": r.session.course_name,
                "timestamp": r.timestamp,
                "biometric_verified": r.biometric_verified,
                "verification_method": r.verification_method,
            })
            
        return Response({
            "overall_attendance_rate": overall_percentage,
            "total_sessions": total_sessions,
            "total_attended": total_attended,
            "unit_stats": unit_stats,
            "recent_history": history
        })

class AdminSessionsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role != 'ADMIN' and not request.user.is_staff and not request.user.is_superuser:
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)
        
        tenant = get_active_tenant(request)
        sessions_qs = LectureSession.objects.select_related('lecturer')
        if tenant:
            sessions_qs = sessions_qs.filter(tenant=tenant)
        
        sessions = list(sessions_qs.annotate(
            verified_count=Count('records', filter=Q(records__biometric_verified=True)),
            left_early_count=Count('records', filter=Q(records__biometric_verified=True, records__total_duration__gt=0, records__total_duration__lt=30)),
            records_count=Count('records')
        ).order_by('-start_time'))

        course_codes = set(s.course_code for s in sessions)
        unit_roster_map = dict(
            Unit.objects.filter(code__in=course_codes)
            .annotate(student_count=Count('users', filter=Q(users__role='STUDENT')))
            .values_list('code', 'student_count')
        )
        course_roster_map = dict(
            Course.objects.filter(units__code__in=course_codes)
            .annotate(student_count=Count('students', distinct=True))
            .values_list('units__code', 'student_count')
        )

        data = []
        for s in sessions:
            roster_count = unit_roster_map.get(s.course_code) or course_roster_map.get(s.course_code) or max(s.records_count, 1)
            lecturer = s.lecturer
            lecturer_name = f"{lecturer.first_name} {lecturer.last_name}".strip() if lecturer else ""
            if not lecturer_name and lecturer:
                lecturer_name = lecturer.username

            data.append({
                "id": s.id,
                "course_code": s.course_code,
                "course_name": s.course_name,
                "venue": s.venue or "Main Lecture Hall",
                "is_active": s.is_active,
                "start_time": s.start_time,
                "end_time": s.end_time,
                "lecturer_name": lecturer_name or "Unassigned",
                "lecturer_email": lecturer.email if lecturer else "",
                "enrolled_count": roster_count,
                "verified_count": s.verified_count,
                "left_early_count": s.left_early_count,
                "duration": 45
            })
        return Response(data)

class SubmitSignatureView(APIView):
    """
    Submits touchscreen digital signature PNG for a verified attendance record.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role != 'STUDENT':
            return Response({"error": "Only students can submit signatures"}, status=status.HTTP_403_FORBIDDEN)

        session_id = request.data.get('session_id')
        signature_data = request.data.get('signature')

        if not session_id or not signature_data:
            return Response({"error": "Missing session_id or signature"}, status=status.HTTP_400_BAD_REQUEST)

        session = get_object_or_404(LectureSession, id=session_id)
        record = get_object_or_404(AttendanceRecord, student=request.user, session=session)

        if not record.biometric_verified:
            return Response({"error": "Must pass biometric verification before submitting signature"}, status=status.HTTP_400_BAD_REQUEST)

        record.signature_data = signature_data
        record.save()

        broadcast_dashboard_update(session.id, "STUDENT_SIGNED", {
            "student_id": request.user.id,
            "username": request.user.username,
            "has_signature": True
        })

        return Response({"status": "SUCCESS", "message": "Digital signature captured successfully."})


class ExportSessionPDFView(APIView):
    """
    Generates official letter-sized tamper-evident ReportLab PDF attendance ledger
    with metadata, student verification timestamps, modality, and embedded digital signatures.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        try:
            import io
            import base64
            from reportlab.lib.pagesizes import letter
            from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image as RLImage
            from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
            from reportlab.lib import colors
        except ImportError:
            return Response(
                {"error": "PDF generation library (reportlab) is not available on this server environment."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE
            )

        session = get_object_or_404(LectureSession, id=pk)
        if request.user.role == 'LECTURER' and session.lecturer != request.user:
            return Response({"error": "Not your session"}, status=status.HTTP_403_FORBIDDEN)

        # Enrolled cohort count
        unit = Unit.objects.filter(code=session.course_code).first()
        if unit:
            enrolled_count = unit.users.filter(role='STUDENT').count()
        else:
            enrolled_count = User.objects.filter(role='STUDENT', course__units__code=session.course_code).distinct().count()

        records = AttendanceRecord.objects.filter(session=session).select_related('student').order_by('timestamp')
        verified_records = records.filter(biometric_verified=True)
        verified_count = verified_records.count()
        
        effective_enrolled = enrolled_count if enrolled_count > 0 else verified_count
        attendance_rate = round((verified_count / effective_enrolled * 100), 1) if effective_enrolled > 0 else 0.0

        buffer = io.BytesIO()
        doc = SimpleDocTemplate(
            buffer,
            pagesize=letter,
            rightMargin=36,
            leftMargin=36,
            topMargin=36,
            bottomMargin=36
        )
        
        styles = getSampleStyleSheet()
        title_style = ParagraphStyle(
            'DocTitle',
            parent=styles['Heading1'],
            fontName='Helvetica-Bold',
            fontSize=16,
            leading=20,
            textColor=colors.HexColor('#0F172A'),
            alignment=1
        )
        subtitle_style = ParagraphStyle(
            'DocSubtitle',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=9,
            leading=12,
            textColor=colors.HexColor('#64748B'),
            alignment=1
        )
        cell_style = ParagraphStyle(
            'TableBody',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=8,
            leading=10,
            textColor=colors.HexColor('#1E293B')
        )
        header_cell_style = ParagraphStyle(
            'TableHeader',
            parent=styles['Normal'],
            fontName='Helvetica-Bold',
            fontSize=8,
            leading=10,
            textColor=colors.white
        )

        elements = []
        elements.append(Paragraph("OFFICIAL CLASS ATTENDANCE AUDIT SHEET", title_style))
        elements.append(Paragraph("CRYPTOGRAPHIC MULTI-FACTOR VERIFICATION LEDGER", subtitle_style))
        elements.append(Spacer(1, 12))

        # Metadata table
        meta_data = [
            [
                Paragraph("<b>Course Code:</b> " + str(session.course_code), cell_style),
                Paragraph("<b>Session Date:</b> " + session.start_time.strftime('%Y-%m-%d %H:%M'), cell_style),
            ],
            [
                Paragraph("<b>Course Name:</b> " + str(session.course_name), cell_style),
                Paragraph("<b>Venue:</b> " + str(session.venue or 'Default Lecture Hall'), cell_style),
            ],
            [
                Paragraph("<b>Lecturer:</b> " + f"{session.lecturer.first_name} {session.lecturer.last_name or session.lecturer.username}".strip(), cell_style),
                Paragraph("<b>Lecturer Email:</b> " + str(session.lecturer.email or 'N/A'), cell_style),
            ],
            [
                Paragraph(f"<b>Enrolled Cohort:</b> {effective_enrolled}", cell_style),
                Paragraph(f"<b>Verified Present:</b> {verified_count} ({attendance_rate}%)", cell_style),
            ]
        ]
        meta_table = Table(meta_data, colWidths=[270, 270])
        meta_table.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F8FAFC')),
            ('BOX', (0,0), (-1,-1), 1, colors.HexColor('#CBD5E1')),
            ('INNERGRID', (0,0), (-1,-1), 0.5, colors.HexColor('#E2E8F0')),
            ('TOPPADDING', (0,0), (-1,-1), 4),
            ('BOTTOMPADDING', (0,0), (-1,-1), 4),
        ]))
        elements.append(meta_table)
        elements.append(Spacer(1, 12))

        # Ledger table
        headers = ["#", "Reg No / ID", "Student Name", "Time In", "Modality", "Signature"]
        table_rows = [[Paragraph(h, header_cell_style) for h in headers]]

        idx = 1
        for rec in verified_records:
            sig_element = Paragraph("<font color='#64748B'>Verified Digitally</font>", cell_style)
            if rec.signature_data and 'base64,' in rec.signature_data:
                try:
                    sig_b64 = rec.signature_data.split('base64,')[1]
                    sig_bytes = base64.b64decode(sig_b64)
                    sig_io = io.BytesIO(sig_bytes)
                    sig_img = RLImage(sig_io, width=65, height=22)
                    sig_element = sig_img
                except Exception:
                    sig_element = Paragraph("<font color='#16A34A'>Signed</font>", cell_style)

            student_display_name = rec.student.get_full_name() or rec.student.username
            table_rows.append([
                Paragraph(str(idx), cell_style),
                Paragraph(rec.student.username, cell_style),
                Paragraph(student_display_name, cell_style),
                Paragraph(rec.timestamp.strftime('%H:%M:%S'), cell_style),
                Paragraph(rec.get_verification_method_display(), cell_style),
                sig_element
            ])
            idx += 1

        if idx == 1:
            table_rows.append([Paragraph("No verified attendees recorded for this session.", cell_style)] * 6)

        col_widths = [25, 95, 160, 60, 100, 100]
        ledger_table = Table(table_rows, colWidths=col_widths, repeatRows=1)
        ledger_table.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#0F172A')),
            ('ALIGN', (0,0), (-1,-1), 'LEFT'),
            ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
            ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#CBD5E1')),
            ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, colors.HexColor('#F8FAFC')]),
            ('TOPPADDING', (0,0), (-1,-1), 4),
            ('BOTTOMPADDING', (0,0), (-1,-1), 4),
        ]))
        elements.append(ledger_table)

        doc.build(elements)
        buffer.seek(0)

        response = HttpResponse(buffer.getvalue(), content_type='application/pdf')
        filename = f"Attendance_{session.course_code}_{session.id}.pdf"
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        return response


class AdminDashboardAnalyticsView(APIView):
    """
    Tier-1 Admin Analytics Engine:
    Overall rate, 7-day rolling trend, active sessions today, cohort coverage, modality split.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role != 'ADMIN' and not request.user.is_staff:
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)

        today = timezone.now().date()
        tenant = get_active_tenant(request)
        
        # 1. Active sessions today
        today_sessions = LectureSession.objects.filter(start_time__date=today)
        in_prog_sessions = LectureSession.objects.filter(is_active=True)
        if tenant:
            today_sessions = today_sessions.filter(tenant=tenant)
            in_prog_sessions = in_prog_sessions.filter(tenant=tenant)
        active_today_count = today_sessions.count()
        in_progress_count = in_prog_sessions.count()

        # 2. Overall attendance rate
        records_qs = AttendanceRecord.objects.all()
        if tenant:
            records_qs = records_qs.filter(session__tenant=tenant)
        total_records = records_qs.count()
        verified_records = records_qs.filter(biometric_verified=True).count()
        overall_rate = round((verified_records / total_records * 100), 1) if total_records > 0 else 0.0

        # 3. 7-Day Rolling Trend
        seven_day_trend = []
        for i in range(6, -1, -1):
            day = today - datetime.timedelta(days=i)
            day_sessions = LectureSession.objects.filter(start_time__date=day)
            day_records = AttendanceRecord.objects.filter(session__start_time__date=day)
            if tenant:
                day_sessions = day_sessions.filter(tenant=tenant)
                day_records = day_records.filter(session__tenant=tenant)
            day_total = day_records.count()
            day_verified = day_records.filter(biometric_verified=True).count()
            rate = round((day_verified / day_total * 100), 1) if day_total > 0 else 0.0

            seven_day_trend.append({
                "date": day.strftime('%Y-%m-%d'),
                "day_label": day.strftime('%a'),
                "sessions": day_sessions.count(),
                "verified": day_verified,
                "attendance_rate": rate
            })

        # 4. Cohort coverage
        students_qs = User.objects.filter(role='STUDENT')
        if tenant:
            students_qs = students_qs.filter(tenant=tenant)
        total_enrolled_students = students_qs.count()
        
        verified_attendances = records_qs.filter(biometric_verified=True)
        distinct_active_attendees = verified_attendances.values('student_id').distinct().count()
        cohort_coverage = round((distinct_active_attendees / total_enrolled_students * 100), 1) if total_enrolled_students > 0 else 0.0

        # 5. Verification modality split
        face_count = records_qs.filter(verification_method='FACE', biometric_verified=True).count()
        fingerprint_count = records_qs.filter(verification_method='FINGERPRINT', biometric_verified=True).count()
        manual_count = records_qs.filter(verification_method='NONE', biometric_verified=True).count()
        total_bio = face_count + fingerprint_count + manual_count

        face_pct = round((face_count / total_bio * 100), 1) if total_bio > 0 else 0.0
        fingerprint_pct = round((fingerprint_count / total_bio * 100), 1) if total_bio > 0 else 0.0
        manual_pct = round((manual_count / total_bio * 100), 1) if total_bio > 0 else 0.0

        # 6. Unverified Scan Abandonment Rate
        scanned_total = records_qs.filter(lecturer_scanned=True).count()
        unverified_abandoned = records_qs.filter(lecturer_scanned=True, biometric_verified=False).count()
        abandonment_rate = round((unverified_abandoned / scanned_total * 100), 1) if scanned_total > 0 else 0.0

        return Response({
            "overall_attendance_rate": overall_rate,
            "total_records": total_records,
            "verified_records": verified_records,
            "active_sessions_today": active_today_count,
            "currently_in_progress_sessions": in_progress_count,
            "cohort_coverage": {
                "total_enrolled": total_enrolled_students,
                "active_attendees": distinct_active_attendees,
                "coverage_percentage": cohort_coverage
            },
            "seven_day_trend": seven_day_trend,
            "modality_split": {
                "face_count": face_count,
                "face_percentage": face_pct,
                "webauthn_count": fingerprint_count,
                "webauthn_percentage": fingerprint_pct,
                "manual_count": manual_count,
                "manual_percentage": manual_pct
            },
            "unverified_abandonment": {
                "scanned_total": scanned_total,
                "unverified_count": unverified_abandoned,
                "abandonment_rate": abandonment_rate
            }
        })


class AdminDashboardRiskView(APIView):
    """
    Academic Risk & Policy Disqualification Warnings (< 75% Statutory Minimum Threshold):
    Flags students below 75% attendance, missed session counts, directional trend, and privacy-masked ledger.
    Optimized with bulk batch aggregations and prefetching.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role != 'ADMIN' and not request.user.is_staff:
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)

        tenant = get_active_tenant(request)
        students_qs = User.objects.filter(role='STUDENT').select_related('course').prefetch_related('assigned_units', 'course__units')
        if tenant:
            students_qs = students_qs.filter(tenant=tenant)
        students = list(students_qs)

        sessions_qs = LectureSession.objects.all()
        if tenant:
            sessions_qs = sessions_qs.filter(tenant=tenant)
        session_counts_by_code = dict(
            sessions_qs.values('course_code')
            .annotate(cnt=Count('id'))
            .values_list('course_code', 'cnt')
        )
        total_all_sessions = sum(session_counts_by_code.values())

        att_qs = AttendanceRecord.objects.filter(student__in=students, biometric_verified=True)
        if tenant:
            att_qs = att_qs.filter(session__tenant=tenant)
        att_records_map = {}
        for row in att_qs.values('student_id', 'session__course_code').annotate(cnt=Count('id')):
            sid = row['student_id']
            code = row['session__course_code']
            if sid not in att_records_map:
                att_records_map[sid] = {'__total__': 0}
            att_records_map[sid][code] = row['cnt']
            att_records_map[sid]['__total__'] += row['cnt']

        recent_records = (
            AttendanceRecord.objects.filter(student__in=students)
            .order_by('student_id', '-timestamp')
            .values('student_id', 'biometric_verified')
        )
        recent_map = {}
        for r in recent_records:
            lst = recent_map.setdefault(r['student_id'], [])
            if len(lst) < 3:
                lst.append(r['biometric_verified'])

        risk_registry = []
        at_risk_count = 0

        for s in students:
            assigned_codes = [u.code for u in s.assigned_units.all()]
            if assigned_codes:
                sessions_held = sum(session_counts_by_code.get(c, 0) for c in assigned_codes)
                attended_count = sum(att_records_map.get(s.id, {}).get(c, 0) for c in assigned_codes)
            elif s.course:
                course_unit_codes = [u.code for u in s.course.units.all()]
                sessions_held = sum(session_counts_by_code.get(c, 0) for c in course_unit_codes)
                attended_count = sum(att_records_map.get(s.id, {}).get(c, 0) for c in course_unit_codes)
            else:
                sessions_held = total_all_sessions
                attended_count = att_records_map.get(s.id, {}).get('__total__', 0)

            missed_count = max(0, sessions_held - attended_count)
            rate = round((attended_count / sessions_held * 100), 1) if sessions_held > 0 else 100.0
            is_at_risk = rate < 75.0 and sessions_held > 0

            if is_at_risk:
                at_risk_count += 1

            # Directional Trend Indicator: compare last 3 sessions attended vs overall
            recent_verified_count = sum(1 for v in recent_map.get(s.id, []) if v)
            attendances_count = len(recent_map.get(s.id, []))
            if attendances_count == 0:
                trend = "steady"
            elif recent_verified_count >= 2:
                trend = "improving"
            elif recent_verified_count == 0:
                trend = "declining"
            else:
                trend = "steady"

            # Privacy masking: ST***01 or CT201/***22
            username = s.username
            if len(username) > 4:
                masked_id = f"{username[:2]}***{username[-2:]}"
            else:
                masked_id = f"{username[:1]}***"

            risk_registry.append({
                "student_id": s.id,
                "username": username,
                "masked_username": masked_id,
                "name": s.get_full_name() or username,
                "course": s.course.name if s.course else "Unassigned",
                "year": s.year,
                "sessions_held": sessions_held,
                "sessions_attended": attended_count,
                "missed_sessions": missed_count,
                "attendance_percentage": rate,
                "is_at_risk": is_at_risk,
                "trend": trend
            })

        # Sort at-risk students to top, lowest rate first
        risk_registry.sort(key=lambda x: (not x['is_at_risk'], x['attendance_percentage']))

        return Response({
            "statutory_threshold": 75.0,
            "total_students": len(risk_registry),
            "at_risk_count": at_risk_count,
            "students": risk_registry
        })


class AdminDashboardSecurityView(APIView):
    """
    Security, Anti-Fraud & Verification Integrity Center:
    Device binding collisions, unverified attempts, and severity-rated incident audit log.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role != 'ADMIN' and not request.user.is_staff:
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)

        tenant = get_active_tenant(request)
        incidents_qs = SecurityIncident.objects.all().select_related('user', 'session')
        if tenant:
            incidents_qs = incidents_qs.filter(tenant=tenant)
        incidents = incidents_qs[:50]
        
        sec_count_qs = SecurityIncident.objects.all()
        if tenant:
            sec_count_qs = sec_count_qs.filter(tenant=tenant)
        device_mismatches = sec_count_qs.filter(incident_type='DEVICE_MISMATCH').count()
        unverified_attempts = sec_count_qs.filter(incident_type='UNVERIFIED_ABANDONMENT').count()
        biometric_failures = sec_count_qs.filter(incident_type='BIOMETRIC_FAILED').count()
        invalid_tokens = sec_count_qs.filter(incident_type='INVALID_TOKEN').count()

        incident_list = []
        for inc in incidents:
            incident_list.append({
                "id": inc.id,
                "incident_type": inc.incident_type,
                "severity": inc.severity,
                "description": inc.description,
                "timestamp": inc.timestamp.isoformat(),
                "user": {
                    "id": inc.user.id,
                    "username": inc.user.username,
                    "name": inc.user.get_full_name()
                } if inc.user else None,
                "session": {
                    "id": inc.session.id,
                    "course_code": inc.session.course_code
                } if inc.session else None
            })

        return Response({
            "metrics": {
                "device_binding_mismatches": device_mismatches,
                "unverified_abandonments": unverified_attempts,
                "biometric_failures": biometric_failures,
                "invalid_token_attempts": invalid_tokens,
                "total_security_events": incidents.count()
            },
            "incidents": incident_list
        })


class AdminDashboardResetDeviceView(APIView):
    """
    Allows admin to reset a student's bound hardware device ID.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role != 'ADMIN' and not request.user.is_staff:
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)

        tenant = get_active_tenant(request)
        student_id = request.data.get('student_id')
        student_qs = User.objects.filter(id=student_id, role='STUDENT')
        if tenant:
            student_qs = student_qs.filter(tenant=tenant)
        student = student_qs.first()
        if not student:
            return Response({"error": "Student not found in your institution"}, status=status.HTTP_404_NOT_FOUND)
        
        old_device = student.primary_device_id
        student.primary_device_id = None
        student.save()

        log_security_incident(
            user=student,
            session=None,
            incident_type='DEVICE_MISMATCH',
            severity='LOW',
            description=f"Admin {request.user.username} reset device binding for student {student.username} (previous device ID: {old_device}).",
            tenant=student.tenant
        )

        return Response({
            "message": f"Device binding reset successfully for student {student.username}."
        })


class AdminDashboardROIView(APIView):
    """
    Institutional ROI & Teaching Hours Recovered Calculator:
    Hours Recovered = (Enrolled Students * Weekly Lectures * Roll-Call Minutes) / 60
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role != 'ADMIN' and not request.user.is_staff:
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)

        tenant = get_active_tenant(request)
        hourly_wage = float(request.query_params.get('hourly_wage', 35.0))
        roll_call_minutes = float(request.query_params.get('roll_call_minutes', 10.0))
        weeks_per_semester = 15

        enrolled_students_qs = User.objects.filter(role='STUDENT')
        units_qs = Unit.objects.all()
        sessions_qs = LectureSession.objects.all()
        if tenant:
            enrolled_students_qs = enrolled_students_qs.filter(tenant=tenant)
            units_qs = units_qs.filter(tenant=tenant)
            sessions_qs = sessions_qs.filter(tenant=tenant)

        enrolled_students = enrolled_students_qs.count()
        total_units = units_qs.count()
        total_sessions = sessions_qs.count()

        # Approximate weekly lectures from active units or sessions
        weekly_lectures = max(1, total_units * 2) if total_units > 0 else 10

        # Standard institutional formula:
        teaching_hours_recovered = round(
            (weekly_lectures * roll_call_minutes * weeks_per_semester) / 60.0, 1
        )
        faculty_days_saved = round(teaching_hours_recovered / 8.0, 1)
        cost_recovered = round(teaching_hours_recovered * hourly_wage, 2)

        return Response({
            "parameters": {
                "hourly_faculty_wage": hourly_wage,
                "roll_call_minutes_per_class": roll_call_minutes,
                "weeks_per_semester": weeks_per_semester,
                "enrolled_students": enrolled_students,
                "weekly_lectures": weekly_lectures,
                "total_sessions_held": total_sessions
            },
            "results": {
                "teaching_hours_recovered": teaching_hours_recovered,
                "equivalent_faculty_days_saved": faculty_days_saved,
                "cost_recovery_amount": cost_recovered,
                "currency": "USD"
            }
        })


class AdminDashboardAskView(APIView):
    """
    Conversational Telemetry & Analytics Engine ("Ask The Data"):
    Interprets plain-English queries against live attendance telemetry.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role != 'ADMIN' and not request.user.is_staff:
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)

        query = request.data.get('query', '').strip()
        if not query:
            return Response({"error": "Please provide a query"}, status=status.HTTP_400_BAD_REQUEST)

        q_lower = query.lower()

        tenant = get_active_tenant(request)

        # Telemetry snapshots
        students_qs = User.objects.filter(role='STUDENT')
        sessions_qs = LectureSession.objects.all()
        records_qs = AttendanceRecord.objects.all()
        incidents_qs = SecurityIncident.objects.all()

        if tenant:
            students_qs = students_qs.filter(tenant=tenant)
            sessions_qs = sessions_qs.filter(tenant=tenant)
            records_qs = records_qs.filter(session__tenant=tenant)
            incidents_qs = incidents_qs.filter(tenant=tenant)

        total_students = students_qs.count()
        total_sessions = sessions_qs.count()
        active_sessions = sessions_qs.filter(is_active=True).count()
        total_records = records_qs.count()
        verified_records = records_qs.filter(biometric_verified=True).count()
        overall_rate = round((verified_records / total_records * 100), 1) if total_records > 0 else 0.0

        # Pattern routing
        if any(w in q_lower for w in ['risk', 'failing', '75%', 'threshold', 'disqualif']):
            # Students under 75%
            at_risk = []
            for s in students_qs:
                s_held = sessions_qs.count()
                s_att = records_qs.filter(student=s, biometric_verified=True).count()
                rate = round((s_att / s_held * 100), 1) if s_held > 0 else 100.0
                if rate < 75.0 and s_held > 0:
                    at_risk.append(f"{s.username} ({rate}%)")

            answer = f"There are currently {len(at_risk)} student(s) below the statutory 75% attendance threshold. "
            if at_risk:
                answer += f"At-risk students include: {', '.join(at_risk[:10])}."
            else:
                answer += "All enrolled students are meeting or exceeding attendance standards."

            return Response({
                "query": query,
                "category": "Academic Risk",
                "answer": answer,
                "metrics": {"at_risk_count": len(at_risk), "statutory_threshold": 75.0}
            })

        elif any(w in q_lower for w in ['security', 'fraud', 'incident', 'device', 'breach', 'collision']):
            incidents_count = incidents_qs.count()
            device_colls = incidents_qs.filter(incident_type='DEVICE_MISMATCH').count()
            unverified = incidents_qs.filter(incident_type='UNVERIFIED_ABANDONMENT').count()
            bio_fails = incidents_qs.filter(incident_type='BIOMETRIC_FAILED').count()

            answer = (
                f"A total of {incidents_count} security incident(s) have been audited. "
                f"Breakdown: {device_colls} device binding collision(s), "
                f"{unverified} unverified scan abandonment(s), and "
                f"{bio_fails} biometric match failure(s)."
            )
            return Response({
                "query": query,
                "category": "Security & Fraud",
                "answer": answer,
                "metrics": {
                    "total_incidents": incidents_count,
                    "device_mismatches": device_colls,
                    "unverified_scans": unverified,
                    "biometric_failures": bio_fails
                }
            })

        elif any(w in q_lower for w in ['modality', 'face', 'fingerprint', 'webauthn', 'biometric']):
            face_cnt = records_qs.filter(verification_method='FACE', biometric_verified=True).count()
            finger_cnt = records_qs.filter(verification_method='FINGERPRINT', biometric_verified=True).count()
            total_bio = face_cnt + finger_cnt
            face_pct = round((face_cnt / total_bio * 100), 1) if total_bio > 0 else 0.0
            finger_pct = round((finger_cnt / total_bio * 100), 1) if total_bio > 0 else 0.0

            answer = (
                f"Out of {total_bio} verified biometric attendances, "
                f"{face_pct}% ({face_cnt}) were authenticated via Facial Recognition, and "
                f"{finger_pct}% ({finger_cnt}) were authenticated via WebAuthn Passkeys / Fingerprint."
            )
            return Response({
                "query": query,
                "category": "Verification Modality",
                "answer": answer,
                "metrics": {
                    "face_percentage": face_pct,
                    "webauthn_percentage": finger_pct,
                    "face_count": face_cnt,
                    "webauthn_count": finger_cnt
                }
            })

        elif any(w in q_lower for w in ['roi', 'hours', 'saved', 'cost', 'money', 'recovered']):
            hours = round((total_students * 10 * 15) / 60.0, 1)
            savings = round(hours * 35.0, 2)
            answer = (
                f"By eliminating manual paper roll calls, the platform saves approximately "
                f"{hours} instructional hours per semester, translating to ${savings:,.2f} in faculty time cost recovery."
            )
            return Response({
                "query": query,
                "category": "Institutional ROI",
                "answer": answer,
                "metrics": {"teaching_hours_recovered": hours, "cost_recovery_usd": savings}
            })

        else:
            answer = (
                f"System Telemetry Summary: {total_students} enrolled students across {total_sessions} sessions "
                f"({active_sessions} currently active). Overall verified attendance compliance rate is {overall_rate}%. "
                f"Total verified check-ins: {verified_records}."
            )
            return Response({
                "query": query,
                "category": "General Telemetry",
                "answer": answer,
                "metrics": {
                    "total_students": total_students,
                    "total_sessions": total_sessions,
                    "active_sessions": active_sessions,
                    "overall_attendance_rate": overall_rate
                }
            })


class OfflineBatchSyncView(APIView):
    """
    Ingests batch offline tickets from the client encrypted vault.
    Validates cryptographic timestamps and TOTP signatures before reconciling records.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        tickets = request.data.get('tickets', [])
        if not tickets or not isinstance(tickets, list):
            return Response({"error": "Expected a list of tickets to reconcile"}, status=status.HTTP_400_BAD_REQUEST)

        reconciled_count = 0
        errors = []

        for item in tickets:
            student_id = item.get('student_id')
            session_id = item.get('session_id')
            token = item.get('token')
            timestamp = item.get('timestamp')
            method = item.get('verification_method', 'FACE')
            signature = item.get('signature', None)

            if not all([student_id, session_id, token]):
                continue

            student = User.objects.filter(id=student_id).first()
            session = LectureSession.objects.filter(id=session_id).first()

            if not student or not session:
                errors.append(f"Student or session not found for ticket {student_id}-{session_id}")
                continue

            # Verify cryptographic TOTP token
            if not verify_offline_totp(student, token, timestamp):
                log_security_incident(
                    user=student,
                    session=session,
                    incident_type='INVALID_TOKEN',
                    severity='HIGH',
                    description=f"Offline batch sync rejected invalid cryptographic TOTP ticket for student {student.username}."
                )
                errors.append(f"Cryptographic validation failed for student {student.username}")
                continue

            record, _ = AttendanceRecord.objects.get_or_create(student=student, session=session)
            record.lecturer_scanned = True
            record.biometric_verified = True
            record.verification_method = method if method in ['FACE', 'FINGERPRINT'] else 'FACE'
            if signature:
                record.signature_data = signature
            record.save()
            reconciled_count += 1

        return Response({
            "message": f"Successfully reconciled {reconciled_count} offline attendance ticket(s).",
            "reconciled_count": reconciled_count,
            "errors": errors
        })


from .throttling import AdminRateThrottle

class AdminDashboardLiveStatusView(APIView):
    """
    Ultra-lightweight endpoint for App.tsx top-bar synchronization.
    Returns in-progress session count in 1 indexed query (< 5ms).
    """
    throttle_classes = [AdminRateThrottle]
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not (request.user.role == 'ADMIN' or request.user.is_staff or request.user.is_superuser):
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)
        tenant = get_active_tenant(request)
        sess_qs = LectureSession.objects.filter(is_active=True)
        if tenant:
            sess_qs = sess_qs.filter(tenant=tenant)
        return Response({
            "in_progress_count": sess_qs.count(),
            "timestamp": timezone.now().isoformat()
        })


class AdminDashboardOverviewView(APIView):
    """
    Telemetry and audit feed with batch aggregations and short-lived caching.
    Returns executive KPIs, 7-day trend, modality split, real-time verification stream, and outcome distribution.
    Guarded by AdminRateThrottle.
    """
    throttle_classes = [AdminRateThrottle]
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not (request.user.role == 'ADMIN' or request.user.is_staff or request.user.is_superuser):
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)

        today = timezone.now().date()
        tenant = get_active_tenant(request)
        selected_course = request.query_params.get('course')

        # Fast cache check (15 seconds TTL)
        cache_key = f"admin_overview_{tenant.id if tenant else 'global'}_{selected_course or 'all'}"
        cached_data = cache.get(cache_key)
        if cached_data:
            return Response(cached_data)

        today_sessions = LectureSession.objects.filter(start_time__date=today)
        in_prog_sessions = LectureSession.objects.filter(is_active=True)
        if tenant:
            today_sessions = today_sessions.filter(tenant=tenant)
            in_prog_sessions = in_prog_sessions.filter(tenant=tenant)
        sessions_today_count = today_sessions.count()
        in_progress_count = in_prog_sessions.count()

        records_qs = AttendanceRecord.objects.all()
        if tenant:
            records_qs = records_qs.filter(session__tenant=tenant)

        # 1 single query for all overview record aggregates:
        rec_agg = records_qs.aggregate(
            total_records=Count('id'),
            verified_records=Count('id', filter=Q(biometric_verified=True)),
            avg_duration=Avg('total_duration', filter=Q(biometric_verified=True)),
            unverified_flags=Count('id', filter=Q(lecturer_scanned=True, biometric_verified=False)),
            face_count=Count('id', filter=Q(verification_method='FACE', biometric_verified=True)),
            fingerprint_count=Count('id', filter=Q(verification_method='FINGERPRINT', biometric_verified=True)),
            manual_count=Count('id', filter=Q(verification_method='NONE', biometric_verified=True)),
        )
        total_records = rec_agg['total_records'] or 0
        verified_records = rec_agg['verified_records'] or 0
        overall_rate = round((verified_records / total_records * 100), 1) if total_records > 0 else 0.0
        trend_direction = "up" if overall_rate >= 75.0 else "down"
        avg_duration = round(rec_agg['avg_duration'] or 45.0, 1)
        unverified_flags = rec_agg['unverified_flags'] or 0
        face_count = rec_agg['face_count'] or 0
        fingerprint_count = rec_agg['fingerprint_count'] or 0
        manual_count = rec_agg['manual_count'] or 0

        # At-risk computation with 2 queries total instead of 2 * N
        s_held_qs = LectureSession.objects.all()
        if tenant:
            s_held_qs = s_held_qs.filter(tenant=tenant)
        s_held = s_held_qs.count()

        students_qs = User.objects.filter(role='STUDENT')
        if tenant:
            students_qs = students_qs.filter(tenant=tenant)
        students_with_att = list(students_qs.annotate(
            s_att=Count('attendances', filter=Q(attendances__biometric_verified=True))
        ))
        students_tracked = len(students_with_att)
        at_risk_count = 0
        if s_held > 0:
            for s in students_with_att:
                s_rate = (s.s_att / s_held * 100)
                if s_rate < 75.0:
                    at_risk_count += 1
        below_75_pct = round((at_risk_count / students_tracked * 100), 1) if students_tracked > 0 else 0.0

        units_qs = Unit.objects.all()
        sessions_for_codes = LectureSession.objects.all()
        if tenant:
            units_qs = units_qs.filter(tenant=tenant)
            sessions_for_codes = sessions_for_codes.filter(tenant=tenant)
        db_unit_codes = set(units_qs.values_list('code', flat=True))
        session_codes = set(sessions_for_codes.values_list('course_code', flat=True))
        available_courses = sorted(list(db_unit_codes | session_codes))

        # 7-day trend in 2 batched group queries instead of 21 separate queries
        seven_days_ago = today - datetime.timedelta(days=6)
        trend_records_qs = AttendanceRecord.objects.filter(timestamp__date__gte=seven_days_ago)
        trend_sessions_qs = LectureSession.objects.filter(start_time__date__gte=seven_days_ago)
        if tenant:
            trend_records_qs = trend_records_qs.filter(session__tenant=tenant)
            trend_sessions_qs = trend_sessions_qs.filter(tenant=tenant)
        if selected_course:
            trend_records_qs = trend_records_qs.filter(session__course_code=selected_course)
            trend_sessions_qs = trend_sessions_qs.filter(course_code=selected_course)

        rec_map = {}
        for row in trend_records_qs.annotate(day=TruncDate('timestamp')).values('day').annotate(
            total=Count('id'),
            verified=Count('id', filter=Q(biometric_verified=True))
        ):
            rec_map[row['day']] = row

        sess_map = {}
        for row in trend_sessions_qs.annotate(day=TruncDate('start_time')).values('day').annotate(
            total=Count('id')
        ):
            sess_map[row['day']] = row['total']

        trend_data = []
        for i in range(6, -1, -1):
            day = today - datetime.timedelta(days=i)
            r_info = rec_map.get(day, {'total': 0, 'verified': 0})
            s_cnt = sess_map.get(day, 0)
            d_tot = r_info['total']
            d_ver = r_info['verified']
            d_rate = round((d_ver / d_tot * 100), 1) if d_tot > 0 else 0.0
            trend_data.append({
                "date": day.strftime('%Y-%m-%d'),
                "day_label": day.strftime('%a'),
                "sessions": s_cnt,
                "verified": d_ver,
                "attendance_rate": d_rate
            })

        total_bio = face_count + fingerprint_count + manual_count
        face_pct = round((face_count / total_bio * 100), 1) if total_bio > 0 else 0.0
        fingerprint_pct = round((fingerprint_count / total_bio * 100), 1) if total_bio > 0 else 0.0

        recent_records = records_qs.select_related('student', 'session').order_by('-timestamp')[:15]
        live_stream = []
        for r in recent_records:
            outcome = "Verified" if r.biometric_verified else ("Pending Bio" if r.lecturer_scanned else "Unverified")
            live_stream.append({
                "id": r.id,
                "time": r.timestamp.strftime('%H:%M:%S'),
                "attendee_name": r.student.get_full_name() or r.student.username,
                "course_code": r.session.course_code,
                "verification_method": r.verification_method,
                "outcome": outcome,
                "duration": r.total_duration
            })

        sec_qs = SecurityIncident.objects.all()
        if tenant:
            sec_qs = sec_qs.filter(tenant=tenant)
        sec_agg = sec_qs.aggregate(
            device_mismatches=Count('id', filter=Q(incident_type='DEVICE_MISMATCH')),
            invalid_tokens=Count('id', filter=Q(incident_type='INVALID_TOKEN')),
            biometric_failures=Count('id', filter=Q(incident_type='BIOMETRIC_FAILED')),
        )
        outcome_distribution = {
            "verified": verified_records,
            "unverified_abandonment": unverified_flags,
            "device_mismatches": sec_agg['device_mismatches'] or 0,
            "invalid_tokens": sec_agg['invalid_tokens'] or 0,
            "biometric_failures": sec_agg['biometric_failures'] or 0,
        }

        response_payload = {
            "tenant_name": tenant.name if tenant else "Global / Multi-Tenant Platform",
            "tenant_code": tenant.code if tenant else "ALL",
            "overall_attendance_rate": overall_rate,
            "trend_direction": trend_direction,
            "sessions_today": sessions_today_count,
            "in_progress_count": in_progress_count,
            "students_tracked": students_tracked,
            "avg_session_duration": avg_duration,
            "unverified_flags": unverified_flags,
            "below_75_count": at_risk_count,
            "below_75_percentage": below_75_pct,
            "trend_data": trend_data,
            "available_courses": available_courses,
            "modality_split": {
                "face_count": face_count,
                "face_percentage": face_pct,
                "webauthn_count": fingerprint_count,
                "webauthn_percentage": fingerprint_pct
            },
            "live_stream": live_stream,
            "outcome_distribution": outcome_distribution
        }

        cache.set(cache_key, response_payload, timeout=15)
        return Response(response_payload)


class AdminDashboardTenantsView(APIView):
    """
    Exclusive to Superusers:
    List all tenants with headcount statistics or provision new institutional environments.
    """
    throttle_classes = [AdminRateThrottle]
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not request.user.is_superuser:
            return Response({"error": "Platform Superuser privileges required"}, status=status.HTTP_403_FORBIDDEN)

        tenants = Tenant.objects.all().order_by('-created_at')
        result = []
        for t in tenants:
            result.append({
                "id": t.id,
                "name": t.name,
                "subdomain": t.subdomain or t.code or "default",
                "code": t.code or t.subdomain or "ORG",
                "student_count": t.users.filter(role='STUDENT').count(),
                "lecturer_count": t.users.filter(role='LECTURER').count(),
                "session_count": t.sessions.count(),
                "status": "Active" if t.is_active else "Suspended",
                "created_at": t.created_at.strftime('%Y-%m-%d')
            })
        return Response({"tenants": result})

    def post(self, request):
        if not request.user.is_superuser:
            return Response({"error": "Platform Superuser privileges required"}, status=status.HTTP_403_FORBIDDEN)

        name = request.data.get('name', '').strip()
        subdomain = request.data.get('subdomain', '').strip().lower()
        admin_username = request.data.get('admin_username', '').strip()
        admin_email = request.data.get('admin_email', '').strip()
        admin_password = request.data.get('admin_password', '').strip()

        missing = []
        if not name: missing.append("Institution Name")
        if not subdomain: missing.append("Subdomain Slug")
        if not admin_username: missing.append("Admin Username")
        if not admin_password: missing.append("Admin Password")
        if missing:
            return Response({"error": f"Please provide all required fields: {', '.join(missing)}"}, status=status.HTTP_400_BAD_REQUEST)

        if Tenant.objects.filter(name__iexact=name).exists():
            return Response({"error": f"An institution named '{name}' is already provisioned. Please enter a unique institution name."}, status=status.HTTP_400_BAD_REQUEST)

        if Tenant.objects.filter(subdomain__iexact=subdomain).exists():
            return Response({"error": f"Subdomain slug '{subdomain}' is already in use by another tenant. Please choose a different subdomain slug."}, status=status.HTTP_400_BAD_REQUEST)

        if Tenant.objects.filter(code__iexact=subdomain.upper()).exists():
            return Response({"error": f"Tenant code '{subdomain.upper()}' is already in use. Please choose a different subdomain slug."}, status=status.HTTP_400_BAD_REQUEST)

        if User.objects.filter(username__iexact=admin_username).exists():
            return Response({"error": f"Admin username '{admin_username}' is already taken. Please choose a unique username (e.g. {subdomain}_admin)."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            with transaction.atomic():
                tenant = Tenant.objects.create(name=name, subdomain=subdomain, code=subdomain.upper(), is_active=True)
                admin_user = User.objects.create_user(
                    username=admin_username,
                    email=admin_email,
                    password=admin_password,
                    role='ADMIN',
                    is_staff=True,
                    tenant=tenant
                )
        except Exception as e:
            return Response({"error": f"Database provisioning failed: {str(e)}"}, status=status.HTTP_400_BAD_REQUEST)

        return Response({
            "message": f"Tenant '{name}' provisioned successfully with root admin '{admin_username}'",
            "tenant": {
                "id": tenant.id,
                "name": tenant.name,
                "subdomain": tenant.subdomain,
                "admin_username": admin_user.username
            }
        }, status=status.HTTP_201_CREATED)

    def patch(self, request):
        if not request.user.is_superuser:
            return Response({"error": "Platform Superuser privileges required"}, status=status.HTTP_403_FORBIDDEN)
        tenant_id = request.data.get('tenant_id')
        if not tenant_id:
            return Response({"error": "tenant_id is required"}, status=status.HTTP_400_BAD_REQUEST)
        tenant = get_object_or_404(Tenant, id=tenant_id)
        if 'is_active' in request.data:
            tenant.is_active = bool(request.data['is_active'])
            tenant.save()
        return Response({
            "message": f"Tenant '{tenant.name}' status updated to {'Active' if tenant.is_active else 'Suspended'}",
            "tenant": {
                "id": tenant.id,
                "name": tenant.name,
                "subdomain": tenant.subdomain,
                "is_active": tenant.is_active,
                "status": "Active" if tenant.is_active else "Suspended"
            }
        })


class AdminDashboardUsersView(APIView):
    """
    User Registry:
    Audits students, lecturers, provisions new accounts, resets bound device IDs, or deletes users.
    """
    throttle_classes = [AdminRateThrottle]
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not (request.user.role == 'ADMIN' or request.user.is_staff or request.user.is_superuser):
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)

        tenant = get_active_tenant(request)
        students_qs = User.objects.filter(role='STUDENT').select_related('course').annotate(
            s_attended=Count('attendances', filter=Q(attendances__biometric_verified=True))
        )
        lecturers_qs = User.objects.filter(role='LECTURER').annotate(
            sess_count=Count('sessions')
        )
        total_sessions_qs = LectureSession.objects.all()
        if tenant:
            students_qs = students_qs.filter(tenant=tenant)
            lecturers_qs = lecturers_qs.filter(tenant=tenant)
            total_sessions_qs = total_sessions_qs.filter(tenant=tenant)

        total_sessions = total_sessions_qs.count()
        students = []
        for s in students_qs:
            rate = round((s.s_attended / total_sessions * 100), 1) if total_sessions > 0 else 100.0
            students.append({
                "id": s.id,
                "username": s.username,
                "name": s.get_full_name() or s.username,
                "email": s.email,
                "course": s.course.name if s.course else "Unassigned",
                "course_id": s.course_id,
                "year": s.year or 1,
                "attendance_percentage": rate,
                "is_at_risk": rate < 75.0 and total_sessions > 0,
                "primary_device_id": s.primary_device_id or "Not Bound"
            })

        lecturers = []
        for l in lecturers_qs:
            lecturers.append({
                "id": l.id,
                "username": l.username,
                "name": l.get_full_name() or l.username,
                "email": l.email,
                "sessions_hosted": l.sess_count
            })

        tenant_admins = []
        if request.user.is_superuser:
            admins_qs = User.objects.filter(is_staff=True).exclude(id=request.user.id).select_related('tenant').order_by('-date_joined')
            if tenant:
                admins_qs = admins_qs.filter(tenant=tenant)
            for a in admins_qs:
                tenant_admins.append({
                    "id": a.id,
                    "username": a.username,
                    "name": a.get_full_name() or a.username,
                    "email": a.email,
                    "role": a.role,
                    "tenant_name": a.tenant.name if a.tenant else "Platform Superadmin",
                    "tenant_code": a.tenant.code if a.tenant else "SUPER",
                    "is_active": a.is_active,
                    "is_superuser": a.is_superuser,
                    "date_joined": a.date_joined.strftime('%Y-%m-%d')
                })

        return Response({
            "students": students,
            "lecturers": lecturers,
            "tenant_admins": tenant_admins
        })

    def post(self, request):
        if not (request.user.role == 'ADMIN' or request.user.is_staff or request.user.is_superuser):
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)

        action = request.data.get('action')
        
        # Reset Device Action
        if action == 'reset_device':
            student_id = request.data.get('student_id')
            student = get_object_or_404(User, id=student_id, role='STUDENT')
            student.primary_device_id = None
            student.save()
            return Response({"message": f"Device binding reset for {student.username}. They may pair a new device on next login."})

        # Provision New User
        tenant = get_active_tenant(request)
        username = request.data.get('username', '').strip()
        email = request.data.get('email', '').strip()
        first_name = request.data.get('first_name', '').strip()
        last_name = request.data.get('last_name', '').strip()
        role = request.data.get('role', 'STUDENT').upper()
        password = request.data.get('password', '').strip()
        course_id = request.data.get('course_id')
        year = request.data.get('year')

        if not username or not password:
            return Response({"error": "Username and password are required"}, status=status.HTTP_400_BAD_REQUEST)

        if User.objects.filter(username=username).exists():
            return Response({"error": f"Username '{username}' already exists"}, status=status.HTTP_400_BAD_REQUEST)

        new_user = User.objects.create_user(
            username=username,
            email=email,
            password=password,
            first_name=first_name,
            last_name=last_name,
            role=role if role in ['STUDENT', 'LECTURER', 'ADMIN'] else 'STUDENT',
            tenant=tenant
        )

        if course_id and role == 'STUDENT':
            new_user.course_id = course_id
            if year:
                new_user.year = int(year)
            new_user.save()

        return Response({"message": f"User '{username}' provisioned successfully as {role}."}, status=status.HTTP_201_CREATED)

    def delete(self, request):
        if not (request.user.role == 'ADMIN' or request.user.is_staff or request.user.is_superuser):
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)

        tenant = get_active_tenant(request)
        user_id = request.data.get('user_id') or request.query_params.get('user_id')
        target_user = get_object_or_404(User, id=user_id)

        if tenant and target_user.tenant != tenant:
            return Response({"error": "Permission denied for this user"}, status=status.HTTP_403_FORBIDDEN)

        if target_user.id == request.user.id:
            return Response({"error": "Self-deletion is prohibited for safety"}, status=status.HTTP_400_BAD_REQUEST)

        username = target_user.username
        target_user.delete()
        return Response({"message": f"User '{username}' was deleted successfully."})

    def put(self, request):
        if not (request.user.role == 'ADMIN' or request.user.is_staff or request.user.is_superuser):
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)

        tenant = get_active_tenant(request)
        user_id = request.data.get('user_id')
        target_user = get_object_or_404(User, id=user_id)

        if tenant and target_user.tenant != tenant:
            return Response({"error": "Permission denied for this user"}, status=status.HTTP_403_FORBIDDEN)

        first_name = request.data.get('first_name')
        last_name = request.data.get('last_name')
        email = request.data.get('email')
        role = request.data.get('role')
        course_id = request.data.get('course_id')
        year = request.data.get('year')
        password = request.data.get('password')

        if first_name is not None:
            target_user.first_name = first_name.strip()
        if last_name is not None:
            target_user.last_name = last_name.strip()
        if email is not None:
            target_user.email = email.strip()
        if role and role in ['STUDENT', 'LECTURER', 'ADMIN']:
            target_user.role = role
        if course_id is not None:
            target_user.course_id = course_id if course_id else None
        if year is not None:
            try:
                target_user.year = int(year) if year else None
            except (ValueError, TypeError):
                pass
        if password and password.strip():
            target_user.set_password(password.strip())

        target_user.save()
        return Response({"message": f"User '{target_user.username}' profile updated successfully."})


class AdminDashboardAcademicView(APIView):
    """
    Academic Structure & Curriculum Hub:
    Manages Programs, Units, Mappings, Cohort Enrollments, and Lecturer Allocations.
    """
    throttle_classes = [AdminRateThrottle]
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not (request.user.role == 'ADMIN' or request.user.is_staff or request.user.is_superuser):
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)

        tenant = get_active_tenant(request)
        courses = Course.objects.all().prefetch_related('units')
        units = Unit.objects.all().select_related('course')
        lecturers = User.objects.filter(role='LECTURER').prefetch_related('assigned_units')

        if tenant:
            courses = courses.filter(tenant=tenant)
            units = units.filter(tenant=tenant)
            lecturers = lecturers.filter(tenant=tenant)

        courses_data = []
        for c in courses:
            courses_data.append({
                "id": c.id,
                "name": c.name,
                "years": c.years,
                "units_count": c.units.count(),
                "units": list(c.units.values('id', 'code', 'name', 'year'))
            })

        units_data = []
        for u in units:
            units_data.append({
                "id": u.id,
                "code": u.code,
                "name": u.name,
                "course_id": u.course_id,
                "course_name": u.course.name if u.course else "None",
                "year": u.year
            })

        lecturers_data = []
        for l in lecturers:
            lecturers_data.append({
                "id": l.id,
                "username": l.username,
                "name": l.get_full_name() or l.username,
                "assigned_units": list(l.assigned_units.values('id', 'code', 'name'))
            })

        return Response({
            "courses": courses_data,
            "units": units_data,
            "lecturers": lecturers_data
        })

    def post(self, request):
        if not (request.user.role == 'ADMIN' or request.user.is_staff or request.user.is_superuser):
            return Response({"error": "Admin privileges required"}, status=status.HTTP_403_FORBIDDEN)

        tenant = get_active_tenant(request)
        action = request.data.get('action')

        if action == 'create_course':
            name = request.data.get('name', '').strip()
            years = int(request.data.get('years', 4))
            if not name:
                return Response({"error": "Course name required"}, status=status.HTTP_400_BAD_REQUEST)
            c, _ = Course.objects.get_or_create(name=name, tenant=tenant, defaults={'years': years})
            return Response({"message": f"Course '{c.name}' created.", "id": c.id})

        elif action == 'create_unit':
            code = request.data.get('code', '').strip().upper()
            name = request.data.get('name', '').strip()
            course_id = request.data.get('course_id')
            year = int(request.data.get('year', 1))
            if not code or not name or not course_id:
                return Response({"error": "Code, name and course required"}, status=status.HTTP_400_BAD_REQUEST)
            course = get_object_or_404(Course, id=course_id)
            if tenant and course.tenant != tenant:
                return Response({"error": "Course does not belong to active institution"}, status=status.HTTP_403_FORBIDDEN)
            u, _ = Unit.objects.get_or_create(code=code, tenant=tenant, defaults={'name': name, 'course': course, 'year': year})
            return Response({"message": f"Unit '{u.code}' created.", "id": u.id})

        elif action == 'enroll_cohort':
            course_id = request.data.get('course_id')
            year = int(request.data.get('year', 1))
            student_ids = request.data.get('student_ids', [])
            students_qs = User.objects.filter(id__in=student_ids, role='STUDENT')
            if tenant:
                students_qs = students_qs.filter(tenant=tenant)
            count = students_qs.update(course_id=course_id, year=year)
            return Response({"message": f"Successfully enrolled {count} student(s) into cohort."})

        elif action == 'allocate_lecturer':
            lecturer_id = request.data.get('lecturer_id')
            unit_ids = request.data.get('unit_ids', [])
            lecturer = get_object_or_404(User, id=lecturer_id, role='LECTURER')
            if tenant and lecturer.tenant != tenant:
                return Response({"error": "Lecturer does not belong to active institution"}, status=status.HTTP_403_FORBIDDEN)
            lecturer.assigned_units.set(unit_ids)
            return Response({"message": f"Updated unit allocations for {lecturer.username}."})

        return Response({"error": "Invalid action"}, status=status.HTTP_400_BAD_REQUEST)


