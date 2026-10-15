from rest_framework import serializers
from django.db.models import Q
from .models import User, LectureSession, AttendanceRecord

class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'role', 'primary_device_id']

class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True)

    class Meta:
        model = User
        fields = ['username', 'password', 'email', 'role', 'primary_device_id']

    def create(self, validated_data):
        user = User.objects.create_user(
            username=validated_data['username'],
            password=validated_data['password'],
            email=validated_data.get('email', ''),
            role=validated_data.get('role', 'STUDENT'),
            primary_device_id=validated_data.get('primary_device_id', '')
        )
        return user

class LectureSessionSerializer(serializers.ModelSerializer):
    lecturer_username = serializers.CharField(source='lecturer.username', read_only=True)

    class Meta:
        model = LectureSession
        fields = ['id', 'lecturer', 'lecturer_username', 'course_code', 'course_name', 'venue', 'is_active', 'start_time', 'end_time', 'latitude', 'longitude']
        read_only_fields = ['lecturer', 'start_time', 'end_time']

class LectureSessionDetailSerializer(LectureSessionSerializer):
    attendance_records = serializers.SerializerMethodField()
    unverified_students = serializers.SerializerMethodField()

    class Meta(LectureSessionSerializer.Meta):
        fields = LectureSessionSerializer.Meta.fields + ['attendance_records', 'unverified_students']

    def get_attendance_records(self, obj):
        records = AttendanceRecord.objects.filter(session=obj).select_related('student').order_by('-timestamp')
        return AttendanceRecordSerializer(records, many=True).data

    def get_unverified_students(self, obj):
        verified_student_ids = AttendanceRecord.objects.filter(session=obj, biometric_verified=True).values_list('student_id', flat=True)
        tenant = obj.tenant or getattr(obj.lecturer, 'tenant', None)
        qs = User.objects.filter(role='STUDENT')
        if tenant:
            qs = qs.filter(tenant=tenant)
        enrolled = qs.filter(
            Q(assigned_units__code=obj.course_code) |
            Q(course__units__code=obj.course_code)
        ).exclude(id__in=verified_student_ids).distinct()
        return [
            {
                "id": s.id,
                "username": s.username,
                "first_name": s.first_name,
                "last_name": s.last_name
            } for s in enrolled
        ]

class AttendanceRecordSerializer(serializers.ModelSerializer):
    student_username = serializers.CharField(source='student.username', read_only=True)
    first_name = serializers.CharField(source='student.first_name', read_only=True)
    last_name = serializers.CharField(source='student.last_name', read_only=True)

    class Meta:
        model = AttendanceRecord
        fields = [
            'id', 'student', 'student_username', 'first_name', 'last_name',
            'session', 'lecturer_scanned', 'biometric_verified',
            'verification_method', 'timestamp'
        ]
        read_only_fields = ['student', 'timestamp']
