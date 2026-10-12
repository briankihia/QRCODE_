
import os
import django
from django.urls import resolve, reverse, get_resolver

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'attendance_system.settings')
django.setup()

def list_urls(lis, acc=None):
    if acc is None:
        acc = []
    if not lis:
        return
    for l in lis:
        if hasattr(l, 'url_patterns'):
            list_urls(l.url_patterns, acc + [str(l.pattern)])
        else:
            print(''.join(acc) + str(l.pattern))

print("Is /api/auth/profile/ resolvable?")
try:
    match = resolve('/api/auth/profile/')
    print(f"Match: {match}")
    print(f"View: {match.func.view_class}")
except Exception as e:
    print(f"Error resolving: {e}")

print("\nAll patterns:")
list_urls(get_resolver().url_patterns)
