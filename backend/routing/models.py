from django.db import models


class RouteAnalysisRecord(models.Model):
    origin_query = models.CharField(max_length=255)
    destination_query = models.CharField(max_length=255)
    departure_datetime = models.DateTimeField()
    load_weight_lb = models.FloatField()
    checkpoint_interval_miles = models.IntegerField()
    recommended_route_id = models.CharField(max_length=64, null=True, blank=True)
    no_safe_route = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.origin_query} -> {self.destination_query} ({self.load_weight_lb} lb)"
