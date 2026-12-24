# FoodRescue — MCA 4th Semester Project Documentation

## 1. Project Abstract
**FoodRescue** is an AI-powered full-stack web platform designed to minimize urban food wastage by connecting surplus food donors (restaurants, hotels, marriage halls, caterers, and individuals) with verified charitable organisations (NGOs) and delivery volunteers. Unlike traditional donation portals that rely on manual coordination, FoodRescue integrates a dedicated **FastAPI AI Matching Service** to rank suitable NGOs based on safety deadlines, distance, quantity fit, and category compatibility, and automatically dispatches the nearest verified available volunteer (**Option A**). Continuous browser-based **Real-Time GPS Tracking (Option B)** powered by Django Channels WebSockets enables NGOs and administrators to monitor food rescues live in Google Chrome until safe completion. The platform enforces production-grade authentication across all 4 roles with **email or username login**, **email verification on registration**, **single-use forgot/reset password links**, and full **Admin CRUD management** over Donors, NGOs, and Volunteers.

## 2. Objectives
1. Reduce edible surplus food wastage through fast, automated donor-to-NGO matching.
2. Enforce food safety by strictly excluding expired donations via an automated safety gate.
3. Eliminate delivery delays using **AI-based automatic nearest-volunteer assignment**.
4. Solve last-mile navigation difficulty with live GPS coordinates, Leaflet maps, and Google Maps directions.
5. Secure accounts across all 4 roles with email verification, password reset flows, JWT tokens, and RBAC.
6. Provide a clean, real-time Admin Control Center for analytics (meals rescued, kg saved, CO₂ prevented) and complete Donor/NGO/Volunteer management (view, search, edit, verify, delete).

## 3. Existing System vs. Proposed System
| Aspect | Existing Manual Process | Proposed FoodRescue System |
|---|---|---|
| Donor–NGO discovery | Phone calls / WhatsApp groups | Automated FastAPI AI ranking |
| Volunteer assignment | Manual negotiation | Automatic nearest-available GPS dispatch |
| Expiry control | No systematic tracking | Strict safety gate + expiry alerts |
| Location finding | Text addresses only | Live GPS + saved pins + Google Maps nav |
| Authentication | Weak/shared logins | JWT, username/email login, email verification & password reset |
| Admin management | Paper registers | Modern Admin dashboard with analytics, live map, and user CRUD |

## 4. System Architecture Diagram
```mermaid
flowchart LR
  User["Users (Donor / NGO / Volunteer / Admin)"] --> Chrome["Google Chrome"]
  Chrome --> React["React.js + Tailwind + Leaflet"]
  React -- "REST API (JWT)" --> Django["Django 5.2 + DRF Backend"]
  React -- "WebSockets (Live GPS & Alerts)" --> Channels["Django Channels"]
  Django -- "HTTP JSON" --> FastAPI["FastAPI AI Service"]
  FastAPI --> Match["NGO Match & Nearest Volunteer"]
  Django -- "SMTP / Console" --> Mail["Email Verification & Password Reset"]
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

*(Note: `users` includes both `is_email_verified` for email ownership confirmation and `is_verified` for Admin organization approval, created cleanly by Django migrations `0001_initial` and `0002_user_is_email_verified`.)*

## 6. Authentication & Security Flow
- **Unified RBAC (`core.User`)**: All 4 roles (`donor`, `ngo`, `volunteer`, `admin`) share one custom user model with JWT access/refresh tokens (`djangorestframework-simplejwt`).
- **Username or Email Login**: `/api/auth/login/` accepts either `username` or `email` (case-insensitive via `email__iexact`), while duplicate emails with differing casing are blocked during signup. No demo quick-fill buttons are exposed in the UI.
- **Email Verification on Signup**: Public registrations set `is_email_verified = False`, email a single-use signed link (`/verify-email?uid=...&token=...`) valid for 1 hour using `EmailVerificationTokenGenerator`, and block login (`403`, `code: "email_not_verified"`) until confirmed. Existing and admin accounts default to `is_email_verified = True`.
- **Forgot / Reset Password**: `/api/auth/forgot-password/` always returns a generic `200 OK` message to prevent account enumeration and sends a single-use, 1-hour reset link (`/reset-password?uid=...&token=...`) using Django's `default_token_generator`. `/api/auth/reset-password/` validates password rules via `validate_password()`.
- **Email Backend Switching**: Automatically uses SMTP (`EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USE_TLS`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`) when configured in `backend/.env`, falling back to `console.EmailBackend` in local development.

## 7. Key REST API & WebSocket Endpoints
| Group | Method & Path | Description |
|---|---|---|
| Auth | `POST /api/auth/register/` | Register donor/NGO/volunteer & send verification email |
| Auth | `POST /api/auth/verify-email/` | Verify user email using `uid` and `token` |
| Auth | `POST /api/auth/resend-verification/` | Resend verification link for unverified accounts |
| Auth | `POST /api/auth/login/` | Login with username or email; returns JWT tokens |
| Auth | `POST /api/auth/forgot-password/` | Send single-use password reset link |
| Auth | `POST /api/auth/reset-password/` | Set new password from reset token |
| Auth | `GET / PATCH /api/auth/me/` | Fetch or update current user profile |
| Donations | `GET / POST /api/donations/` | List donations / post surplus food & trigger AI matching |
| Matching | `GET / POST /api/donations/<id>/matches/` | View or re-run FastAPI NGO match scoring |
| Dispatch | `POST /api/donations/<id>/assign-ngo/` | Select NGO & auto-assign nearest available volunteer |
| Tracking | `POST /api/volunteer/location/` | Ingest live GPS coordinates & broadcast over WebSocket |
| Admin | `GET /api/admin/analytics/` | Platform KPIs, breakdowns, live volunteer/NGO pins |
| Admin | `GET /api/admin/users/` | List all users with Donor/NGO/Volunteer profiles |
| Admin | `PATCH /api/admin/users/<id>/` | Edit account and role-specific profile fields |
| Admin | `DELETE /api/admin/users/<id>/` | Delete donor, NGO, or volunteer (blocks admin deletion) |
| Admin | `PATCH /api/admin/users/<id>/verify/` | Toggle admin organization verification status |
| WebSocket | `ws/tracking/delivery/<delivery_id>/` | Real-time volunteer location & status stream |
| WebSocket | `ws/notifications/<user_id>/` | Real-time match, assignment & expiry alerts |
| WebSocket | `ws/live/` | Backend live-update consumer channel |

## 8. Use Case Summary
- **Donor**: Register with email verification, login via email/username, reset password if forgotten, post surplus food with GPS pin, inspect AI-ranked NGO scores, select NGO to auto-dispatch volunteer, accept/reject NGO requests, track delivery.
- **NGO**: Register with email verification, login via email/username, share exact GPS location, view AI food recommendations, request food, track volunteer live over WebSocket, submit feedback.
- **Volunteer**: Register with email verification, login via email/username, toggle Online/Offline, enable continuous GPS tracking, view auto-assigned delivery, navigate via Google Maps, update pickup/delivery status with optional proof image.
- **Admin**: View hero KPIs, analytics & live operations map; browse and search dedicated **Donors**, **NGOs**, **Volunteers**, and **All Users** tabs; view full profile details in a modal (with Google Maps link); edit user/profile details; verify/unverify organizations; delete donor/NGO/volunteer accounts safely with confirmation modal; retry AI delivery assignment; resolve complaints.

## 9. Testing Summary
Automated verification covers both backend logic and frontend build integrity:
- **Backend (`backend/tests/test_foodrescue.py`)**:
  - `FoodRescueWorkflowTest` — End-to-end registration, email verification, login, AI NGO matching, Option A auto-dispatch, live GPS update, and delivery completion.
  - `EmailAndUsernameLoginTest` — Username login, case-insensitive email login, explicit `email` field, and invalid password rejection.
  - `EmailVerificationFlowTest` — Blocked login before verification, resend verification, token verification, and invalid token rejection.
  - `PasswordResetFlowTest` — End-to-end forgot/reset password, single-use token invalidation, unknown email non-enumeration, and invalid token rejection.
  - `AdminUserUpdateTest` — Role-scoped admin edits, unauthorized access rejection, deleting donors/NGOs/volunteers, blocking admin deletion, and rejecting non-admin delete requests.
- **Frontend**: Production Vite build (`npm run build`) verified cleanly after UI and auth updates.

## 10. Key Viva Questions & Model Answers
1. **Why use both Django and FastAPI?**  
   *Django handles core business logic, JWT authentication, RBAC, email verification, password reset, admin operations, and ORM transactions; FastAPI is a lightweight, high-performance Python microservice dedicated purely to AI scoring and spatial matching. Separating them follows clean microservice principles and makes AI scaling independent.*
2. **Why is `Django 5.2 LTS` used instead of `Django 6.1`?**  
   *Django 6.1 requires MySQL 8.4+, while our environment runs MySQL 8.0.43. Pinning `Django>=5.2.8,<6.0` gives full LTS compatibility with both Python 3.14 and MySQL 8.0.11+.*
3. **Why keep `is_email_verified` separate from `is_verified`?**  
   *`is_email_verified` confirms that the user owns the email address they signed up with (checked automatically via a signed link). `is_verified` represents Admin approval of the Donor/NGO/Volunteer organization itself. Separating them lets admins revoke or approve organizations without breaking email confirmation state.*
4. **How do your Forgot Password and Email Verification tokens stay secure without extra database tables?**  
   *We use Django's HMAC-signed token generators (`default_token_generator` and a custom `EmailVerificationTokenGenerator`). Tokens expire after `PASSWORD_RESET_TIMEOUT = 3600` seconds (1 hour) and include state fields (`password`/`last_login` or `is_email_verified`/`email`) in their hash, so each token is automatically invalidated the moment it is used.*
5. **How do you calculate distance without paying for Google Distance Matrix on every request?**  
   *We use the Haversine great-circle formula with an urban road-factor multiplier (1.32×) and vehicle-specific average speeds to estimate road distance and ETA instantly. Turn-by-turn navigation opens Google Maps via free deep links (`https://www.google.com/maps/dir/?api=1&destination=lat,lng`).*
6. **How do you prevent two simultaneous food donations from assigning the same volunteer?**  
   *Inside `auto_assign_delivery()`, we wrap volunteer selection and status update inside `transaction.atomic()` using `select_for_update()` row-level locking, checking both `availability_status='available'` and absence of active deliveries.*
7. **How does real-time GPS tracking work in Google Chrome?**  
   *Using the browser `navigator.geolocation.watchPosition` API, coordinates are streamed while the volunteer session is active with permission granted. Django stores each coordinate in `volunteer_locations` and broadcasts it to the delivery's WebSocket room via Django Channels.*
8. **How does FoodRescue ensure food safety?**  
   *A strict expiry gate runs BEFORE scoring inside FastAPI (`safe_until <= now` → rejected immediately with zero matches), donors confirm hygiene before posting, and food expiring within 2 hours triggers smart expiry alerts.*
9. **What happens if an Admin deletes a Donor, NGO, or Volunteer?**  
   *Admin accounts cannot be deleted (`400 Bad Request`), and non-admins are blocked (`403 Forbidden`). Deleting a Donor cascades their posted donations; deleting an NGO cascades its requests/deliveries; deleting a Volunteer keeps existing delivery records intact with `volunteer = NULL` (`SET_NULL`) so rescue history is preserved.*
