import urllib.request
from datetime import timedelta
from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.db.models import Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import permissions, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from rest_framework_simplejwt.views import TokenObtainPairView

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
from .permissions import IsAdminUserRole, IsDonor, IsNGO, IsVolunteer
from .serializers import (
    CustomTokenObtainPairSerializer,
    AdminUserUpdateSerializer,
    DeliverySerializer,
    EmailNotVerifiedError,
    FeedbackSerializer,
    FoodDonationSerializer,
    FoodMatchSerializer,
    FoodRequestSerializer,
    ForgotPasswordSerializer,
    NGOProfileSerializer,
    NotificationSerializer,
    RegisterSerializer,
    ResendVerificationSerializer,
    ResetPasswordSerializer,
    UserSerializer,
    VerifyEmailSerializer,
    VolunteerLocationSerializer,
    VolunteerProfileSerializer,
)
from .services import (
    auto_assign_delivery,
    broadcast_event,
    create_notification,
    email_verification_token_generator,
    run_ai_ngo_matching,
    send_verification_email,
)


class LoginView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer

    def post(self, request, *args, **kwargs):
        try:
            return super().post(request, *args, **kwargs)
        except EmailNotVerifiedError as exc:
            return Response(exc.payload, status=status.HTTP_403_FORBIDDEN)


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def forgot_password_view(request):
    serializer = ForgotPasswordSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    email = serializer.validated_data["email"].strip()

    user = User.objects.filter(email__iexact=email, is_active=True).first()
    if user:
        uid = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)
        reset_link = f"{settings.FRONTEND_URL}/reset-password?uid={uid}&token={token}"
        send_mail(
            subject="Reset your FoodRescue password",
            message=(
                f"Hi {user.full_name or user.username},\n\n"
                "We received a request to reset your FoodRescue password.\n"
                "Click the link below to set a new password (valid for 1 hour):\n\n"
                f"{reset_link}\n\n"
                "If you did not request this, you can safely ignore this email."
            ),
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            fail_silently=False,
        )

    return Response(
        {
            "detail": "If an account exists with that email, a password reset link has been sent."
        },
        status=status.HTTP_200_OK,
    )


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def reset_password_view(request):
    serializer = ResetPasswordSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)

    uid = serializer.validated_data["uid"]
    token = serializer.validated_data["token"]
    new_password = serializer.validated_data["new_password"]

    try:
        user_id = force_str(urlsafe_base64_decode(uid))
        user = User.objects.get(pk=user_id, is_active=True)
    except (TypeError, ValueError, OverflowError, User.DoesNotExist):
        return Response(
            {"detail": "This password reset link is invalid or has expired."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if not default_token_generator.check_token(user, token):
        return Response(
            {"detail": "This password reset link is invalid or has expired."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    user.set_password(new_password)
    user.save(update_fields=["password"])
    return Response(
        {"detail": "Password has been reset successfully. You can now sign in."},
        status=status.HTTP_200_OK,
    )


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def health_check(request):
    ai_status = "offline"
    try:
        with urllib.request.urlopen(f"{settings.FASTAPI_URL}/health", timeout=2) as resp:
            if resp.status == 200:
                ai_status = "healthy"
    except Exception:
        ai_status = "fallback_active"
    return Response(
        {
            "django": "healthy",
            "database_engine": settings.DB_ENGINE,
            "fastapi_ai": ai_status,
            "timestamp": timezone.now().isoformat(),
        }
    )


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def verify_email_view(request):
    serializer = VerifyEmailSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)

    uid = serializer.validated_data["uid"]
    token = serializer.validated_data["token"]

    try:
        user_id = force_str(urlsafe_base64_decode(uid))
        user = User.objects.get(pk=user_id, is_active=True)
    except (TypeError, ValueError, OverflowError, User.DoesNotExist):
        return Response(
            {"detail": "This verification link is invalid or has expired."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if user.is_email_verified:
        return Response(
            {"detail": "Your email is already verified. You can sign in now."},
            status=status.HTTP_200_OK,
        )

    if not email_verification_token_generator.check_token(user, token):
        return Response(
            {"detail": "This verification link is invalid or has expired."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    user.is_email_verified = True
    user.save(update_fields=["is_email_verified"])
    return Response(
        {"detail": "Email verified successfully! You can now sign in."},
        status=status.HTTP_200_OK,
    )


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def resend_verification_view(request):
    serializer = ResendVerificationSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    email = serializer.validated_data["email"].strip()

    user = User.objects.filter(
        email__iexact=email, is_active=True, is_email_verified=False
    ).first()
    if user:
        send_verification_email(user)

    return Response(
        {
            "detail": "If an unverified account exists with that email, a new verification link has been sent."
        },
        status=status.HTTP_200_OK,
    )


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def register_view(request):
    serializer = RegisterSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    user = serializer.save()
    send_verification_email(user)
    return Response(
        {
            "requires_email_verification": True,
            "email": user.email,
            "detail": "Account created! Please check your email to verify your address before signing in.",
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["GET", "PATCH"])
@permission_classes([permissions.IsAuthenticated])
def me_view(request):
    user = request.user
    if request.method == "GET":
        return Response(UserSerializer(user).data)

    for field in ("full_name", "phone"):
        if field in request.data:
            setattr(user, field, request.data[field])
    user.save()

    if user.role == "ngo" and hasattr(user, "ngo_profile"):
        ngo = user.ngo_profile
        for field in (
            "organization_name",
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
        ):
            if field in request.data:
                setattr(ngo, field, request.data[field])
        ngo.save()
    elif user.role == "donor" and hasattr(user, "donor_profile"):
        donor = user.donor_profile
        for field in ("organization_name", "donor_type", "address", "city", "pincode", "latitude", "longitude", "maps_link"):
            if field in request.data:
                setattr(donor, field, request.data[field])
        donor.save()
    elif user.role == "volunteer" and hasattr(user, "volunteer_profile"):
        vol = user.volunteer_profile
        for field in ("vehicle_type", "vehicle_number", "city"):
            if field in request.data:
                setattr(vol, field, request.data[field])
        vol.save()

    return Response(UserSerializer(user).data)


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def public_overview(request):
    """Landing page real-time metrics."""
    delivered_packets = (
        FoodDonation.objects.filter(status="delivered").aggregate(total=Sum("quantity_packets"))["total"] or 0
    )
    active_donations = FoodDonation.objects.filter(status="available", safe_until__gt=timezone.now()).count()
    return Response(
        {
            "total_donors": Donor.objects.count(),
            "total_ngos": NGO.objects.count(),
            "total_volunteers": Volunteer.objects.count(),
            "available_volunteers": Volunteer.objects.filter(availability_status="available").count(),
            "total_donations": FoodDonation.objects.count(),
            "active_donations": active_donations,
            "completed_deliveries": Delivery.objects.filter(status="delivered").count(),
            "total_meals_rescued": delivered_packets,
        }
    )


@api_view(["GET", "POST"])
@permission_classes([permissions.AllowAny])
def donations_view(request):
    if request.method == "GET":
        qs = FoodDonation.objects.select_related("donor", "donor__user").prefetch_related("ai_matches", "requests")
        mine = request.query_params.get("mine")
        status_filter = request.query_params.get("status")
        category = request.query_params.get("category")
        city = request.query_params.get("city")

        if mine == "true" and request.user.is_authenticated and hasattr(request.user, "donor_profile"):
            qs = qs.filter(donor=request.user.donor_profile)
        elif not status_filter:
            qs = qs.filter(status__in=["available", "matched", "assigned", "picked_up"])

        if status_filter:
            qs = qs.filter(status=status_filter)
        if category and category != "all":
            qs = qs.filter(food_category=category)
        if city:
            qs = qs.filter(city__icontains=city)

        return Response(FoodDonationSerializer(qs, many=True).data)

    # POST requires Donor/Admin
    if not request.user.is_authenticated or request.user.role not in ("donor", "admin"):
        return Response({"detail": "Only donors can post food donations."}, status=status.HTTP_403_FORBIDDEN)

    donor = getattr(request.user, "donor_profile", None)
    if not donor:
        return Response({"detail": "Donor profile not found."}, status=status.HTTP_400_BAD_REQUEST)

    serializer = FoodDonationSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    donation = serializer.save(donor=donor)
    donor.total_donations_count += 1
    donor.total_packets_donated += donation.quantity_packets
    donor.save(update_fields=["total_donations_count", "total_packets_donated"])

    match_info = run_ai_ngo_matching(donation)
    return Response(
        {
            "donation": FoodDonationSerializer(donation).data,
            "ai_matching": {
                "source": match_info["source"],
                "is_safe_for_matching": match_info["is_safe_for_matching"],
                "safety_message": match_info["safety_message"],
                "minutes_remaining": match_info["minutes_remaining"],
                "matches": FoodMatchSerializer(match_info["matches"], many=True).data,
            },
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([permissions.IsAuthenticated])
def donation_detail_view(request, pk):
    donation = get_object_or_404(FoodDonation.objects.select_related("donor", "donor__user"), pk=pk)
    if request.method == "GET":
        return Response(FoodDonationSerializer(donation).data)

    if request.user.role != "admin" and donation.donor.user_id != request.user.id:
        return Response({"detail": "Not authorized."}, status=status.HTTP_403_FORBIDDEN)

    if request.method == "DELETE":
        donation.status = "cancelled"
        donation.save(update_fields=["status"])
        return Response({"status": "cancelled"})

    serializer = FoodDonationSerializer(donation, data=request.data, partial=True)
    serializer.is_valid(raise_exception=True)
    serializer.save()
    return Response(serializer.data)


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def expiring_soon_view(request):
    now = timezone.now()
    soon = now + timedelta(hours=2)
    qs = FoodDonation.objects.filter(
        status__in=["available", "matched"],
        safe_until__gt=now,
        safe_until__lte=soon,
    ).select_related("donor")
    return Response(FoodDonationSerializer(qs, many=True).data)


@api_view(["GET", "POST"])
@permission_classes([permissions.IsAuthenticated])
def donation_matches_view(request, pk):
    donation = get_object_or_404(FoodDonation, pk=pk)
    if request.method == "POST":
        match_info = run_ai_ngo_matching(donation)
        return Response(
            {
                "source": match_info["source"],
                "is_safe_for_matching": match_info["is_safe_for_matching"],
                "safety_message": match_info["safety_message"],
                "minutes_remaining": match_info["minutes_remaining"],
                "matches": FoodMatchSerializer(match_info["matches"], many=True).data,
            }
        )
    matches = donation.ai_matches.select_related("ngo").order_by("rank_position")
    return Response(FoodMatchSerializer(matches, many=True).data)


@api_view(["POST"])
@permission_classes([IsDonor])
def assign_ngo_directly(request, pk):
    """Donor picks an AI-recommended NGO and triggers automatic nearest-volunteer assignment (Option A)."""
    donation = get_object_or_404(FoodDonation.objects.select_related("donor", "donor__user"), pk=pk)
    if request.user.role != "admin" and donation.donor.user_id != request.user.id:
        return Response({"detail": "Not authorized."}, status=status.HTTP_403_FORBIDDEN)
    if donation.is_expired:
        return Response({"detail": "Cannot assign expired food donation."}, status=status.HTTP_400_BAD_REQUEST)

    ngo_id = request.data.get("ngo_id")
    ngo = get_object_or_404(NGO.objects.select_related("user"), pk=ngo_id)

    FoodMatch.objects.filter(donation=donation).update(is_selected=False)
    FoodMatch.objects.filter(donation=donation, ngo=ngo).update(is_selected=True)

    food_req, _ = FoodRequest.objects.update_or_create(
        donation=donation,
        ngo=ngo,
        defaults={
            "requested_quantity": min(donation.quantity_packets, ngo.required_quantity),
            "delivery_address": ngo.address,
            "delivery_latitude": ngo.latitude,
            "delivery_longitude": ngo.longitude,
            "delivery_maps_link": ngo.maps_link,
            "status": "accepted",
            "notes": "Selected via AI Smart Food Matching recommendation.",
        },
    )
    FoodRequest.objects.filter(donation=donation).exclude(id=food_req.id).update(status="rejected")

    delivery, ai_res = auto_assign_delivery(donation, ngo, food_req)
    return Response(
        {
            "delivery": DeliverySerializer(delivery).data,
            "ai_volunteer_matching": ai_res,
        }
    )


@api_view(["POST"])
@permission_classes([IsNGO])
def create_food_request(request, pk):
    donation = get_object_or_404(FoodDonation.objects.select_related("donor", "donor__user"), pk=pk)
    if donation.is_expired:
        return Response({"detail": "This donation has passed its safe consumption deadline."}, status=status.HTTP_400_BAD_REQUEST)
    ngo = request.user.ngo_profile
    existing = FoodRequest.objects.filter(donation=donation, ngo=ngo).first()
    if existing:
        return Response({"detail": "You have already requested this donation."}, status=status.HTTP_400_BAD_REQUEST)

    req_qty = int(request.data.get("requested_quantity") or donation.quantity_packets)
    food_req = FoodRequest.objects.create(
        donation=donation,
        ngo=ngo,
        requested_quantity=min(req_qty, donation.quantity_packets),
        notes=request.data.get("notes", ""),
        delivery_address=request.data.get("delivery_address") or ngo.address,
        delivery_latitude=request.data.get("delivery_latitude") or ngo.latitude,
        delivery_longitude=request.data.get("delivery_longitude") or ngo.longitude,
        delivery_maps_link=request.data.get("delivery_maps_link") or ngo.maps_link,
    )
    create_notification(
        donation.donor.user,
        "New Food Request Received",
        f"{ngo.organization_name} requested {food_req.requested_quantity} {donation.unit_label} of {donation.food_name}.",
        notification_type="request",
        related_entity_id=food_req.id,
    )
    return Response(FoodRequestSerializer(food_req).data, status=status.HTTP_201_CREATED)


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def requests_list_view(request):
    user = request.user
    qs = FoodRequest.objects.select_related("donation", "donation__donor", "ngo", "ngo__user")
    if user.role == "donor" and hasattr(user, "donor_profile"):
        qs = qs.filter(donation__donor=user.donor_profile)
    elif user.role == "ngo" and hasattr(user, "ngo_profile"):
        qs = qs.filter(ngo=user.ngo_profile)
    elif user.role != "admin":
        qs = qs.none()
    return Response(FoodRequestSerializer(qs, many=True).data)


@api_view(["POST"])
@permission_classes([IsDonor])
def accept_request_view(request, pk):
    food_req = get_object_or_404(
        FoodRequest.objects.select_related("donation", "donation__donor", "ngo", "ngo__user"),
        pk=pk,
    )
    if request.user.role != "admin" and food_req.donation.donor.user_id != request.user.id:
        return Response({"detail": "Not authorized."}, status=status.HTTP_403_FORBIDDEN)
    if food_req.donation.is_expired:
        return Response({"detail": "Cannot accept request for expired food."}, status=status.HTTP_400_BAD_REQUEST)

    food_req.status = "accepted"
    food_req.save(update_fields=["status"])
    FoodRequest.objects.filter(donation=food_req.donation).exclude(id=food_req.id).update(status="rejected")

    delivery, ai_res = auto_assign_delivery(food_req.donation, food_req.ngo, food_req)
    return Response(
        {
            "request": FoodRequestSerializer(food_req).data,
            "delivery": DeliverySerializer(delivery).data,
            "ai_volunteer_matching": ai_res,
        }
    )


@api_view(["POST"])
@permission_classes([IsDonor])
def reject_request_view(request, pk):
    food_req = get_object_or_404(FoodRequest.objects.select_related("donation", "donation__donor", "ngo", "ngo__user"), pk=pk)
    if request.user.role != "admin" and food_req.donation.donor.user_id != request.user.id:
        return Response({"detail": "Not authorized."}, status=status.HTTP_403_FORBIDDEN)
    food_req.status = "rejected"
    food_req.save(update_fields=["status"])
    create_notification(
        food_req.ngo.user,
        "Food Request Declined",
        f"Your request for {food_req.donation.food_name} was declined by the donor.",
        notification_type="request",
        related_entity_id=food_req.id,
    )
    return Response(FoodRequestSerializer(food_req).data)


@api_view(["GET"])
@permission_classes([IsNGO])
def ngo_recommendations_view(request):
    ngo = request.user.ngo_profile
    matches = (
        FoodMatch.objects.filter(
            ngo=ngo,
            donation__status__in=["available", "matched"],
            donation__safe_until__gt=timezone.now(),
        )
        .select_related("donation", "donation__donor")
        .order_by("-match_score")
    )
    data = []
    for m in matches:
        data.append(
            {
                "match": FoodMatchSerializer(m).data,
                "donation": FoodDonationSerializer(m.donation).data,
            }
        )
    return Response(data)


@api_view(["PATCH"])
@permission_classes([IsNGO])
def ngo_location_update(request):
    ngo = request.user.ngo_profile
    lat = request.data.get("latitude")
    lng = request.data.get("longitude")
    if lat is not None and lng is not None:
        ngo.latitude = lat
        ngo.longitude = lng
        ngo.maps_link = request.data.get("maps_link") or f"https://www.google.com/maps?q={lat},{lng}"
    if "address" in request.data:
        ngo.address = request.data["address"]
    ngo.save()
    return Response(NGOProfileSerializer(ngo).data)


@api_view(["PATCH"])
@permission_classes([IsVolunteer])
def volunteer_status_view(request):
    vol = request.user.volunteer_profile
    new_status = request.data.get("availability_status")
    if new_status not in ("available", "busy", "offline"):
        return Response({"detail": "Invalid status."}, status=status.HTTP_400_BAD_REQUEST)
    has_active = Delivery.objects.filter(
        volunteer=vol,
        status__in=["assigned", "heading_to_pickup", "picked_up", "in_transit"],
    ).exists()
    if has_active and new_status == "available":
        return Response(
            {"detail": "Complete your active delivery before switching to available."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    vol.availability_status = new_status
    if "is_tracking_enabled" in request.data:
        vol.is_tracking_enabled = bool(request.data["is_tracking_enabled"])
    vol.save()
    return Response(VolunteerProfileSerializer(vol).data)


@api_view(["POST"])
@permission_classes([IsVolunteer])
def volunteer_location_update(request):
    """Option B — Continuous real-time GPS location ingestion via REST (+ broadcasts to WebSocket room)."""
    vol = request.user.volunteer_profile
    lat = request.data.get("latitude")
    lng = request.data.get("longitude")
    if lat is None or lng is None:
        return Response({"detail": "latitude and longitude are required."}, status=status.HTTP_400_BAD_REQUEST)

    vol.current_latitude = lat
    vol.current_longitude = lng
    vol.last_location_update = timezone.now()
    vol.is_tracking_enabled = True
    vol.save(update_fields=["current_latitude", "current_longitude", "last_location_update", "is_tracking_enabled"])

    active_delivery = Delivery.objects.filter(
        volunteer=vol,
        status__in=["assigned", "heading_to_pickup", "picked_up", "in_transit"],
    ).first()

    loc = VolunteerLocation.objects.create(
        volunteer=vol,
        delivery=active_delivery,
        latitude=lat,
        longitude=lng,
        accuracy_meters=request.data.get("accuracy_meters"),
    )

    if active_delivery:
        broadcast_event(
            f"delivery_{active_delivery.id}",
            {
                "type": "location_update",
                "payload": {
                    "delivery_id": active_delivery.id,
                    "volunteer_id": vol.id,
                    "latitude": float(lat),
                    "longitude": float(lng),
                    "recorded_at": loc.recorded_at.isoformat(),
                },
            },
        )

    return Response(VolunteerLocationSerializer(loc).data)


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def deliveries_list_view(request):
    user = request.user
    qs = Delivery.objects.select_related(
        "donation", "donation__donor", "donation__donor__user", "ngo", "ngo__user", "volunteer", "volunteer__user"
    )
    if user.role == "donor" and hasattr(user, "donor_profile"):
        qs = qs.filter(donation__donor=user.donor_profile)
    elif user.role == "ngo" and hasattr(user, "ngo_profile"):
        qs = qs.filter(ngo=user.ngo_profile)
    elif user.role == "volunteer" and hasattr(user, "volunteer_profile"):
        qs = qs.filter(volunteer=user.volunteer_profile)
    elif user.role != "admin":
        qs = qs.none()
    return Response(DeliverySerializer(qs, many=True).data)


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def delivery_detail_view(request, pk):
    delivery = get_object_or_404(
        Delivery.objects.select_related("donation", "donation__donor", "ngo", "volunteer", "volunteer__user"),
        pk=pk,
    )
    route_points = VolunteerLocationSerializer(delivery.route_points.order_by("recorded_at")[:100], many=True).data
    return Response({"delivery": DeliverySerializer(delivery).data, "route_points": route_points})


@api_view(["PATCH"])
@permission_classes([permissions.IsAuthenticated])
def delivery_status_update(request, pk):
    delivery = get_object_or_404(
        Delivery.objects.select_related("donation", "donation__donor", "donation__donor__user", "ngo", "ngo__user", "volunteer", "volunteer__user"),
        pk=pk,
    )
    is_assigned_vol = delivery.volunteer and delivery.volunteer.user_id == request.user.id
    if request.user.role != "admin" and not is_assigned_vol:
        return Response({"detail": "Only the assigned volunteer or admin can update delivery status."}, status=status.HTTP_403_FORBIDDEN)

    new_status = request.data.get("status")
    allowed = ("heading_to_pickup", "picked_up", "in_transit", "delivered", "cancelled")
    if new_status not in allowed:
        return Response({"detail": "Invalid status."}, status=status.HTTP_400_BAD_REQUEST)

    delivery.status = new_status
    if "proof_image" in request.FILES:
        delivery.proof_image = request.FILES["proof_image"]

    now = timezone.now()
    if new_status == "picked_up":
        delivery.picked_up_at = now
        delivery.donation.status = "picked_up"
        delivery.donation.save(update_fields=["status"])
    elif new_status == "delivered":
        delivery.delivered_at = now
        delivery.donation.status = "delivered"
        delivery.donation.save(update_fields=["status"])
        if delivery.request:
            delivery.request.status = "completed"
            delivery.request.save(update_fields=["status"])
        delivery.ngo.total_received_packets += delivery.donation.quantity_packets
        delivery.ngo.save(update_fields=["total_received_packets"])
        if delivery.volunteer:
            delivery.volunteer.completed_deliveries += 1
            delivery.volunteer.availability_status = "available"
            delivery.volunteer.save(update_fields=["completed_deliveries", "availability_status"])
    elif new_status == "cancelled" and delivery.volunteer:
        delivery.volunteer.availability_status = "available"
        delivery.volunteer.save(update_fields=["availability_status"])

    delivery.save()

    broadcast_event(
        f"delivery_{delivery.id}",
        {
            "type": "status_update",
            "payload": {"delivery_id": delivery.id, "status": delivery.status, "updated_at": now.isoformat()},
        },
    )

    label = new_status.replace("_", " ").title()
    for recipient in (delivery.ngo.user, delivery.donation.donor.user):
        create_notification(
            recipient,
            f"Delivery {label}",
            f"{delivery.tracking_code} ({delivery.donation.food_name}) is now {label}.",
            notification_type="delivery",
            related_entity_id=delivery.id,
        )

    return Response(DeliverySerializer(delivery).data)


@api_view(["POST"])
@permission_classes([IsAdminUserRole])
def retry_delivery_assign(request, pk):
    delivery = get_object_or_404(Delivery.objects.select_related("donation", "ngo", "request"), pk=pk)
    updated, ai_res = auto_assign_delivery(delivery.donation, delivery.ngo, delivery.request)
    return Response({"delivery": DeliverySerializer(updated).data, "ai_volunteer_matching": ai_res})


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def notifications_view(request):
    items = Notification.objects.filter(user=request.user)[:30]
    unread_count = Notification.objects.filter(user=request.user, is_read=False).count()
    return Response({"unread_count": unread_count, "items": NotificationSerializer(items, many=True).data})


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def notifications_mark_read(request):
    Notification.objects.filter(user=request.user, is_read=False).update(is_read=True)
    return Response({"status": "ok"})


@api_view(["GET", "POST"])
@permission_classes([permissions.IsAuthenticated])
def feedback_view(request):
    if request.method == "GET":
        qs = Feedback.objects.select_related("user", "delivery")
        if request.user.role != "admin":
            qs = qs.filter(user=request.user)
        return Response(FeedbackSerializer(qs, many=True).data)

    serializer = FeedbackSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    serializer.save(user=request.user)
    return Response(serializer.data, status=status.HTTP_201_CREATED)


@api_view(["PATCH"])
@permission_classes([IsAdminUserRole])
def feedback_resolve_view(request, pk):
    fb = get_object_or_404(Feedback, pk=pk)
    fb.admin_resolved = not fb.admin_resolved
    fb.save(update_fields=["admin_resolved"])
    return Response(FeedbackSerializer(fb).data)


@api_view(["GET"])
@permission_classes([IsAdminUserRole])
def admin_analytics_view(request):
    donations = FoodDonation.objects.all()
    deliveries = Delivery.objects.all()
    delivered_packets = donations.filter(status="delivered").aggregate(total=Sum("quantity_packets"))["total"] or 0
    total_packets = donations.aggregate(total=Sum("quantity_packets"))["total"] or 0
    # Average meal weight estimate ~0.4 kg per packet for environmental impact KPI
    estimated_kg_saved = round(delivered_packets * 0.4, 1)
    estimated_co2_saved_kg = round(estimated_kg_saved * 2.5, 1)

    category_breakdown = list(
        donations.values("food_category").annotate(packets=Sum("quantity_packets")).order_by("-packets")
    )
    status_breakdown = {
        s: donations.filter(status=s).count()
        for s in ("available", "matched", "assigned", "picked_up", "delivered", "expired")
    }
    live_volunteers = [
        {
            "id": v.id,
            "full_name": v.user.full_name,
            "vehicle_type": v.vehicle_type,
            "availability_status": v.availability_status,
            "latitude": float(v.current_latitude) if v.current_latitude is not None else None,
            "longitude": float(v.current_longitude) if v.current_longitude is not None else None,
            "completed_deliveries": v.completed_deliveries,
            "rating": float(v.rating),
        }
        for v in Volunteer.objects.select_related("user")
    ]
    ngos = [
        {
            "id": n.id,
            "name": n.organization_name,
            "latitude": float(n.latitude) if n.latitude is not None else None,
            "longitude": float(n.longitude) if n.longitude is not None else None,
            "required_quantity": n.required_quantity,
            "received": n.total_received_packets,
        }
        for n in NGO.objects.all()
    ]

    return Response(
        {
            "totals": {
                "users": User.objects.count(),
                "donors": Donor.objects.count(),
                "ngos": NGO.objects.count(),
                "volunteers": Volunteer.objects.count(),
                "donations": donations.count(),
                "total_packets_posted": total_packets,
                "meals_rescued": delivered_packets,
                "estimated_kg_saved": estimated_kg_saved,
                "estimated_co2_saved_kg": estimated_co2_saved_kg,
                "active_deliveries": deliveries.filter(
                    status__in=["assigned", "heading_to_pickup", "picked_up", "in_transit"]
                ).count(),
                "pending_assignments": deliveries.filter(status="pending_assignment").count(),
                "open_complaints": Feedback.objects.filter(feedback_type="complaint", admin_resolved=False).count(),
            },
            "category_breakdown": category_breakdown,
            "status_breakdown": status_breakdown,
            "live_volunteers": live_volunteers,
            "ngos": ngos,
        }
    )


@api_view(["GET"])
@permission_classes([IsAdminUserRole])
def admin_users_view(request):
    users = User.objects.select_related("donor_profile", "ngo_profile", "volunteer_profile").order_by("-date_joined")
    return Response(UserSerializer(users, many=True).data)


@api_view(["PATCH", "DELETE"])
@permission_classes([IsAdminUserRole])
def admin_update_user_view(request, pk):
    user = get_object_or_404(
        User.objects.select_related("donor_profile", "ngo_profile", "volunteer_profile"),
        pk=pk,
    )
    if request.method == "DELETE":
        if user.pk == request.user.pk or user.role == "admin":
            return Response(
                {"detail": "Admin accounts cannot be deleted."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        label = user.full_name or user.username
        role = user.role
        deleted_id = user.pk
        user.delete()
        return Response(
            {
                "id": deleted_id,
                "detail": f"Deleted {role} account '{label}' successfully.",
            },
            status=status.HTTP_200_OK,
        )

    serializer = AdminUserUpdateSerializer(user, data=request.data, partial=True)
    serializer.is_valid(raise_exception=True)
    serializer.save()
    user.refresh_from_db()
    return Response(UserSerializer(user).data)


@api_view(["PATCH"])
@permission_classes([IsAdminUserRole])
def admin_verify_user_view(request, pk):
    user = get_object_or_404(User, pk=pk)
    user.is_verified = not user.is_verified
    user.save(update_fields=["is_verified"])
    create_notification(
        user,
        "Account Verification Updated",
        f"Your FoodRescue account is now {'Verified' if user.is_verified else 'Pending Verification'}.",
        notification_type="verification",
    )
    return Response(UserSerializer(user).data)
