import math
from datetime import datetime, timezone
from typing import List, Tuple

from schemas import (
    NgoMatchRequest,
    NgoMatchResponse,
    NgoMatchResult,
    VolunteerCandidateResult,
    VolunteerMatchRequest,
    VolunteerMatchResponse,
)

# Realistic city road factor (roads are longer than straight-line distance)
URBAN_ROAD_FACTOR = 1.32

# Average urban travel speeds in km/h
VEHICLE_SPEED_KMPH = {
    "bicycle": 14.0,
    "bike": 28.0,
    "scooter": 26.0,
    "car": 24.0,
    "van": 22.0,
}

# Location freshness window (minutes)
FRESH_LOCATION_MINUTES = 45


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate great-circle distance between two GPS points in kilometres."""
    earth_radius_km = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return earth_radius_km * c


def estimate_road_eta_minutes(distance_km: float, vehicle_type: str = "bike") -> Tuple[float, int]:
    """Estimate road distance and ETA minutes from straight-line distance."""
    road_km = distance_km * URBAN_ROAD_FACTOR
    speed = VEHICLE_SPEED_KMPH.get(vehicle_type.lower(), 25.0)
    eta_minutes = max(3, int(round((road_km / speed) * 60 + 4)))  # +4 min pickup buffer
    return round(road_km, 2), eta_minutes


def ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def compute_quantity_fit_score(donated_qty: int, required_qty: int, capacity: int) -> float:
    """Score how well the donation quantity matches an NGO's immediate requirement."""
    if required_qty <= 0:
        return 0.0
    ratio = min(donated_qty, required_qty) / max(donated_qty, required_qty)
    score = 45.0 + 55.0 * ratio
    # Bonus if NGO can absorb full donation within its serving capacity
    if capacity >= donated_qty:
        score = min(100.0, score + 8.0)
    elif capacity < donated_qty * 0.5:
        score *= 0.65
    return round(min(100.0, max(0.0, score)), 2)


def compute_category_score(donation_category: str, preferred_categories: List[str]) -> float:
    if not preferred_categories:
        return 80.0
    normalized = {c.strip().lower() for c in preferred_categories}
    target = donation_category.strip().lower()
    if "all" in normalized or target in normalized:
        return 100.0
    if target == "vegetarian" and "vegan" in normalized:
        return 75.0
    if target == "mixed" and ("vegetarian" in normalized or "non_vegetarian" in normalized):
        return 80.0
    return 35.0


def match_ngos(payload: NgoMatchRequest) -> NgoMatchResponse:
    """
    AI Smart Food Matching Engine:
    Ranks verified, accepting NGOs using safety gate + multi-factor weighted score:
      - Distance proximity (40%)
      - Quantity fit & capacity (30%)
      - Food category compatibility (15%)
      - Safety-window reachability / urgency (15%)
    """
    now = datetime.now(timezone.utc)
    safe_until = ensure_utc(payload.donation.safe_until)
    minutes_remaining = int((safe_until - now).total_seconds() // 60)

    # STRICT FOOD SAFETY GATE
    if minutes_remaining <= 0:
        return NgoMatchResponse(
            donation_id=payload.donation.id,
            is_safe_for_matching=False,
            safety_message="Donation has passed its safe consumption deadline and is excluded from matching.",
            minutes_remaining=0,
            matches=[],
        )

    results: List[NgoMatchResult] = []
    for ngo in payload.ngos:
        if not ngo.is_verified or not ngo.is_accepting_donations:
            continue
        if ngo.latitude is None or ngo.longitude is None:
            continue

        raw_km = haversine_km(
            payload.donation.latitude,
            payload.donation.longitude,
            ngo.latitude,
            ngo.longitude,
        )
        road_km, eta_min = estimate_road_eta_minutes(raw_km, vehicle_type="bike")

        if road_km > payload.max_distance_km:
            continue

        # Ensure NGO can plausibly receive before expiry (+15 min safety margin)
        if eta_min + 15 > minutes_remaining:
            urgency_score = 15.0
        else:
            buffer_ratio = min(1.0, (minutes_remaining - eta_min) / 180.0)
            urgency_score = round(60.0 + 40.0 * buffer_ratio, 2)

        distance_score = round(100.0 * math.exp(-road_km / 8.5), 2)
        quantity_score = compute_quantity_fit_score(
            payload.donation.quantity_packets,
            ngo.required_quantity,
            ngo.serving_capacity,
        )
        category_score = compute_category_score(
            payload.donation.food_category,
            ngo.preferred_categories,
        )

        final_score = round(
            0.40 * distance_score
            + 0.30 * quantity_score
            + 0.15 * category_score
            + 0.15 * urgency_score,
            2,
        )

        reasons = []
        if road_km <= 3.5:
            reasons.append(f"Very close ({road_km:.1f} km, ~{eta_min} min)")
        else:
            reasons.append(f"{road_km:.1f} km away (~{eta_min} min ETA)")
        reasons.append(f"needs {ngo.required_quantity} packets for {payload.donation.quantity_packets} available")
        if category_score >= 95:
            reasons.append(f"accepts {payload.donation.food_category.replace('_', ' ')} food")
        if eta_min + 15 <= minutes_remaining:
            reasons.append("reachable well before safe deadline")
        else:
            reasons.append("tight collection window — dispatch immediately")

        results.append(
            NgoMatchResult(
                ngo_id=ngo.id,
                organization_name=ngo.organization_name,
                match_score=final_score,
                distance_km=road_km,
                estimated_eta_minutes=eta_min,
                quantity_fit_score=quantity_score,
                distance_score=distance_score,
                category_score=category_score,
                urgency_score=urgency_score,
                rank_position=0,
                reason="; ".join(reasons).capitalize() + ".",
            )
        )

    results.sort(key=lambda item: (-item.match_score, item.distance_km))
    top_results = results[: payload.top_k]
    for idx, item in enumerate(top_results, start=1):
        item.rank_position = idx

    safety_msg = (
        f"Safe for matching ({minutes_remaining} min remaining before deadline)."
        if minutes_remaining >= 60
        else f"URGENT: Only {minutes_remaining} min remaining before safe consumption deadline."
    )
    return NgoMatchResponse(
        donation_id=payload.donation.id,
        is_safe_for_matching=True,
        safety_message=safety_msg,
        minutes_remaining=minutes_remaining,
        matches=top_results,
    )


def match_nearest_volunteer(payload: VolunteerMatchRequest) -> VolunteerMatchResponse:
    """
    AI Automatic Volunteer Assignment Engine (Option A):
    Filters verified, available, idle volunteers with GPS coordinates,
    calculates Haversine + road ETA, and selects the optimal nearest volunteer.
    """
    now = datetime.now(timezone.utc)
    pickup_to_drop_km = None
    if payload.delivery_latitude is not None and payload.delivery_longitude is not None:
        raw_drop = haversine_km(
            payload.pickup_latitude,
            payload.pickup_longitude,
            payload.delivery_latitude,
            payload.delivery_longitude,
        )
        pickup_to_drop_km = round(raw_drop * URBAN_ROAD_FACTOR, 2)

    candidates: List[VolunteerCandidateResult] = []
    for vol in payload.volunteers:
        if not vol.is_verified:
            continue
        if vol.availability_status != "available" or vol.has_active_delivery:
            continue
        if vol.current_latitude is None or vol.current_longitude is None:
            continue

        raw_km = haversine_km(
            vol.current_latitude,
            vol.current_longitude,
            payload.pickup_latitude,
            payload.pickup_longitude,
        )
        road_km, eta_min = estimate_road_eta_minutes(raw_km, vehicle_type=vol.vehicle_type)
        if road_km > payload.max_distance_km:
            continue

        is_fresh = True
        freshness_score = 100.0
        if vol.last_location_update is not None:
            age_min = (now - ensure_utc(vol.last_location_update)).total_seconds() / 60.0
            is_fresh = age_min <= FRESH_LOCATION_MINUTES
            freshness_score = 100.0 if is_fresh else 55.0

        proximity_score = 100.0 * math.exp(-road_km / 6.0)
        rating_score = min(100.0, max(0.0, (vol.rating / 5.0) * 100.0))
        assignment_score = round(
            0.75 * proximity_score + 0.15 * freshness_score + 0.10 * rating_score,
            2,
        )

        freshness_note = "live GPS active" if is_fresh else "using last known GPS"
        reason = (
            f"Nearest available volunteer ({road_km:.1f} km from pickup, "
            f"~{eta_min} min via {vol.vehicle_type}, {freshness_note}, rating {vol.rating:.1f}/5)."
        )

        candidates.append(
            VolunteerCandidateResult(
                volunteer_id=vol.id,
                full_name=vol.full_name,
                vehicle_type=vol.vehicle_type,
                distance_to_pickup_km=road_km,
                pickup_to_drop_km=pickup_to_drop_km,
                estimated_eta_minutes=eta_min,
                assignment_score=assignment_score,
                location_is_fresh=is_fresh,
                reason=reason,
            )
        )

    candidates.sort(key=lambda item: (-item.assignment_score, item.distance_to_pickup_km))

    if not candidates:
        return VolunteerMatchResponse(
            donation_id=payload.donation_id,
            assigned=False,
            selected_volunteer=None,
            ranked_candidates=[],
            message="No verified available volunteer found within range. Delivery remains pending assignment.",
        )

    best = candidates[0]
    return VolunteerMatchResponse(
        donation_id=payload.donation_id,
        assigned=True,
        selected_volunteer=best,
        ranked_candidates=candidates[:5],
        message=f"Automatically selected {best.full_name} ({best.distance_to_pickup_km:.1f} km away, ~{best.estimated_eta_minutes} min ETA).",
    )
