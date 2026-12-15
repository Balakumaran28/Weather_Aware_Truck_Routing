from django.urls import path
from routing.views import analyze_routes, geocode_search, health_check, recent_analyses

urlpatterns = [
    path("health/", health_check, name="health-check"),
    path("geocode/", geocode_search, name="geocode-search"),
    path("routes/analyze/", analyze_routes, name="analyze-routes"),
    path("routes/recent/", recent_analyses, name="recent-analyses"),
]
