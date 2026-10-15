from django.db import models
from django.contrib.auth.models import AbstractUser

class Tenant(models.Model):
    name = models.CharField(max_length=150, unique=True)
    subdomain = models.CharField(max_length=100, unique=True, blank=True, null=True)
    code = models.CharField(max_length=50, unique=True, blank=True, null=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.name} ({self.code or self.subdomain})"

class Course(models.Model):
    name = models.CharField(max_length=100)
    years = models.IntegerField(default=4, help_text="Number of years the course takes")
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, null=True, blank=True, related_name='courses')

    class Meta:
        unique_together = ('name', 'tenant')

    def __str__(self):
        tenant_tag = f" [{self.tenant.code}]" if self.tenant and self.tenant.code else ""
        return f"{self.name}{tenant_tag}"

class Unit(models.Model):
    code = models.CharField(max_length=20)
    name = models.CharField(max_length=100)
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='units')
    year = models.IntegerField(help_text="Year of study for this unit (e.g. 1, 2, 3, 4)")
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, null=True, blank=True, related_name='units')

    class Meta:
        unique_together = ('code', 'tenant')

    def __str__(self):
        return f"{self.code} - {self.name} ({self.course.name} Yr {self.year})"

class User(AbstractUser):
    ROLE_CHOICES = (
        ('STUDENT', 'Student'),
        ('LECTURER', 'Lecturer'),
        ('ADMIN', 'Admin'),
    )
    role = models.CharField(max_length=10, choices=ROLE_CHOICES, default='STUDENT')
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, null=True, blank=True, related_name='users')
    primary_device_id = models.CharField(max_length=255, blank=True, null=True, help_text="Unique device ID for security checks")
    credential_id = models.CharField(max_length=255, blank=True, null=True, help_text="WebAuthn credential ID")
    public_key = models.BinaryField(null=True, blank=True, help_text="WebAuthn credential public key")
    face_encoding = models.JSONField(default=list, blank=True, help_text="128-dim face encoding vector")
    
    # Onboarding & relationship fields
    course = models.ForeignKey(Course, on_delete=models.SET_NULL, null=True, blank=True, related_name='students')
    year = models.IntegerField(null=True, blank=True, help_text="Current year of study for student")
    is_first_login = models.BooleanField(default=True)
    assigned_units = models.ManyToManyField(Unit, blank=True, related_name='users')

    def __str__(self):
        tenant_tag = f" @ {self.tenant.code}" if self.tenant and self.tenant.code else ""
        return f"{self.username} ({self.get_role_display()}){tenant_tag}"

class LectureSession(models.Model):
    lecturer = models.ForeignKey(User, on_delete=models.CASCADE, related_name='sessions')
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, null=True, blank=True, related_name='sessions')
    course_code = models.CharField(max_length=20, db_index=True)
    course_name = models.CharField(max_length=100, default="Unknown Course")
    venue = models.CharField(max_length=100, blank=True, null=True)
    is_active = models.BooleanField(default=True, db_index=True)
    start_time = models.DateTimeField(auto_now_add=True, db_index=True)
    end_time = models.DateTimeField(null=True, blank=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)

    def __str__(self):
        return f"{self.course_code} - {self.start_time.strftime('%Y-%m-%d %H:%M')}"

class AttendanceRecord(models.Model):
    VERIFICATION_METHODS = (
        ('FACE', 'Face Recognition'),
        ('FINGERPRINT', 'WebAuthn Fingerprint'),
        ('MANUAL', 'Lecturer Manual Override'),
        ('NONE', 'None'),
    )
    student = models.ForeignKey(User, on_delete=models.CASCADE, related_name='attendances')
    session = models.ForeignKey(LectureSession, on_delete=models.CASCADE, related_name='records')
    lecturer_scanned = models.BooleanField(default=False, db_index=True, help_text="True if student was within range of lecturer")
    biometric_verified = models.BooleanField(default=False, db_index=True, help_text="True if biometric verification passed")
    verification_method = models.CharField(max_length=20, choices=VERIFICATION_METHODS, default='NONE', db_index=True)
    signature_data = models.TextField(blank=True, null=True, help_text="Base64 encoded digital signature PNG")
    total_duration = models.IntegerField(default=0, help_text="Credited session dwell duration in minutes")
    timestamp = models.DateTimeField(auto_now=True, db_index=True)

    class Meta:
        unique_together = ('student', 'session')

    def __str__(self):
        return f"{self.student.username} -> {self.session.course_code}"

class SecurityIncident(models.Model):
    INCIDENT_TYPES = (
        ('DEVICE_MISMATCH', 'Device Binding Collision / Mismatch'),
        ('UNVERIFIED_ABANDONMENT', 'Unverified Scan Abandonment'),
        ('BIOMETRIC_FAILED', 'Biometric Match Failure'),
        ('INVALID_TOKEN', 'Stale or Invalid QR Token'),
    )
    SEVERITY_LEVELS = (
        ('HIGH', 'High'),
        ('MEDIUM', 'Medium'),
        ('LOW', 'Low'),
    )
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, null=True, blank=True, related_name='security_incidents')
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='security_incidents')
    session = models.ForeignKey(LectureSession, on_delete=models.SET_NULL, null=True, blank=True, related_name='security_incidents')
    incident_type = models.CharField(max_length=50, choices=INCIDENT_TYPES, db_index=True)
    severity = models.CharField(max_length=20, choices=SEVERITY_LEVELS, default='MEDIUM', db_index=True)
    description = models.TextField()
    timestamp = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-timestamp']

    def __str__(self):
        return f"[{self.severity}] {self.incident_type} - {self.timestamp.strftime('%Y-%m-%d %H:%M')}"

class BiometricChallenge(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='challenges')
    challenge = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()

    def __str__(self):
        return f"Challenge for {self.user.username} ({self.created_at})"
