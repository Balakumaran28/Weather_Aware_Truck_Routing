from rest_framework import serializers


class RouteAnalyzeRequestSerializer(serializers.Serializer):
    origin = serializers.CharField(max_length=255, min_length=2)
    destination = serializers.CharField(max_length=255, min_length=2)
    departure_date = serializers.DateField()
    departure_time = serializers.TimeField()
    load_weight_lb = serializers.FloatField(min_value=0.0, max_value=200000.0)
    checkpoint_interval_miles = serializers.ChoiceField(choices=[10, 25, 50])
    origin_lat = serializers.FloatField(required=False, allow_null=True, min_value=-90.0, max_value=90.0)
    origin_lon = serializers.FloatField(required=False, allow_null=True, min_value=-180.0, max_value=180.0)
    destination_lat = serializers.FloatField(required=False, allow_null=True, min_value=-90.0, max_value=90.0)
    destination_lon = serializers.FloatField(required=False, allow_null=True, min_value=-180.0, max_value=180.0)
