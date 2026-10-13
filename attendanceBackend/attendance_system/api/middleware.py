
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
        request.tenant = None
        try:
            from .models import Tenant
            if getattr(request, 'user', None) and request.user.is_authenticated and getattr(request.user, 'tenant_id', None):
                request.tenant = request.user.tenant
            else:
                tenant_code = request.headers.get('X-Tenant') or request.headers.get('X-Tenant-Id')
                
                if tenant_code:
                    tenant = Tenant.objects.filter(code__iexact=tenant_code, is_active=True).first()
                    if not tenant:
                        tenant = Tenant.objects.filter(subdomain__iexact=tenant_code, is_active=True).first()
                    request.tenant = tenant
                else:
                    try:
                        host = request.get_host().split(':')[0]
                    except Exception:
                        host = ''
                    parts = host.split('.')
                    if len(parts) > 2:
                        subdomain = parts[0].lower()
                        # Skip matching cloud platforms / deployment URLs as tenant subdomains
                        cloud_domains = ('qrcodeattendance', 'railway', 'up', 'vercel', 'localhost', '127', 'app', 'api', 'admin')
                        if not any(subdomain.startswith(c) for c in cloud_domains):
                            request.tenant = Tenant.objects.filter(subdomain__iexact=subdomain, is_active=True).first()
        except Exception:
            request.tenant = None

        return self.get_response(request)

