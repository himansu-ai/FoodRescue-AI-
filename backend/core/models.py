import uuid
from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone


class User(AbstractUser):
    """Table 1: users — Authentication & role-based access control."""

    ROLE_CHOICES = [
        ("donor", "Donor"),
        ("ngo", "NGO"),
        ("volunteer", "Volunteer"),
        ("admin", "Admin"),
    ]

    full_name = models.CharField(max_length=150)
    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=20, blank=True, default="")
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default="donor")
    is_email_verified = models.BooleanField(default=True)
    is_verified = models.BooleanField(default=False)

    REQUIRED_FIELDS = ["email", "full_name"]

    class Meta:
        db_table = "users"
        indexes = [
            models.Index(fields=["role"]),
            models.Index(fields=["email"]),
        ]

    def __str__(self):
        return f"{self.full_name} ({self.role})"


class Donor(models.Model):
    """Table 2: donors — Restaurants, hotels, marriage halls, individuals."""

    DONOR_TYPE_CHOICES = [
        ("restaurant", "Restaurant"),
        ("hotel", "Hotel"),
        ("event_hall", "Marriage / Event Hall"),
        ("caterer", "Caterer"),
        ("individual", "Individual"),
    ]

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="donor_profile")
    organization_name = models.CharField(max_length=200)
    donor_type = models.CharField(max_length=30, choices=DONOR_TYPE_CHOICES, default="restaurant")
    address = models.TextField()
    city = models.CharField(max_length=100, default="Bhubaneswar")
    pincode = models.CharField(max_length=12, blank=True, default="")
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    maps_link = models.CharField(max_length=500, blank=True, default="")
    fssai_license = models.CharField(max_length=100, blank=True, default="")
    total_donations_count = models.PositiveIntegerField(default=0)
    total_packets_donated = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "donors"

    def __str__(self):
        return self.organization_name


class NGO(models.Model):
    """Table 3: ngos — Charitable organisations receiving surplus food."""

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="ngo_profile")
    organization_name = models.CharField(max_length=200)
    registration_number = models.CharField(max_length=100, blank=True, default="")
    description = models.TextField(blank=True, default="")
    address = models.TextField()
    city = models.CharField(max_length=100, default="Bhubaneswar")
    pincode = models.CharField(max_length=12, blank=True, default="")
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    maps_link = models.CharField(max_length=500, blank=True, default="")
    required_quantity = models.PositiveIntegerField(default=30)
    preferred_categories = models.JSONField(default=list)
    serving_capacity = models.PositiveIntegerField(default=100)
    is_accepting_donations = models.BooleanField(default=True)
    total_received_packets = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "ngos"
        verbose_name = "NGO"
        verbose_name_plural = "NGOs"

    def __str__(self):
        return self.organization_name


class Volunteer(models.Model):
    """Table 4: volunteers — Delivery agents with real-time GPS tracking."""

    VEHICLE_CHOICES = [
        ("bicycle", "Bicycle"),
        ("bike", "Motorbike"),
        ("scooter", "Scooter"),
        ("car", "Car"),
        ("van", "Van"),
    ]
    STATUS_CHOICES = [
        ("available", "Available"),
        ("busy", "Busy"),
        ("offline", "Offline"),
    ]

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="volunteer_profile")
    vehicle_type = models.CharField(max_length=20, choices=VEHICLE_CHOICES, default="bike")
    vehicle_number = models.CharField(max_length=40, blank=True, default="")
    city = models.CharField(max_length=100, default="Bhubaneswar")
    availability_status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="offline")
    current_latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    current_longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    last_location_update = models.DateTimeField(null=True, blank=True)
    is_tracking_enabled = models.BooleanField(default=False)
    completed_deliveries = models.PositiveIntegerField(default=0)
    rating = models.DecimalField(max_digits=3, decimal_places=2, default=5.00)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "volunteers"

    def __str__(self):
        return f"{self.user.full_name} ({self.availability_status})"


class FoodDonation(models.Model):
    """Table 5: food_donations — Surplus food posted by donors."""

    CATEGORY_CHOICES = [
        ("vegetarian", "Vegetarian"),
        ("non_vegetarian", "Non-Vegetarian"),
        ("vegan", "Vegan"),
        ("packaged", "Packaged"),
        ("bakery", "Bakery"),
        ("mixed", "Mixed"),
    ]
    STATUS_CHOICES = [
        ("available", "Available"),
        ("matched", "Matched"),
        ("assigned", "Assigned"),
        ("picked_up", "Picked Up"),
        ("delivered", "Delivered"),
        ("expired", "Expired"),
        ("cancelled", "Cancelled"),
    ]

    donor = models.ForeignKey(Donor, on_delete=models.CASCADE, related_name="donations")
    food_name = models.CharField(max_length=200)
    description = models.TextField(blank=True, default="")
    food_category = models.CharField(max_length=30, choices=CATEGORY_CHOICES, default="vegetarian")
    quantity_packets = models.PositiveIntegerField()
    unit_label = models.CharField(max_length=40, default="packets")
    image = models.ImageField(upload_to="donations/", null=True, blank=True)
    prepared_at = models.DateTimeField(default=timezone.now)
    safe_until = models.DateTimeField()
    pickup_address = models.TextField()
    city = models.CharField(max_length=100, default="Bhubaneswar")
    pincode = models.CharField(max_length=12, blank=True, default="")
    latitude = models.DecimalField(max_digits=9, decimal_places=6)
    longitude = models.DecimalField(max_digits=9, decimal_places=6)
    maps_link = models.CharField(max_length=500, blank=True, default="")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="available")
    hygiene_confirmed = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "food_donations"
        ordering = ["-created_at"]

    @property
    def is_expired(self):
        return timezone.now() >= self.safe_until

    @property
    def minutes_remaining(self):
        delta = (self.safe_until - timezone.now()).total_seconds() / 60.0
        return max(0, int(delta))

    def __str__(self):
        return f"{self.food_name} ({self.quantity_packets} {self.unit_label})"


class FoodRequest(models.Model):
    """Table 6: food_requests — Requests submitted by NGOs."""

    STATUS_CHOICES = [
        ("pending", "Pending"),
        ("accepted", "Accepted"),
        ("rejected", "Rejected"),
        ("cancelled", "Cancelled"),
        ("completed", "Completed"),
    ]

    donation = models.ForeignKey(FoodDonation, on_delete=models.CASCADE, related_name="requests")
    ngo = models.ForeignKey(NGO, on_delete=models.CASCADE, related_name="food_requests")
    requested_quantity = models.PositiveIntegerField()
    notes = models.TextField(blank=True, default="")
    delivery_address = models.TextField(blank=True, default="")
    delivery_latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    delivery_longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    delivery_maps_link = models.CharField(max_length=500, blank=True, default="")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "food_requests"
        unique_together = ("donation", "ngo")
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.ngo.organization_name} → {self.donation.food_name}"


class FoodMatch(models.Model):
    """Table 7: food_matches — AI Smart Matching score breakdowns."""

    donation = models.ForeignKey(FoodDonation, on_delete=models.CASCADE, related_name="ai_matches")
    ngo = models.ForeignKey(NGO, on_delete=models.CASCADE, related_name="ai_matches")
    match_score = models.DecimalField(max_digits=5, decimal_places=2)
    distance_km = models.DecimalField(max_digits=7, decimal_places=2)
    estimated_eta_minutes = models.PositiveIntegerField(default=15)
    quantity_fit_score = models.DecimalField(max_digits=5, decimal_places=2, default=0.00)
    distance_score = models.DecimalField(max_digits=5, decimal_places=2, default=0.00)
    category_score = models.DecimalField(max_digits=5, decimal_places=2, default=0.00)
    urgency_score = models.DecimalField(max_digits=5, decimal_places=2, default=0.00)
    rank_position = models.PositiveIntegerField(default=1)
    reason = models.TextField()
    is_selected = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "food_matches"
        unique_together = ("donation", "ngo")
        ordering = ["rank_position", "-match_score"]

    def __str__(self):
        return f"#{self.rank_position} {self.ngo.organization_name} ({self.match_score})"


def generate_tracking_code():
    return f"FR-{uuid.uuid4().hex[:8].upper()}"


class Delivery(models.Model):
    """Table 8: deliveries — Automatic AI volunteer assignments & live status."""

    STATUS_CHOICES = [
        ("pending_assignment", "Pending Assignment"),
        ("assigned", "Assigned"),
        ("heading_to_pickup", "Heading to Pickup"),
        ("picked_up", "Picked Up"),
        ("in_transit", "In Transit"),
        ("delivered", "Delivered"),
        ("cancelled", "Cancelled"),
    ]
    METHOD_CHOICES = [
        ("ai_auto", "AI Automatic Assignment"),
        ("manual_admin", "Manual Admin Assignment"),
    ]

    tracking_code = models.CharField(max_length=32, unique=True, default=generate_tracking_code)
    donation = models.OneToOneField(FoodDonation, on_delete=models.CASCADE, related_name="delivery")
    request = models.ForeignKey(FoodRequest, on_delete=models.SET_NULL, null=True, blank=True, related_name="deliveries")
    ngo = models.ForeignKey(NGO, on_delete=models.CASCADE, related_name="deliveries")
    volunteer = models.ForeignKey(Volunteer, on_delete=models.SET_NULL, null=True, blank=True, related_name="deliveries")
    pickup_address = models.TextField()
    pickup_latitude = models.DecimalField(max_digits=9, decimal_places=6)
    pickup_longitude = models.DecimalField(max_digits=9, decimal_places=6)
    delivery_address = models.TextField()
    delivery_latitude = models.DecimalField(max_digits=9, decimal_places=6)
    delivery_longitude = models.DecimalField(max_digits=9, decimal_places=6)
    delivery_maps_link = models.CharField(max_length=500, blank=True, default="")
    distance_to_pickup_km = models.DecimalField(max_digits=7, decimal_places=2, null=True, blank=True)
    pickup_to_drop_km = models.DecimalField(max_digits=7, decimal_places=2, null=True, blank=True)
    estimated_minutes = models.PositiveIntegerField(null=True, blank=True)
    assignment_method = models.CharField(max_length=20, choices=METHOD_CHOICES, default="ai_auto")
    assignment_reason = models.TextField(blank=True, default="")
    status = models.CharField(max_length=25, choices=STATUS_CHOICES, default="pending_assignment")
    proof_image = models.ImageField(upload_to="proofs/", null=True, blank=True)
    assigned_at = models.DateTimeField(null=True, blank=True)
    picked_up_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "deliveries"
        verbose_name_plural = "Deliveries"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.tracking_code} ({self.status})"


class VolunteerLocation(models.Model):
    """Table 9: volunteer_locations — Real-time GPS location history."""

    volunteer = models.ForeignKey(Volunteer, on_delete=models.CASCADE, related_name="location_history")
    delivery = models.ForeignKey(Delivery, on_delete=models.SET_NULL, null=True, blank=True, related_name="route_points")
    latitude = models.DecimalField(max_digits=9, decimal_places=6)
    longitude = models.DecimalField(max_digits=9, decimal_places=6)
    accuracy_meters = models.DecimalField(max_digits=7, decimal_places=2, null=True, blank=True)
    recorded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "volunteer_locations"
        ordering = ["-recorded_at"]


class Notification(models.Model):
    """Table 10: notifications — In-app alerts & expiry warnings."""

    TYPE_CHOICES = [
        ("match", "AI Match"),
        ("request", "Food Request"),
        ("assignment", "Volunteer Assignment"),
        ("delivery", "Delivery Update"),
        ("expiry_alert", "Expiry Alert"),
        ("verification", "Verification"),
        ("system", "System"),
    ]

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="notifications")
    title = models.CharField(max_length=200)
    message = models.TextField()
    notification_type = models.CharField(max_length=20, choices=TYPE_CHOICES, default="system")
    is_read = models.BooleanField(default=False)
    related_entity_id = models.BigIntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "notifications"
        ordering = ["-created_at"]


class Feedback(models.Model):
    """Table 11: feedback — Ratings, delivery feedback, and complaints."""

    TYPE_CHOICES = [
        ("rating", "Rating"),
        ("complaint", "Complaint"),
        ("suggestion", "Suggestion"),
    ]

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="feedbacks")
    delivery = models.ForeignKey(Delivery, on_delete=models.SET_NULL, null=True, blank=True, related_name="feedbacks")
    feedback_type = models.CharField(max_length=20, choices=TYPE_CHOICES, default="rating")
    rating = models.PositiveSmallIntegerField(default=5)
    comment = models.TextField()
    admin_resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "feedback"
        ordering = ["-created_at"]
