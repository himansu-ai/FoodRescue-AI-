# FoodRescue — MCA 4th Semester Project Documentation

## 1. Project Abstract
**FoodRescue** is an AI-powered full-stack web platform designed to minimize urban food wastage by connecting surplus food donors (restaurants, hotels, marriage halls, caterers, and individuals) with verified charitable organisations (NGOs) and delivery volunteers. Unlike traditional donation portals that rely on manual coordination, FoodRescue integrates a dedicated **FastAPI AI Matching Service** to rank suitable NGOs based on safety deadlines, distance, quantity fit, and category compatibility, and automatically dispatches the nearest verified available volunteer (**Option A**). Continuous browser-based **Real-Time GPS Tracking (Option B)** powered by Django Channels WebSockets enables NGOs and administrators to monitor food rescues live in Google Chrome until safe completion.

## 2. Objectives
1. Reduce edible surplus food wastage through fast, automated donor-to-NGO matching.
2. Enforce food safety by strictly excluding expired donations via an automated safety gate.
3. Eliminate delivery delays using **AI-based automatic nearest-volunteer assignment**.
4. Solve last-mile navigation difficulty with live GPS coordinates, Leaflet maps, and Google Maps directions.
5. Provide real-time environmental and operational analytics (meals rescued, kg saved, CO₂ prevented).

## 3. Existing System vs. Proposed System
| Aspect | Existing Manual Process | Proposed FoodRescue System |
|---|---|---|
| Donor–NGO discovery | Phone calls / WhatsApp groups | Automated FastAPI AI ranking |
| Volunteer assignment | Manual negotiation | Automatic nearest-available GPS dispatch |
| Expiry control | No systematic tracking | Strict safety gate + expiry alerts |
| Location finding | Text addresses only | Live GPS + saved pins + Google Maps nav |
| Analytics | Paper registers | Real-time Admin dashboard & MySQL audit |

## 4. System Architecture Diagram
```mermaid
flowchart LR
  User["Users (Donor / NGO / Volunteer / Admin)"] --> Chrome["Google Chrome"]
  Chrome --> React["React.js + Tailwind + Leaflet"]
  React -- "REST API (JWT)" --> Django["Django + DRF Backend"]
  React -- "WebSockets (Live GPS)" --> Channels["Django Channels"]
  Django -- "HTTP JSON" --> FastAPI["FastAPI AI Service"]
  FastAPI --> Match["NGO Match & Nearest Volunteer"]
  Django --> MySQL[("MySQL 8.0: foodrescue_db")]
  Channels --> MySQL
```

## 5. ER Diagram (11 Normalized MySQL Tables)
```mermaid
erDiagram
  users ||--o| donors : "has profile"
  users ||--o| ngos : "has profile"
  users ||--o| volunteers : "has profile"
  users ||--o{ notifications : "receives"
  users ||--o{ feedback : "submits"
  donors ||--o{ food_donations : "posts"
  food_donations ||--o{ food_requests : "receives"
  ngos ||--o{ food_requests : "creates"
  food_donations ||--o{ food_matches : "scored for"
  ngos ||--o{ food_matches : "ranked in"
  food_donations ||--o| deliveries : "fulfilled by"
  ngos ||--o{ deliveries : "delivered to"
  volunteers ||--o{ deliveries : "assigned to"
  volunteers ||--o{ volunteer_locations : "streams GPS"
  deliveries ||--o{ volunteer_locations : "tracks route"
  deliveries ||--o{ feedback : "rated in"
```

## 6. Use Case Summary
- **Donor**: Register/login, post surplus food with GPS pin, inspect AI-ranked NGO scores, select NGO to auto-dispatch volunteer, accept/reject NGO requests, track delivery.
- **NGO**: Register/login, share exact GPS location, view AI food recommendations, request food, track volunteer live over WebSocket, submit feedback.
- **Volunteer**: Register/login, toggle Online/Offline, enable continuous GPS tracking, view auto-assigned delivery, navigate via Google Maps, update pickup/delivery status with optional proof image.
- **Admin**: View analytics & live operations map, verify/unverify users, monitor deliveries & retry AI assignment, resolve complaints.

## 7. Key Viva Questions & Model Answers
1. **Why use both Django and FastAPI?**  
   *Django handles core business logic, JWT authentication, RBAC, admin panel, and ORM transactions; FastAPI is a lightweight, high-performance Python microservice dedicated purely to AI scoring and spatial matching. Separating them follows clean microservice principles and makes AI scaling independent.*
2. **How do you calculate distance without paying for Google Distance Matrix on every request?**  
   *We use the Haversine great-circle formula with an urban road-factor multiplier (1.32×) and vehicle-specific average speeds to estimate road distance and ETA instantly. Turn-by-turn navigation opens Google Maps via free deep links (`https://www.google.com/maps/dir/?api=1&destination=lat,lng`).*
3. **How do you prevent two simultaneous food donations from assigning the same volunteer?**  
   *Inside `auto_assign_delivery()`, we wrap volunteer selection and status update inside `transaction.atomic()` using `select_for_update()` row-level locking, checking both `availability_status='available'` and absence of active deliveries.*
4. **How does real-time GPS tracking work in Google Chrome?**  
   *Using the browser `navigator.geolocation.watchPosition` API, coordinates are streamed while the volunteer session is active with permission granted. Django stores each coordinate in `volunteer_locations` and broadcasts it to the delivery's WebSocket room via Django Channels.*
5. **How does FoodRescue ensure food safety?**  
   *A strict expiry gate runs BEFORE scoring inside FastAPI (`safe_until <= now` → rejected immediately with zero matches), donors confirm hygiene before posting, and food expiring within 2 hours triggers smart expiry alerts.*
