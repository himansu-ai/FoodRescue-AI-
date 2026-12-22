from datetime import datetime, timedelta, timezone

from matcher import match_ngos, match_nearest_volunteer
from schemas import (
    DonationPayload,
    NgoCandidate,
    NgoMatchRequest,
    VolunteerCandidate,
    VolunteerMatchRequest,
)


def test_expired_donation_is_rejected():
    req = NgoMatchRequest(
        donation=DonationPayload(
            id=1,
            food_name="Old Rice",
            food_category="vegetarian",
            quantity_packets=30,
            latitude=20.2961,
            longitude=85.8245,
            safe_until=datetime.now(timezone.utc) - timedelta(minutes=10),
        ),
        ngos=[
            NgoCandidate(
                id=1,
                organization_name="Hope Foundation",
                latitude=20.2980,
                longitude=85.8250,
                required_quantity=30,
                preferred_categories=["vegetarian"],
            )
        ],
    )
    res = match_ngos(req)
    assert res.is_safe_for_matching is False
    assert res.matches == []


def test_ngo_matching_ranks_nearest_and_best_fit():
    req = NgoMatchRequest(
        donation=DonationPayload(
            id=2,
            food_name="Vegetable Biryani",
            food_category="vegetarian",
            quantity_packets=50,
            latitude=20.2961,
            longitude=85.8245,
            safe_until=datetime.now(timezone.utc) + timedelta(hours=4),
        ),
        ngos=[
            NgoCandidate(
                id=1,
                organization_name="Nearby Shelter",
                latitude=20.2985,
                longitude=85.8300,
                required_quantity=45,
                preferred_categories=["vegetarian"],
            ),
            NgoCandidate(
                id=2,
                organization_name="Far Shelter",
                latitude=20.3800,
                longitude=85.8200,
                required_quantity=20,
                preferred_categories=["non_vegetarian"],
            ),
        ],
    )
    res = match_ngos(req)
    assert res.is_safe_for_matching is True
    assert len(res.matches) == 2
    assert res.matches[0].ngo_id == 1
    assert res.matches[0].rank_position == 1
    assert res.matches[0].match_score > res.matches[1].match_score


def test_volunteer_auto_assign_picks_nearest_available_only():
    now = datetime.now(timezone.utc)
    req = VolunteerMatchRequest(
        donation_id=10,
        pickup_latitude=20.2961,
        pickup_longitude=85.8245,
        delivery_latitude=20.3100,
        delivery_longitude=85.8320,
        volunteers=[
            VolunteerCandidate(
                id=1,
                full_name="Busy Nearest",
                availability_status="busy",
                has_active_delivery=True,
                current_latitude=20.2962,
                current_longitude=85.8246,
                last_location_update=now,
            ),
            VolunteerCandidate(
                id=2,
                full_name="Available Near",
                availability_status="available",
                has_active_delivery=False,
                current_latitude=20.3010,
                current_longitude=85.8290,
                last_location_update=now,
            ),
            VolunteerCandidate(
                id=3,
                full_name="Available Far",
                availability_status="available",
                has_active_delivery=False,
                current_latitude=20.3600,
                current_longitude=85.8500,
                last_location_update=now,
            ),
        ],
    )
    res = match_nearest_volunteer(req)
    assert res.assigned is True
    assert res.selected_volunteer.volunteer_id == 2
    assert res.selected_volunteer.pickup_to_drop_km is not None
