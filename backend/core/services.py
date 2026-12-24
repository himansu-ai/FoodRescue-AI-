import json
import math
import urllib.request
from decimal import Decimal
from asgiref.sync import async_to_sync
from django.conf import settings
from django.contrib.auth.tokens import PasswordResetTokenGenerator
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode

try:
    from channels.layers import get_channel_layer
except ImportError:
    def get_channel_layer():
        return None


def _http_post_json(url, payload, timeout=4):
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        if resp.status == 200:
            return json.loads(resp.read().decode("utf-8"))
    return None

from .models import Delivery, FoodDonation, FoodMatch, NGO, Notification, Volunteer

URBAN_ROAD_FACTOR = 1.32
VEHICLE_SPEED_KMPH = {
    "bicycle": 14.0,
    "bike": 28.0,
    "scooter": 26.0,
    "car": 24.0,
    "van": 22.0,
}


def haversine_km(lat1, lon1, lat2, lon2):
    r = 6371.0
    p1, p2 = math.radians(float(lat1)), math.radians(float(lat2))
    dp = math.radians(float(lat2) - float(lat1))
    dl = math.radians(float(lon2) - float(lon1))
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def create_notification(user, title, message, notification_type="system", related_entity_id=None):
    notif = Notification.objects.create(
        user=user,
        title=title,
        message=message,
        notification_type=notification_type,
        related_entity_id=related_entity_id,
    )
    broadcast_event(
        f"notifications_{user.id}",
        {
            "type": "notify_message",
            "payload": {
                "id": notif.id,
                "title": notif.title,
                "message": notif.message,
                "notification_type": notif.notification_type,
                "created_at": notif.created_at.isoformat(),
            },
        },
    )
    return notif


def broadcast_event(group_name, event):
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return
    try:
        async_to_sync(channel_layer.group_send)(group_name, event)
    except Exception:
        pass


class EmailVerificationTokenGenerator(PasswordResetTokenGenerator):
    """Signed single-use token invalidated once user.is_email_verified changes."""

    def _make_hash_value(self, user, timestamp):
        return f"{user.pk}{user.is_email_verified}{user.email}{timestamp}"


email_verification_token_generator = EmailVerificationTokenGenerator()


def send_verification_email(user):
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = email_verification_token_generator.make_token(user)
    verify_link = f"{settings.FRONTEND_URL}/verify-email?uid={uid}&token={token}"
    send_mail(
        subject="Verify your FoodRescue email address",
        message=(
            f"Hi {user.full_name or user.username},\n\n"
            "Welcome to FoodRescue! Please verify your email address to activate your account.\n"
            "Click the link below (valid for 1 hour):\n\n"
            f"{verify_link}\n\n"
            "If you did not create this account, you can safely ignore this email."
        ),
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
        fail_silently=False,
    )
    return verify_link


def broadcast_live_update(entity, action="updated", entity_id=None):
    """Notify all connected clients that database state changed so views refetch immediately."""
    broadcast_event(
        "live_updates",
        {
            "type": "data_update",
            "payload": {
                "entity": entity,
                "action": action,
                "entity_id": entity_id,
                "timestamp": timezone.now().isoformat(),
            },
        },
    )


def _local_ngo_fallback(donation, ngos):
    """Fallback scorer mirroring FastAPI logic if AI microservice is unreachable."""
    now = timezone.now()
    minutes_remaining = int((donation.safe_until - now).total_seconds() // 60)
    if minutes_remaining <= 0:
        return {
            "is_safe_for_matching": False,
            "safety_message": "Donation has passed its safe consumption deadline.",
            "minutes_remaining": 0,
            "matches": [],
            "source": "local_fallback",
        }

    ranked = []
    for ngo in ngos:
        if not ngo.user.is_verified or not ngo.is_accepting_donations:
            continue
        if ngo.latitude is None or ngo.longitude is None:
            continue
        raw_km = haversine_km(donation.latitude, donation.longitude, ngo.latitude, ngo.longitude)
        road_km = round(raw_km * URBAN_ROAD_FACTOR, 2)
        eta_min = max(3, int(round((road_km / 28.0) * 60 + 4)))
        dist_score = round(100.0 * math.exp(-road_km / 8.5), 2)
        ratio = min(donation.quantity_packets, ngo.required_quantity) / max(
            donation.quantity_packets, ngo.required_quantity, 1
        )
        qty_score = round(min(100.0, 45.0 + 55.0 * ratio + (8.0 if ngo.serving_capacity >= donation.quantity_packets else 0.0)), 2)
        prefs = {str(c).lower() for c in (ngo.preferred_categories or [])}
        cat_score = 100.0 if (not prefs or "all" in prefs or donation.food_category in prefs) else 40.0
        urg_score = 15.0 if eta_min + 15 > minutes_remaining else round(60.0 + 40.0 * min(1.0, (minutes_remaining - eta_min) / 180.0), 2)
        final_score = round(0.40 * dist_score + 0.30 * qty_score + 0.15 * cat_score + 0.15 * urg_score, 2)
        reason = (
            f"{road_km:.1f} km away (~{eta_min} min ETA); needs {ngo.required_quantity} packets "
            f"for {donation.quantity_packets} available; suitable match."
        )
        ranked.append(
            {
                "ngo_id": ngo.id,
                "organization_name": ngo.organization_name,
                "match_score": final_score,
                "distance_km": road_km,
                "estimated_eta_minutes": eta_min,
                "quantity_fit_score": qty_score,
                "distance_score": dist_score,
                "category_score": cat_score,
                "urgency_score": urg_score,
                "reason": reason,
            }
        )

    ranked.sort(key=lambda x: (-x["match_score"], x["distance_km"]))
    for i, item in enumerate(ranked[:5], start=1):
        item["rank_position"] = i
    return {
        "is_safe_for_matching": True,
        "safety_message": f"Safe for matching ({minutes_remaining} min remaining).",
        "minutes_remaining": minutes_remaining,
        "matches": ranked[:5],
        "source": "local_fallback",
    }


def run_ai_ngo_matching(donation: FoodDonation):
    """Call FastAPI /match-ngos and persist top ranked matches in MySQL."""
    ngos = list(NGO.objects.select_related("user").filter(is_accepting_donations=True))
    payload = {
        "donation": {
            "id": donation.id,
            "food_name": donation.food_name,
            "food_category": donation.food_category,
            "quantity_packets": donation.quantity_packets,
            "latitude": float(donation.latitude),
            "longitude": float(donation.longitude),
            "safe_until": donation.safe_until.isoformat(),
            "city": donation.city,
        },
        "ngos": [
            {
                "id": ngo.id,
                "organization_name": ngo.organization_name,
                "address": ngo.address,
                "city": ngo.city,
                "latitude": float(ngo.latitude) if ngo.latitude is not None else None,
                "longitude": float(ngo.longitude) if ngo.longitude is not None else None,
                "required_quantity": ngo.required_quantity,
                "preferred_categories": ngo.preferred_categories or ["all"],
                "serving_capacity": ngo.serving_capacity,
                "is_accepting_donations": ngo.is_accepting_donations,
                "is_verified": ngo.user.is_verified,
            }
            for ngo in ngos
        ],
        "top_k": 5,
    }

    ai_result = None
    source = "fastapi"
    try:
        ai_result = _http_post_json(f"{settings.FASTAPI_URL}/match-ngos", payload, timeout=4)
    except Exception:
        ai_result = None

    if ai_result is None:
        ai_result = _local_ngo_fallback(donation, ngos)
        source = ai_result.pop("source", "local_fallback")

    FoodMatch.objects.filter(donation=donation).delete()
    saved_matches = []
    if ai_result.get("is_safe_for_matching"):
        ngo_map = {n.id: n for n in ngos}
        for item in ai_result.get("matches", []):
            ngo_obj = ngo_map.get(item["ngo_id"])
            if not ngo_obj:
                continue
            fm = FoodMatch.objects.create(
                donation=donation,
                ngo=ngo_obj,
                match_score=Decimal(str(item["match_score"])),
                distance_km=Decimal(str(item["distance_km"])),
                estimated_eta_minutes=item["estimated_eta_minutes"],
                quantity_fit_score=Decimal(str(item["quantity_fit_score"])),
                distance_score=Decimal(str(item["distance_score"])),
                category_score=Decimal(str(item["category_score"])),
                urgency_score=Decimal(str(item["urgency_score"])),
                rank_position=item["rank_position"],
                reason=item["reason"],
            )
            saved_matches.append(fm)
            if item["rank_position"] == 1:
                create_notification(
                    ngo_obj.user,
                    "AI Food Match Available",
                    f"{donation.food_name} ({donation.quantity_packets} {donation.unit_label}) "
                    f"matches your requirement ({item['distance_km']} km away, score {item['match_score']}).",
                    notification_type="match",
                    related_entity_id=donation.id,
                )
    else:
        donation.status = "expired"
        donation.save(update_fields=["status"])

    return {
        "source": source,
        "is_safe_for_matching": ai_result.get("is_safe_for_matching", False),
        "safety_message": ai_result.get("safety_message", ""),
        "minutes_remaining": ai_result.get("minutes_remaining", 0),
        "matches": saved_matches,
    }


def _select_volunteer_via_ai(donation, delivery_lat, delivery_lng, volunteers):
    active_ids = set(
        Delivery.objects.filter(
            status__in=["assigned", "heading_to_pickup", "picked_up", "in_transit"],
            volunteer_id__isnull=False,
        ).values_list("volunteer_id", flat=True)
    )
    payload = {
        "donation_id": donation.id,
        "pickup_latitude": float(donation.latitude),
        "pickup_longitude": float(donation.longitude),
        "delivery_latitude": float(delivery_lat),
        "delivery_longitude": float(delivery_lng),
        "volunteers": [
            {
                "id": v.id,
                "full_name": v.user.full_name,
                "vehicle_type": v.vehicle_type,
                "availability_status": v.availability_status,
                "is_verified": v.user.is_verified,
                "has_active_delivery": v.id in active_ids,
                "current_latitude": float(v.current_latitude) if v.current_latitude is not None else None,
                "current_longitude": float(v.current_longitude) if v.current_longitude is not None else None,
                "last_location_update": v.last_location_update.isoformat() if v.last_location_update else None,
                "rating": float(v.rating),
            }
            for v in volunteers
        ],
    }

    try:
        data = _http_post_json(f"{settings.FASTAPI_URL}/match-volunteer", payload, timeout=4)
        if data is not None:
            data["source"] = "fastapi"
            return data
    except Exception:
        pass

    # Local fallback using identical Haversine nearest-volunteer logic
    pickup_to_drop = round(
        haversine_km(donation.latitude, donation.longitude, delivery_lat, delivery_lng) * URBAN_ROAD_FACTOR,
        2,
    )
    candidates = []
    for v in volunteers:
        if not v.user.is_verified or v.availability_status != "available" or v.id in active_ids:
            continue
        if v.current_latitude is None or v.current_longitude is None:
            continue
        raw_km = haversine_km(v.current_latitude, v.current_longitude, donation.latitude, donation.longitude)
        road_km = round(raw_km * URBAN_ROAD_FACTOR, 2)
        speed = VEHICLE_SPEED_KMPH.get(v.vehicle_type, 25.0)
        eta_min = max(3, int(round((road_km / speed) * 60 + 4)))
        candidates.append(
            {
                "volunteer_id": v.id,
                "full_name": v.user.full_name,
                "distance_to_pickup_km": road_km,
                "pickup_to_drop_km": pickup_to_drop,
                "estimated_eta_minutes": eta_min,
                "reason": f"Nearest available volunteer ({road_km:.1f} km from pickup, ~{eta_min} min via {v.vehicle_type}).",
            }
        )
    candidates.sort(key=lambda c: c["distance_to_pickup_km"])
    if not candidates:
        return {
            "assigned": False,
            "selected_volunteer": None,
            "ranked_candidates": [],
            "message": "No verified available volunteer found nearby.",
            "source": "local_fallback",
        }
    return {
        "assigned": True,
        "selected_volunteer": candidates[0],
        "ranked_candidates": candidates[:5],
        "message": f"Automatically assigned {candidates[0]['full_name']}.",
        "source": "local_fallback",
    }


def auto_assign_delivery(donation: FoodDonation, ngo: NGO, food_request=None):
    """
    Option A — Automatic AI Nearest-Volunteer Assignment inside an atomic transaction.
    Uses select_for_update() to prevent double-assigning the same volunteer.
    """
    delivery_lat = (
        food_request.delivery_latitude
        if food_request and food_request.delivery_latitude is not None
        else (ngo.latitude if ngo.latitude is not None else donation.latitude)
    )
    delivery_lng = (
        food_request.delivery_longitude
        if food_request and food_request.delivery_longitude is not None
        else (ngo.longitude if ngo.longitude is not None else donation.longitude)
    )
    delivery_addr = (
        food_request.delivery_address
        if food_request and food_request.delivery_address
        else ngo.address
    )
    delivery_link = (
        food_request.delivery_maps_link
        if food_request and food_request.delivery_maps_link
        else ngo.maps_link
    )

    pickup_to_drop_km = round(
        haversine_km(donation.latitude, donation.longitude, delivery_lat, delivery_lng) * URBAN_ROAD_FACTOR,
        2,
    )

    with transaction.atomic():
        volunteers = list(
            Volunteer.objects.select_for_update()
            .select_related("user")
            .filter(availability_status="available")
        )
        ai_res = _select_volunteer_via_ai(donation, delivery_lat, delivery_lng, volunteers)
        selected_info = ai_res.get("selected_volunteer") if ai_res.get("assigned") else None

        chosen_volunteer = None
        if selected_info:
            chosen_volunteer = next((v for v in volunteers if v.id == selected_info["volunteer_id"]), None)

        delivery, _ = Delivery.objects.update_or_create(
            donation=donation,
            defaults={
                "request": food_request,
                "ngo": ngo,
                "volunteer": chosen_volunteer,
                "pickup_address": donation.pickup_address,
                "pickup_latitude": donation.latitude,
                "pickup_longitude": donation.longitude,
                "delivery_address": delivery_addr,
                "delivery_latitude": delivery_lat,
                "delivery_longitude": delivery_lng,
                "delivery_maps_link": delivery_link or f"https://www.google.com/maps?q={delivery_lat},{delivery_lng}",
                "distance_to_pickup_km": Decimal(str(selected_info["distance_to_pickup_km"])) if selected_info else None,
                "pickup_to_drop_km": Decimal(str(pickup_to_drop_km)),
                "estimated_minutes": selected_info["estimated_eta_minutes"] if selected_info else None,
                "assignment_method": "ai_auto",
                "assignment_reason": (
                    selected_info["reason"]
                    if selected_info
                    else "Waiting for a verified available volunteer nearby."
                ),
                "status": "assigned" if chosen_volunteer else "pending_assignment",
                "assigned_at": timezone.now() if chosen_volunteer else None,
            },
        )

        if chosen_volunteer:
            chosen_volunteer.availability_status = "busy"
            chosen_volunteer.save(update_fields=["availability_status"])
            donation.status = "assigned"
            donation.save(update_fields=["status"])

            create_notification(
                chosen_volunteer.user,
                "New Automatic Delivery Assigned",
                f"Pick up {donation.food_name} ({donation.quantity_packets} {donation.unit_label}) "
                f"from {donation.donor.organization_name} and deliver to {ngo.organization_name}.",
                notification_type="assignment",
                related_entity_id=delivery.id,
            )
            create_notification(
                ngo.user,
                "Volunteer Automatically Assigned",
                f"{chosen_volunteer.user.full_name} ({chosen_volunteer.vehicle_type}) is assigned to deliver "
                f"{donation.food_name}. Tracking code: {delivery.tracking_code}.",
                notification_type="delivery",
                related_entity_id=delivery.id,
            )
            create_notification(
                donation.donor.user,
                "Pickup Volunteer Assigned",
                f"{chosen_volunteer.user.full_name} ({selected_info['distance_to_pickup_km']} km away) "
                f"has been automatically assigned for {donation.food_name}.",
                notification_type="assignment",
                related_entity_id=delivery.id,
            )
        else:
            donation.status = "matched"
            donation.save(update_fields=["status"])

    return delivery, ai_res
