import logging
from django.conf import settings
from django.db import DatabaseError, connection
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response
from routing.models import RouteAnalysisRecord
from routing.serializers import RouteAnalyzeRequestSerializer
from routing.services.analysis import run_route_analysis
from routing.services.directions import DirectionsError
from routing.services.geocoding import GeocodingError, search_us_locations

logger = logging.getLogger(__name__)


@api_view(["GET"])
def health_check(request):
    try:
        connection.ensure_connection()
        db_status = "sqlite-ephemeral" if settings.IS_VERCEL else "sqlite-local"
        code = status.HTTP_200_OK
        overall = "ok"
    except DatabaseError:
        logger.exception("Database health check failed")
        db_status = "unavailable"
        code = status.HTTP_503_SERVICE_UNAVAILABLE
        overall = "degraded"
    return Response(
        {
            "status": overall,
            "service": "routeguard-api",
            "database": db_status,
            "persistence": "ephemeral" if settings.IS_VERCEL else "local",
        },
        status=code,
    )


@api_view(["GET"])
def geocode_search(request):
    query = request.query_params.get("q", "").strip()
    if len(query) < 2:
        return Response({"results": []}, status=status.HTTP_200_OK)
    try:
        results = search_us_locations(query, limit=5)
        return Response({"results": results}, status=status.HTTP_200_OK)
    except GeocodingError as exc:
        return Response({"error": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)


@api_view(["POST"])
def analyze_routes(request):
    serializer = RouteAnalyzeRequestSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(
            {"error": "Invalid route analysis parameters.", "details": serializer.errors},
            status=status.HTTP_400_BAD_REQUEST,
        )

    data = serializer.validated_data
    origin_coords = None
    if data.get("origin_lat") is not None and data.get("origin_lon") is not None:
        origin_coords = (data["origin_lat"], data["origin_lon"])

    destination_coords = None
    if data.get("destination_lat") is not None and data.get("destination_lon") is not None:
        destination_coords = (data["destination_lat"], data["destination_lon"])

    try:
        result = run_route_analysis(
            origin=data["origin"],
            destination=data["destination"],
            departure_date=data["departure_date"].isoformat(),
            departure_time=data["departure_time"].strftime("%H:%M:%S"),
            load_weight_lb=data["load_weight_lb"],
            checkpoint_interval_miles=data["checkpoint_interval_miles"],
            origin_coords=origin_coords,
            destination_coords=destination_coords,
        )
        return Response(result, status=status.HTTP_200_OK)
    except GeocodingError as exc:
        return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
    except DirectionsError as exc:
        return Response({"error": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)
    except Exception:
        logger.exception("Unexpected error during route analysis")
        return Response(
            {"error": "An unexpected error occurred while analyzing routes."},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


@api_view(["GET"])
def recent_analyses(request):
    try:
        records = RouteAnalysisRecord.objects.all()[:10]
        items = [
            {
                "id": r.id,
                "origin": r.origin_query,
                "destination": r.destination_query,
                "departure_datetime": r.departure_datetime.isoformat(),
                "load_weight_lb": r.load_weight_lb,
                "checkpoint_interval_miles": r.checkpoint_interval_miles,
                "recommended_route_id": r.recommended_route_id,
                "no_safe_route": r.no_safe_route,
                "created_at": r.created_at.isoformat(),
            }
            for r in records
        ]
    except DatabaseError:
        items = []
    return Response({"results": items}, status=status.HTTP_200_OK)
