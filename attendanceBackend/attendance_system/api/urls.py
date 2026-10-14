from django.urls import path
from .views import (
    StartSessionView, EndSessionView, SessionStatsView, ScanView, BiometricView, 
    RegisterView, UserProfileView, GenerateQRView, 
    BiometricChallengeView, BiometricVerifyView,
    BiometricRegisterChallengeView, BiometricRegisterVerifyView,
    LecturerSessionListView, LecturerSessionDetailView,
    FaceRegisterView, FaceVerifyView, StudentBiometricStatusView,
    StudentOnboardingView, LecturerOnboardingView, CourseListView, UnitListView,
    AdminCoursesView, AdminUnitsView, AdminStudentsView, AdminLecturersView, StudentAnalyticsView,
    AdminSessionsView,
    SubmitSignatureView, ExportSessionPDFView,
    AdminDashboardAnalyticsView, AdminDashboardRiskView, AdminDashboardSecurityView,
    AdminDashboardResetDeviceView, AdminDashboardROIView, AdminDashboardAskView,
    AdminDashboardOverviewView, AdminDashboardTenantsView, AdminDashboardUsersView, AdminDashboardAcademicView,
    AdminDashboardLiveStatusView,
    OfflineBatchSyncView
)
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
)

urlpatterns = [
    # Auth
    path('auth/register/', RegisterView.as_view(), name='register'),
    path('auth/login/', TokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('auth/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('auth/profile/', UserProfileView.as_view(), name='user_profile'),
    
    # Onboarding
    path('onboarding/student/', StudentOnboardingView.as_view(), name='student_onboarding'),
    path('onboarding/lecturer/', LecturerOnboardingView.as_view(), name='lecturer_onboarding'),
    
    # Course / Unit Lists (Dropdowns)
    path('courses/list/', CourseListView.as_view(), name='course_list'),
    path('units/list/', UnitListView.as_view(), name='unit_list'),
    
    # Admin Controls & Tier-1 Analytics Engine
    path('admin/courses/', AdminCoursesView.as_view(), name='admin_courses'),
    path('admin/units/', AdminUnitsView.as_view(), name='admin_units'),
    path('admin/students/', AdminStudentsView.as_view(), name='admin_students'),
    path('admin/lecturers/', AdminLecturersView.as_view(), name='admin_lecturers'),
    path('admin/sessions/', AdminSessionsView.as_view(), name='admin_sessions_audit'),
    path('admin/overview/', AdminDashboardOverviewView.as_view(), name='admin_overview'),
    path('admin/live-status/', AdminDashboardLiveStatusView.as_view(), name='admin_live_status'),
    path('admin/tenants/', AdminDashboardTenantsView.as_view(), name='admin_tenants'),
    path('admin/users/', AdminDashboardUsersView.as_view(), name='admin_users'),
    path('admin/academic/', AdminDashboardAcademicView.as_view(), name='admin_academic'),
    path('admin/analytics/', AdminDashboardAnalyticsView.as_view(), name='admin_analytics'),
    path('admin/risk/', AdminDashboardRiskView.as_view(), name='admin_risk'),
    path('admin/security/', AdminDashboardSecurityView.as_view(), name='admin_security'),
    path('admin/reset-device/', AdminDashboardResetDeviceView.as_view(), name='admin_reset_device'),
    path('admin/roi/', AdminDashboardROIView.as_view(), name='admin_roi'),
    path('admin/ask/', AdminDashboardAskView.as_view(), name='admin_ask_data'),


    # Session & Live Feeds
    path('sessions/start/', StartSessionView.as_view(), name='start_session'),
    path('sessions/end/', EndSessionView.as_view(), name='end_session'),
    path('sessions/<int:pk>/stats/', SessionStatsView.as_view(), name='session_stats'),
    path('sessions/<int:pk>/export-pdf/', ExportSessionPDFView.as_view(), name='export_session_pdf'),
    
    path('lecturer/sessions/', LecturerSessionListView.as_view(), name='lecturer_sessions'),
    path('lecturer/sessions/<int:pk>/details/', LecturerSessionDetailView.as_view(), name='lecturer_session_details'),

    # Attendance Verification & Digital Signature
    path('attendance/scan/', ScanView.as_view(), name='attendance_scan'),
    path('attendance/signature/', SubmitSignatureView.as_view(), name='submit_signature'),
    path('attendance/offline-batch-sync/', OfflineBatchSyncView.as_view(), name='offline_batch_sync'),
    path('biometric/face-register/', FaceRegisterView.as_view(), name='face_register'),
    path('biometric/face-verify/', FaceVerifyView.as_view(), name='face_verify'),
    path('student/biometric-status/', StudentBiometricStatusView.as_view(), name='student_biometric_status'),
    path('student/analytics/', StudentAnalyticsView.as_view(), name='student_analytics'),
    path('verify/biometric/', BiometricView.as_view(), name='verify_biometric'),

    # QR Code
    path('qr/generate/', GenerateQRView.as_view(), name='qr_generate'),

    # Biometric WebAuthn
    path('biometric/register/challenge/', BiometricRegisterChallengeView.as_view(), name='biometric_register_challenge'),
    path('biometric/register/verify/', BiometricRegisterVerifyView.as_view(), name='biometric_register_verify'),
    path('biometric/challenge/', BiometricChallengeView.as_view(), name='biometric_challenge'),
    path('biometric/verify/', BiometricVerifyView.as_view(), name='biometric_verify'),
]

