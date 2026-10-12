from rest_framework.throttling import UserRateThrottle, AnonRateThrottle

class BiometricRateThrottle(UserRateThrottle):
    """
    Prevents CPU exhaustion and DoS attacks on resource-heavy biometric endpoints
    (dlib 128-dim face vector generation, WebAuthn verification).
    """
    scope = 'biometric'
    rate = '20/minute'

class AuthAnonRateThrottle(AnonRateThrottle):
    """
    Prevents brute force credential stuffing on login / auth endpoints.
    """
    scope = 'auth_anon'
    rate = '30/minute'

class HandshakeRateThrottle(UserRateThrottle):
    """
    Throttles high-frequency dynamic QR scans and handshake attempts.
    """
    scope = 'handshake'
    rate = '120/minute'

class AdminRateThrottle(UserRateThrottle):
    """
    Guards administrative operations, tenant provisioning, and telemetry queries.
    Strictly restricts high-frequency requests on admin dashboard APIs.
    """
    scope = 'admin'
    rate = '120/minute'

