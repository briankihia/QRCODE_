from rest_framework import serializers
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

    class Meta(LectureSessionSerializer.Meta):
        fields = LectureSessionSerializer.Meta.fields + ['attendance_records']

    def get_attendance_records(self, obj):
        records = AttendanceRecord.objects.filter(session=obj)
        return AttendanceRecordSerializer(records, many=True).data

class AttendanceRecordSerializer(serializers.ModelSerializer):
    student_username = serializers.CharField(source='student.username', read_only=True)

    class Meta:
        model = AttendanceRecord
        fields = ['id', 'student', 'student_username', 'session', 'lecturer_scanned', 'biometric_verified', 'timestamp']
        read_only_fields = ['student', 'timestamp']
