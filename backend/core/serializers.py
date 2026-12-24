from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers
from rest_framework.exceptions import APIException
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import (
    Delivery,
    Donor,
    Feedback,
    FoodDonation,
    FoodMatch,
    FoodRequest,
    NGO,
    Notification,
    User,
    Volunteer,
    VolunteerLocation,
)


class EmailNotVerifiedError(APIException):
    status_code = 403
    default_detail = "Please verify your email address before signing in."
    default_code = "email_not_verified"

    def __init__(self, email=""):
        self.payload = {
            "detail": "Please verify your email address before signing in.",
            "code": "email_not_verified",
            "email": email,
        }
        super().__init__(detail=self.payload)


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    email = serializers.EmailField(required=False, write_only=True)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields[self.username_field].required = False

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["role"] = user.role
        token["full_name"] = user.full_name
        return token

    def validate(self, attrs):
        identifier = (attrs.get(self.username_field) or attrs.get("email") or "").strip()
        if not identifier:
            raise serializers.ValidationError(
                {"detail": "Please enter your username or email."}
            )

        user_by_username = User.objects.filter(**{self.username_field: identifier}).first()
        if not user_by_username:
            user_by_email = User.objects.filter(email__iexact=identifier).first()
            if user_by_email:
                identifier = getattr(user_by_email, self.username_field)

        attrs[self.username_field] = identifier
        data = super().validate(attrs)
        if not self.user.is_email_verified:
            raise EmailNotVerifiedError(email=self.user.email)
        data["user"] = UserSerializer(self.user).data
        return data


class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField()


class ResetPasswordSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, min_length=6)

    def validate_new_password(self, value):
        try:
            validate_password(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages))
        return value


class VerifyEmailSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()


class ResendVerificationSerializer(serializers.Serializer):
    email = serializers.EmailField()


class DonorProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = Donor
        fields = [
            "id",
            "organization_name",
            "donor_type",
            "address",
            "city",
            "pincode",
            "latitude",
            "longitude",
            "maps_link",
            "fssai_license",
            "total_donations_count",
            "total_packets_donated",
        ]


class NGOProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = NGO
        fields = [
            "id",
            "organization_name",
            "registration_number",
            "description",
            "address",
            "city",
            "pincode",
            "latitude",
            "longitude",
            "maps_link",
            "required_quantity",
            "preferred_categories",
            "serving_capacity",
            "is_accepting_donations",
            "total_received_packets",
        ]


class VolunteerProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = Volunteer
        fields = [
            "id",
            "vehicle_type",
            "vehicle_number",
            "city",
            "availability_status",
            "current_latitude",
            "current_longitude",
            "last_location_update",
            "is_tracking_enabled",
            "completed_deliveries",
            "rating",
        ]


class UserSerializer(serializers.ModelSerializer):
    donor_profile = DonorProfileSerializer(read_only=True)
    ngo_profile = NGOProfileSerializer(read_only=True)
    volunteer_profile = VolunteerProfileSerializer(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "full_name",
            "phone",
            "role",
            "is_email_verified",
            "is_verified",
            "date_joined",
            "donor_profile",
            "ngo_profile",
            "volunteer_profile",
        ]


ADMIN_PROFILE_FIELDS = {
    "donor": ("organization_name", "donor_type", "address", "city", "pincode", "fssai_license"),
    "ngo": (
        "organization_name",
        "registration_number",
        "description",
        "address",
        "city",
        "pincode",
        "required_quantity",
        "serving_capacity",
        "is_accepting_donations",
    ),
    "volunteer": ("vehicle_type", "vehicle_number", "city", "availability_status"),
}


class AdminUserUpdateSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150, required=False)
    email = serializers.EmailField(required=False)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    organization_name = serializers.CharField(max_length=200, required=False)
    donor_type = serializers.ChoiceField(
        choices=Donor.DONOR_TYPE_CHOICES, required=False
    )
    fssai_license = serializers.CharField(max_length=100, required=False, allow_blank=True)
    registration_number = serializers.CharField(max_length=100, required=False, allow_blank=True)
    description = serializers.CharField(required=False, allow_blank=True)
    address = serializers.CharField(required=False)
    city = serializers.CharField(max_length=100, required=False)
    pincode = serializers.CharField(max_length=12, required=False, allow_blank=True)
    required_quantity = serializers.IntegerField(required=False, min_value=1)
    serving_capacity = serializers.IntegerField(required=False, min_value=1)
    is_accepting_donations = serializers.BooleanField(required=False)
    vehicle_type = serializers.ChoiceField(
        choices=Volunteer.VEHICLE_CHOICES, required=False
    )
    vehicle_number = serializers.CharField(max_length=40, required=False, allow_blank=True)
    availability_status = serializers.ChoiceField(
        choices=Volunteer.STATUS_CHOICES, required=False
    )

    @transaction.atomic
    def update(self, instance, validated_data):
        account_fields = ("full_name", "email", "phone")
        changed_account_fields = []
        for field in account_fields:
            if field in validated_data:
                setattr(instance, field, validated_data.pop(field))
                changed_account_fields.append(field)
        if changed_account_fields:
            instance.save(update_fields=changed_account_fields)

        profile = getattr(instance, f"{instance.role}_profile", None)
        if profile:
            fields = ADMIN_PROFILE_FIELDS.get(instance.role, ())
            changed_fields = []
            for field in fields:
                if field in validated_data:
                    setattr(profile, field, validated_data[field])
                    changed_fields.append(field)
            if changed_fields:
                profile.save(update_fields=changed_fields)
        return instance

    def validate_email(self, value):
        users = User.objects.filter(email__iexact=value).exclude(pk=self.instance.pk)
        if users.exists():
            raise serializers.ValidationError("Email is already registered.")
        return value

    def validate(self, attrs):
        profile_fields = set(ADMIN_PROFILE_FIELDS.get(self.instance.role, ()))
        allowed_fields = {"full_name", "email", "phone"} | profile_fields
        invalid_fields = set(self.initial_data) - allowed_fields
        if invalid_fields:
            raise serializers.ValidationError(
                {field: "This field cannot be updated for this account." for field in invalid_fields}
            )
        if profile_fields.intersection(attrs) and not hasattr(self.instance, f"{self.instance.role}_profile"):
            raise serializers.ValidationError({"detail": "This user does not have a profile to update."})
        return attrs


class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=6)
    full_name = serializers.CharField(max_length=150)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    role = serializers.ChoiceField(choices=["donor", "ngo", "volunteer"])

    # Role-specific optional fields
    organization_name = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
    donor_type = serializers.ChoiceField(
        choices=["restaurant", "hotel", "event_hall", "caterer", "individual"],
        required=False,
        default="restaurant",
    )
    address = serializers.CharField(required=False, allow_blank=True, default="Bhubaneswar, Odisha")
    city = serializers.CharField(max_length=100, required=False, default="Bhubaneswar")
    pincode = serializers.CharField(max_length=12, required=False, allow_blank=True, default="751001")
    latitude = serializers.DecimalField(max_digits=9, decimal_places=6, required=False, allow_null=True)
    longitude = serializers.DecimalField(max_digits=9, decimal_places=6, required=False, allow_null=True)
    maps_link = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    required_quantity = serializers.IntegerField(required=False, default=40, min_value=1)
    preferred_categories = serializers.ListField(
        child=serializers.CharField(), required=False, default=list
    )
    serving_capacity = serializers.IntegerField(required=False, default=100, min_value=1)
    registration_number = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    vehicle_type = serializers.ChoiceField(
        choices=["bicycle", "bike", "scooter", "car", "van"],
        required=False,
        default="bike",
    )
    vehicle_number = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")

    def validate_username(self, value):
        if User.objects.filter(username=value).exists():
            raise serializers.ValidationError("Username already exists.")
        return value

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("Email is already registered.")
        return value

    @transaction.atomic
    def create(self, validated_data):
        role = validated_data["role"]
        user = User.objects.create_user(
            username=validated_data["username"],
            email=validated_data["email"],
            password=validated_data["password"],
            full_name=validated_data["full_name"],
            phone=validated_data.get("phone", ""),
            role=role,
            # New public signups must verify their email address before signing in.
            is_email_verified=False,
            # Auto-approve org profile in demo-friendly mode; Admin can still toggle from Admin Dashboard.
            is_verified=True,
        )

        lat = validated_data.get("latitude") or 20.2961
        lng = validated_data.get("longitude") or 85.8245

        if role == "donor":
            Donor.objects.create(
                user=user,
                organization_name=validated_data.get("organization_name") or user.full_name,
                donor_type=validated_data.get("donor_type", "restaurant"),
                address=validated_data.get("address") or "Bhubaneswar, Odisha",
                city=validated_data.get("city", "Bhubaneswar"),
                pincode=validated_data.get("pincode", "751001"),
                latitude=lat,
                longitude=lng,
                maps_link=validated_data.get("maps_link", ""),
            )
        elif role == "ngo":
            NGO.objects.create(
                user=user,
                organization_name=validated_data.get("organization_name") or user.full_name,
                registration_number=validated_data.get("registration_number", ""),
                address=validated_data.get("address") or "Bhubaneswar, Odisha",
                city=validated_data.get("city", "Bhubaneswar"),
                pincode=validated_data.get("pincode", "751001"),
                latitude=lat,
                longitude=lng,
                maps_link=validated_data.get("maps_link", ""),
                required_quantity=validated_data.get("required_quantity", 40),
                preferred_categories=validated_data.get("preferred_categories") or ["all"],
                serving_capacity=validated_data.get("serving_capacity", 100),
            )
        elif role == "volunteer":
            Volunteer.objects.create(
                user=user,
                vehicle_type=validated_data.get("vehicle_type", "bike"),
                vehicle_number=validated_data.get("vehicle_number", ""),
                city=validated_data.get("city", "Bhubaneswar"),
                availability_status="available",
                current_latitude=lat,
                current_longitude=lng,
            )
        return user


class FoodMatchSerializer(serializers.ModelSerializer):
    ngo_name = serializers.CharField(source="ngo.organization_name", read_only=True)
    ngo_address = serializers.CharField(source="ngo.address", read_only=True)
    ngo_required_quantity = serializers.IntegerField(source="ngo.required_quantity", read_only=True)
    ngo_latitude = serializers.DecimalField(source="ngo.latitude", max_digits=9, decimal_places=6, read_only=True)
    ngo_longitude = serializers.DecimalField(source="ngo.longitude", max_digits=9, decimal_places=6, read_only=True)

    class Meta:
        model = FoodMatch
        fields = [
            "id",
            "donation",
            "ngo",
            "ngo_name",
            "ngo_address",
            "ngo_required_quantity",
            "ngo_latitude",
            "ngo_longitude",
            "match_score",
            "distance_km",
            "estimated_eta_minutes",
            "quantity_fit_score",
            "distance_score",
            "category_score",
            "urgency_score",
            "rank_position",
            "reason",
            "is_selected",
            "created_at",
        ]


class FoodDonationSerializer(serializers.ModelSerializer):
    donor_name = serializers.CharField(source="donor.organization_name", read_only=True)
    donor_phone = serializers.CharField(source="donor.user.phone", read_only=True)
    is_expired = serializers.BooleanField(read_only=True)
    minutes_remaining = serializers.IntegerField(read_only=True)
    top_match = serializers.SerializerMethodField()
    request_count = serializers.IntegerField(source="requests.count", read_only=True)
    delivery_id = serializers.SerializerMethodField()
    tracking_code = serializers.SerializerMethodField()

    class Meta:
        model = FoodDonation
        fields = [
            "id",
            "donor",
            "donor_name",
            "donor_phone",
            "food_name",
            "description",
            "food_category",
            "quantity_packets",
            "unit_label",
            "image",
            "prepared_at",
            "safe_until",
            "pickup_address",
            "city",
            "pincode",
            "latitude",
            "longitude",
            "maps_link",
            "status",
            "hygiene_confirmed",
            "is_expired",
            "minutes_remaining",
            "top_match",
            "request_count",
            "delivery_id",
            "tracking_code",
            "created_at",
        ]
        read_only_fields = ["donor", "status", "created_at"]

    def get_top_match(self, obj):
        match = obj.ai_matches.order_by("rank_position").first()
        if not match:
            return None
        return {
            "ngo_id": match.ngo_id,
            "ngo_name": match.ngo.organization_name,
            "match_score": float(match.match_score),
            "distance_km": float(match.distance_km),
        }

    def get_delivery_id(self, obj):
        delivery = getattr(obj, "delivery", None)
        return delivery.id if delivery else None

    def get_tracking_code(self, obj):
        delivery = getattr(obj, "delivery", None)
        return delivery.tracking_code if delivery else None


class FoodRequestSerializer(serializers.ModelSerializer):
    ngo_name = serializers.CharField(source="ngo.organization_name", read_only=True)
    ngo_phone = serializers.CharField(source="ngo.user.phone", read_only=True)
    donation_name = serializers.CharField(source="donation.food_name", read_only=True)
    donation_quantity = serializers.IntegerField(source="donation.quantity_packets", read_only=True)
    donation_status = serializers.CharField(source="donation.status", read_only=True)
    donor_name = serializers.CharField(source="donation.donor.organization_name", read_only=True)

    class Meta:
        model = FoodRequest
        fields = [
            "id",
            "donation",
            "donation_name",
            "donation_quantity",
            "donation_status",
            "donor_name",
            "ngo",
            "ngo_name",
            "ngo_phone",
            "requested_quantity",
            "notes",
            "delivery_address",
            "delivery_latitude",
            "delivery_longitude",
            "delivery_maps_link",
            "status",
            "created_at",
        ]
        read_only_fields = ["ngo", "donation", "status", "created_at"]


class DeliverySerializer(serializers.ModelSerializer):
    food_name = serializers.CharField(source="donation.food_name", read_only=True)
    food_category = serializers.CharField(source="donation.food_category", read_only=True)
    quantity_packets = serializers.IntegerField(source="donation.quantity_packets", read_only=True)
    unit_label = serializers.CharField(source="donation.unit_label", read_only=True)
    donor_name = serializers.CharField(source="donation.donor.organization_name", read_only=True)
    donor_phone = serializers.CharField(source="donation.donor.user.phone", read_only=True)
    ngo_name = serializers.CharField(source="ngo.organization_name", read_only=True)
    ngo_phone = serializers.CharField(source="ngo.user.phone", read_only=True)
    volunteer_name = serializers.CharField(source="volunteer.user.full_name", read_only=True, default=None)
    volunteer_phone = serializers.CharField(source="volunteer.user.phone", read_only=True, default=None)
    volunteer_vehicle = serializers.CharField(source="volunteer.vehicle_type", read_only=True, default=None)
    volunteer_latitude = serializers.DecimalField(
        source="volunteer.current_latitude", max_digits=9, decimal_places=6, read_only=True, default=None
    )
    volunteer_longitude = serializers.DecimalField(
        source="volunteer.current_longitude", max_digits=9, decimal_places=6, read_only=True, default=None
    )
    volunteer_last_seen = serializers.DateTimeField(source="volunteer.last_location_update", read_only=True, default=None)
    safe_until = serializers.DateTimeField(source="donation.safe_until", read_only=True)

    class Meta:
        model = Delivery
        fields = [
            "id",
            "tracking_code",
            "donation",
            "food_name",
            "food_category",
            "quantity_packets",
            "unit_label",
            "safe_until",
            "donor_name",
            "donor_phone",
            "ngo",
            "ngo_name",
            "ngo_phone",
            "volunteer",
            "volunteer_name",
            "volunteer_phone",
            "volunteer_vehicle",
            "volunteer_latitude",
            "volunteer_longitude",
            "volunteer_last_seen",
            "pickup_address",
            "pickup_latitude",
            "pickup_longitude",
            "delivery_address",
            "delivery_latitude",
            "delivery_longitude",
            "delivery_maps_link",
            "distance_to_pickup_km",
            "pickup_to_drop_km",
            "estimated_minutes",
            "assignment_method",
            "assignment_reason",
            "status",
            "proof_image",
            "assigned_at",
            "picked_up_at",
            "delivered_at",
            "created_at",
        ]


class VolunteerLocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = VolunteerLocation
        fields = ["id", "volunteer", "delivery", "latitude", "longitude", "accuracy_meters", "recorded_at"]


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "title", "message", "notification_type", "is_read", "related_entity_id", "created_at"]


class FeedbackSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.full_name", read_only=True)
    user_role = serializers.CharField(source="user.role", read_only=True)
    tracking_code = serializers.CharField(source="delivery.tracking_code", read_only=True, default=None)

    class Meta:
        model = Feedback
        fields = [
            "id",
            "user",
            "user_name",
            "user_role",
            "delivery",
            "tracking_code",
            "feedback_type",
            "rating",
            "comment",
            "admin_resolved",
            "created_at",
        ]
        read_only_fields = ["user", "admin_resolved", "created_at"]
