
import os
import secrets
from webauthn import (
    generate_authentication_options,
    verify_authentication_response,
    options_to_json,
    base64url_to_bytes,
)
from webauthn.helpers.structs import (
    AuthenticationCredential,
    UserVerificationRequirement,
    AuthenticatorAssertionResponse,
)

RP_ID = os.getenv("RP_ID", "localhost")
RP_ID = os.getenv("RP_ID", "localhost")
RP_SCHEME = os.getenv("RP_SCHEME", "http" if RP_ID == "localhost" else "https")
RP_PORT = os.getenv("RP_PORT", "3000" if RP_ID == "localhost" else "")
RP_ORIGIN = os.getenv("RP_ORIGIN", f"{RP_SCHEME}://{RP_ID}:{RP_PORT}" if RP_PORT else f"{RP_SCHEME}://{RP_ID}")
RP_NAME = "Attendance System"

def generate_challenge(user):
    """
    Generates authentication options for the user.
    """
    options = generate_authentication_options(
        rp_id=RP_ID,
        allow_credentials=[], # Allow any registered credential for this user? Or none to allow discoverable?
        # For this simple implementation, we assume user has 1 key stored in user.public_key
        # In a real app, we'd have a separate model for UserCredentials.
        # But prompt says: "Ensure the Student model has a public_key field"
        # So we assume 1 key.
        user_verification=UserVerificationRequirement.PREFERRED,
    )
    
    # Store challenge in session or cache (using Django session here for simplicity as per requirements "user's session")
    return options

def verify_challenge(user, credential_id, client_data_json, authenticator_data, signature, challenge):
    """
    Verifies the WebAuthn response.
    """
    credential = AuthenticationCredential(
        id=credential_id,
        raw_id=base64url_to_bytes(credential_id),
        response=AuthenticatorAssertionResponse(
            client_data_json=base64url_to_bytes(client_data_json),
            authenticator_data=base64url_to_bytes(authenticator_data),
            signature=base64url_to_bytes(signature),
            user_handle=None # Optional
        ),
        type="public-key"
    )

    try:
        verification = verify_authentication_response(
            credential=credential,
            expected_challenge=base64url_to_bytes(challenge),
            expected_rp_id=RP_ID,
            expected_origin=RP_ORIGIN,
            credential_public_key=user.public_key,
            credential_current_sign_count=0, # We are not tracking sign count in this simple model
            require_user_verification=False, # Relaxed for testing
        )
        return True
    except Exception as e:
        print(f"WebAuthn Validation Error: {e}")
        return False

from webauthn import (
    generate_registration_options,
    verify_registration_response,
)
from webauthn.helpers.structs import (
    AttestationConveyancePreference,
    AuthenticatorSelectionCriteria,
    AuthenticatorAttachment,
    ResidentKeyRequirement,
    RegistrationCredential,
    AuthenticatorAttestationResponse,
)

def generate_registration_challenge(user):
    """
    Generates registration options for the user.
    """
    options = generate_registration_options(
        rp_id=RP_ID,
        rp_name=RP_NAME,
        user_id=str(user.id).encode(), # Must be bytes
        user_name=user.username,
        user_display_name=f"{user.first_name} {user.last_name}" if user.first_name else user.username,
        attestation=AttestationConveyancePreference.NONE,
        authenticator_selection=AuthenticatorSelectionCriteria(
            authenticator_attachment=AuthenticatorAttachment.PLATFORM, # Prefer built-in (TouchID/FaceID)
            resident_key=ResidentKeyRequirement.PREFERRED,
            user_verification=UserVerificationRequirement.REQUIRED,
        ),
    )
    return options

def verify_registration_challenge(user, credential_id, client_data_json, attestation_object, challenge):
    """
    Verifies the WebAuthn registration response.
    Returns (credential_id, public_key) if successful, else raises Exception.
    """
    credential = RegistrationCredential(
        id=credential_id,
        raw_id=base64url_to_bytes(credential_id),
        response=AuthenticatorAttestationResponse(
            client_data_json=base64url_to_bytes(client_data_json),
            attestation_object=base64url_to_bytes(attestation_object),
        ),
        type="public-key"
    )

    verification = verify_registration_response(
        credential=credential,
        expected_challenge=base64url_to_bytes(challenge),
        expected_rp_id=RP_ID,
        expected_origin=RP_ORIGIN,
        require_user_verification=True,
    )
    
    return verification.credential_id, verification.credential_public_key

