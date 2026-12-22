from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class DonationPayload(BaseModel):
    id: int
    food_name: str
    food_category: str
    quantity_packets: int = Field(gt=0)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    safe_until: datetime
    city: Optional[str] = "Bhubaneswar"


class NgoCandidate(BaseModel):
    id: int
    organization_name: str
    address: str = ""
    city: str = "Bhubaneswar"
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    required_quantity: int = Field(ge=1)
    preferred_categories: List[str] = Field(default_factory=list)
    serving_capacity: int = 100
    is_accepting_donations: bool = True
    is_verified: bool = True


class NgoMatchRequest(BaseModel):
    donation: DonationPayload
    ngos: List[NgoCandidate]
    top_k: int = Field(default=5, ge=1, le=20)
    max_distance_km: float = Field(default=50.0, gt=0)


class NgoMatchResult(BaseModel):
    ngo_id: int
    organization_name: str
    match_score: float
    distance_km: float
    estimated_eta_minutes: int
    quantity_fit_score: float
    distance_score: float
    category_score: float
    urgency_score: float
    rank_position: int
    reason: str


class NgoMatchResponse(BaseModel):
    donation_id: int
    is_safe_for_matching: bool
    safety_message: str
    minutes_remaining: int
    algorithm: str = "FoodRescue-Hybrid-Weighted-Haversine-v1"
    matches: List[NgoMatchResult]


class VolunteerCandidate(BaseModel):
    id: int
    full_name: str
    vehicle_type: str = "bike"
    availability_status: str = "available"
    is_verified: bool = True
    has_active_delivery: bool = False
    current_latitude: Optional[float] = None
    current_longitude: Optional[float] = None
    last_location_update: Optional[datetime] = None
    rating: float = 5.0


class VolunteerMatchRequest(BaseModel):
    donation_id: int
    pickup_latitude: float = Field(ge=-90, le=90)
    pickup_longitude: float = Field(ge=-180, le=180)
    delivery_latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    delivery_longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    volunteers: List[VolunteerCandidate]
    max_distance_km: float = Field(default=35.0, gt=0)


class VolunteerCandidateResult(BaseModel):
    volunteer_id: int
    full_name: str
    vehicle_type: str
    distance_to_pickup_km: float
    pickup_to_drop_km: Optional[float] = None
    estimated_eta_minutes: int
    assignment_score: float
    location_is_fresh: bool
    reason: str


class VolunteerMatchResponse(BaseModel):
    donation_id: int
    assigned: bool
    selected_volunteer: Optional[VolunteerCandidateResult] = None
    ranked_candidates: List[VolunteerCandidateResult] = Field(default_factory=list)
    message: str
    algorithm: str = "FoodRescue-AutoAssign-NearestGPS-v1"
