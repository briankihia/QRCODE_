import json
import os
import hmac
import hashlib
import datetime
from cryptography.fernet import Fernet
from django.conf import settings
from channels.layers import get_channel_layer
from asgiref.sync import async_to_sync

def get_fernet():
    key = settings.FERNET_KEY
    if not key:
        # Fallback for dev if key is not configured
        key = Fernet.generate_key()
    return Fernet(key)

def generate_qr_payload(user):
    """
    Generates an encrypted QR payload containing:
    - student_id
    - timestamp (ISO)
    - nonce (random hex)
    """
    payload = {
        "student_id": user.id,
        "timestamp": datetime.datetime.utcnow().isoformat(),
        "nonce": os.urandom(8).hex()
    }
    json_bytes = json.dumps(payload).encode('utf-8')
    encrypted = get_fernet().encrypt(json_bytes)
    return encrypted.decode('utf-8')

def decrypt_payload(token):
    """
    Decrypts the token and returns the payload dict.
    Raises cleanup exceptions if invalid.
    """
    try:
        decrypted_bytes = get_fernet().decrypt(token.encode('utf-8'))
        return json.loads(decrypted_bytes.decode('utf-8'))
    except Exception:
        return None

def broadcast_dashboard_update(session_id, event_name, data):
    """
    Broadcasts real-time events to the lecturer and admin session dashboard via WebSockets.
    Group: dashboard_{session_id}
    """
    try:
        channel_layer = get_channel_layer()
        if channel_layer:
            async_to_sync(channel_layer.group_send)(
                f"dashboard_{session_id}",
                {
                    "type": "attendance_update",
                    "event": event_name,
                    "data": data
                }
            )
    except Exception as e:
        print(f"[WebSocket] Error broadcasting dashboard update: {e}")

def log_security_incident(user=None, session=None, incident_type='DEVICE_MISMATCH', severity='MEDIUM', description='', tenant=None):
    """
    Logs anti-fraud and verification integrity events to the SecurityIncident table.
    Note: Geofence violations are explicitly not logged as security incidents per system policy.
    """
    from .models import SecurityIncident
    try:
        if not tenant:
            if user and getattr(user, 'tenant', None):
                tenant = user.tenant
            elif session and getattr(session, 'tenant', None):
                tenant = session.tenant
        return SecurityIncident.objects.create(
            user=user,
            session=session,
            incident_type=incident_type,
            severity=severity,
            description=description,
            tenant=tenant
        )
    except Exception as e:
        print(f"[Security] Error logging incident: {e}")
        return None

def verify_offline_totp(user, token, timestamp_str=None):
    """
    Cryptographically verifies an offline attendance token using HMAC-SHA256 across 30-second windows.
    Matches standard TOTP-derived verification tokens.
    """
    secret = (getattr(user, 'credential_id', '') or user.username or settings.SECRET_KEY).encode('utf-8')
    now = datetime.datetime.utcnow()
    
    # Check within current and previous/next 30s window (to tolerate clock drift)
    for offset in [-1, 0, 1]:
        window = int((now.timestamp() // 30) + offset)
        expected = hmac.new(secret, str(window).encode('utf-8'), hashlib.sha256).hexdigest()[:16]
        if hmac.compare_digest(token, expected):
            return True
    return False

def generate_summary_report(session_id):
    """
    Background task to generate a summary report of present/absent students.
    """
    from .models import LectureSession, AttendanceRecord
    try:
        session = LectureSession.objects.get(id=session_id)
        records = AttendanceRecord.objects.filter(session=session)
        present_count = records.filter(biometric_verified=True).count()
        scanned_only_count = records.filter(lecturer_scanned=True, biometric_verified=False).count()
        
        # When session ends, attribute full session duration to verified students
        if session.end_time and session.start_time:
            duration_mins = max(1, int((session.end_time - session.start_time).total_seconds() / 60))
            records.filter(biometric_verified=True).update(total_duration=duration_mins)

        # Flag any unverified scan abandonments into SecurityIncident
        unverified_students = records.filter(lecturer_scanned=True, biometric_verified=False)
        for r in unverified_students:
            log_security_incident(
                user=r.student,
                session=session,
                incident_type='UNVERIFIED_ABANDONMENT',
                severity='MEDIUM',
                description=f"Student {r.student.username} scanned QR code but abandoned secondary biometric verification."
            )

        print(f"=== Session {session.id} Ended: {present_count} verified, {scanned_only_count} unverified ===")
    except Exception as e:
        print(f"Error finalizing session {session_id}: {e}")
