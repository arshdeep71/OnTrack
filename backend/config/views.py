from django.shortcuts import redirect


def api_home(request):
    """Open the OnTrack landing page; backend endpoints stay under /api/."""
    return redirect('http://127.0.0.1:5183/')
