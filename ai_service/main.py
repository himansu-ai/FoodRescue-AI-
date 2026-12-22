import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

from matcher import match_ngos, match_nearest_volunteer
from schemas import (
    NgoMatchRequest,
    NgoMatchResponse,
    VolunteerMatchRequest,
    VolunteerMatchResponse,
)

load_dotenv()

app = FastAPI(
    title="FoodRescue AI Matching Service",
    description=(
        "Intelligent Food-to-NGO Matching and Automatic Nearest-Volunteer Assignment "
        "microservice built with FastAPI."
    ),
    version="1.0.0",
)

allowed_origins = [
    origin.strip()
    for origin in os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8000,http://127.0.0.1:8000",
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {
        "service": "FoodRescue AI Matching Service",
        "status": "online",
        "endpoints": ["/health", "/match-ngos", "/match-volunteer", "/docs"],
    }


@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "foodrescue-ai"}


@app.post("/match-ngos", response_model=NgoMatchResponse)
def api_match_ngos(payload: NgoMatchRequest):
    """Rank verified NGOs for a surplus food donation with strict expiry safety filtering."""
    return match_ngos(payload)


@app.post("/match-volunteer", response_model=VolunteerMatchResponse)
def api_match_volunteer(payload: VolunteerMatchRequest):
    """Automatically select the nearest verified available volunteer using live GPS coordinates."""
    return match_nearest_volunteer(payload)
