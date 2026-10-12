
from channels.db import database_sync_to_async
from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from rest_framework_simplejwt.tokens import AccessToken
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from urllib.parse import parse_qs

User = get_user_model()

@database_sync_to_async
def get_user(token_key):
    try:
        token = AccessToken(token_key)
        user_id = token['user_id']
        return User.objects.get(id=user_id)
    except (InvalidToken, TokenError, User.DoesNotExist):
        return AnonymousUser()

class JwtAuthMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        query_string = scope.get('query_string', b'').decode()
        query_params = parse_qs(query_string)
        token_key = query_params.get('token', [None])[0]

        if token_key:
            scope['user'] = await get_user(token_key)
        else:
            scope['user'] = AnonymousUser()
        
        return await self.app(scope, receive, send)

class TenantMiddleware:
    """
    Resolves the active tenant from the X-Tenant header or domain subdomain.
    Attaches request.tenant for downstream query scoping.
    """
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        from .models import Tenant
        tenant_code = request.headers.get('X-Tenant') or request.headers.get('X-Tenant-Id')
        
        tenant = None
        if tenant_code:
            tenant = Tenant.objects.filter(code__iexact=tenant_code, is_active=True).first()
            if not tenant:
                tenant = Tenant.objects.filter(subdomain__iexact=tenant_code, is_active=True).first()
        else:
            host = request.get_host().split(':')[0]
            parts = host.split('.')
            if len(parts) > 2:
                subdomain = parts[0]
                tenant = Tenant.objects.filter(subdomain__iexact=subdomain, is_active=True).first()

        request.tenant = tenant
        return self.get_response(request)

