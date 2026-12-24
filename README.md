# FoodRescue — AI-Powered Food Donation & Smart Matching Platform

**Tagline:** *Reduce Food Waste, Feed More People.*  
**MCA 4th Semester Final Project** — Full-stack, online-deployable web application built with **React.js, Tailwind CSS, Django 5.2 LTS + DRF + Channels (WebSockets), FastAPI, and MySQL 8.0**.

---

## Project Structure

```text
FoodRescue/
├── ai_service/        # FastAPI AI Matching Engine (NGO ranking + Auto Volunteer Assignment)
├── backend/           # Django 5.2 + DRF + JWT + Channels (WebSockets) main backend
├── database/          # foodrescue_db.sql (MySQL 8.0 reference schema — 11 tables)
├── frontend/          # React + Vite + Tailwind CSS + Leaflet live maps
├── render.yaml        # Cloud deployment blueprint for Render
├── start_dev.ps1      # One-click Windows PowerShell local launcher
└── MCA_PROJECT_DOCS.md # Complete MCA final report content, ER/Architecture diagrams, API docs & Viva Q&A
```

---

## Key Features Implemented

1. **4 User Roles with Secure Auth**: `Donor`, `NGO`, `Volunteer`, and `Admin` share a unified `users` table with JWT authentication (no hardcoded demo-login buttons in the sign-in UI).
2. **Username or Email Login**: Sign in at `/login` using either your **username** or **registered email address** (case-insensitive lookup).
3. **Email Verification on Signup**:
   - New public signups (`Donor`, `NGO`, `Volunteer`) start with `is_email_verified = False` and receive a **single-use, 1-hour verification link** (`/verify-email?uid=...&token=...`).
   - Sign-in is blocked (`403`, `email_not_verified`) until verified, with a built-in **Resend Verification Email** button on both the Register confirmation screen and the Login page.
   - Kept **separate** from `is_verified` (Admin organization approval).
4. **Forgot & Reset Password**:
   - Users of all 4 roles can request a **single-use, 1-hour password reset link** via `/forgot-password` and set a new password via `/reset-password?uid=...&token=...`.
   - Uses SMTP automatically when `EMAIL_HOST` is set in `backend/.env`; otherwise prints emails safely to the Django backend terminal during local development.
5. **AI Food Matching (`FastAPI /match-ngos`)**:
   - Strict **Food Safety Gate** — expired food is automatically excluded.
   - Weighted scoring: **40% Distance** (road-adjusted Haversine), **30% Quantity Fit**, **15% Category Match**, **15% Urgency/Reachability**.
6. **Automatic Nearest-Volunteer Assignment (`Option A`, `FastAPI /match-volunteer`)**:
   - Automatically selects the closest verified `available` volunteer inside an **atomic DB transaction (`select_for_update`)**.
   - Marks volunteer `busy` during delivery and automatically resets to `available` upon completion.
7. **Real-Time GPS Location Tracking (`Option B`)**:
   - Continuous Browser Geolocation API streaming (`useGeolocation.js`) pushed to Django Channels WebSockets + MySQL `volunteer_locations` history table.
   - Includes a **Simulate GPS Move (Demo)** button in the Volunteer Dashboard for indoor MCA viva presentations.
8. **Smart Maps & Navigation**:
   - Interactive OpenStreetMap (Leaflet) maps with **zero API key required** + one-click **Navigate in Google Maps** buttons for both pickup and NGO drop-off.
9. **Redesigned Admin Control Center (`/admin`)**:
   - Modern hero overview with quick-jump pills (**Donors**, **NGOs**, **Volunteers**, **CO₂ Saved**) and 4 KPI cards (**Meals Rescued**, **Total Users**, **Active Deliveries**, **Needs Attention**).
   - Live operations map with legend pills (**NGOs**, **Available**, **Busy**), category progress bars, and donation status breakdown.
   - Dedicated **Donors**, **NGOs**, **Volunteers**, and **All Users** tabs with live search across name, username, email, phone, organization, city, address, FSSAI license, registration number, and vehicle number.
   - **Full User Management**:
     - **View Details Modal** (all profile fields + email verification indicator + **Open in Google Maps**).
     - **Edit Details** (`PATCH /api/admin/users/<id>/`) with role-specific field validation.
     - **Verify / Unverify Toggle** (`PATCH /api/admin/users/<id>/verify/`).
     - **Delete Account** (`DELETE /api/admin/users/<id>/`) with confirmation modal and admin self-delete protection.
   - Pending delivery reassignment (**Retry AI Assignment**) and feedback/complaint resolution.

---

## Local Setup Guide (Windows)

### 1. MySQL 8.0 Database Setup
Open **MySQL Workbench** or **MySQL Command Line** and create an empty database so Django can create all tables (including auth/M2M tables and `is_email_verified`) via migrations:
```sql
CREATE DATABASE IF NOT EXISTS foodrescue_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```
*(Reference schema SQL for submission/documentation is available at `d:/My Project/FoodRescue/database/foodrescue_db.sql`. Do not run it before `python manage.py migrate`, since Django's `AbstractUser` table includes extra columns like `first_name`, `last_name`, and `is_email_verified` plus auth tables.)*

Then configure `backend/.env` (copy from `backend/.env.example`):
```env
DB_ENGINE=mysql
DB_NAME=foodrescue_db
DB_USER=root
DB_PASSWORD=YOUR_MYSQL_PASSWORD
DB_HOST=127.0.0.1
DB_PORT=3306

FASTAPI_URL=http://127.0.0.1:8001
CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
FRONTEND_URL=http://localhost:5173

# Optional SMTP (leave EMAIL_HOST blank to print verification/reset emails in the Django console)
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USE_TLS=True
EMAIL_HOST_USER=your_gmail@gmail.com
EMAIL_HOST_PASSWORD=your_16_char_app_password
DEFAULT_FROM_EMAIL=FoodRescue <your_gmail@gmail.com>
```
> **Note:** `DB_ENGINE` defaults to `mysql`. For quick offline testing without MySQL credentials, explicitly set `DB_ENGINE=sqlite`.  
> **Note:** `backend/requirements.txt` pins `Django>=5.2.8,<6.0` (Django 5.2 LTS) for full compatibility with **MySQL 8.0.x** and **Python 3.14**.

### 2. FastAPI AI Matching Service
```powershell
cd ai_service
pip install -r requirements.txt
uvicorn main:app --reload --port 8001
```
Verify Swagger AI Docs in Google Chrome: `http://localhost:8001/docs`

### 3. Django Backend (DRF + Channels)
Use a virtual environment (`backend/.venv`) to keep dependencies isolated:
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000
```
*(Optional)* Create sample Bhubaneswar data for local demos:
```powershell
.\.venv\Scripts\python.exe manage.py seed_foodrescue
```

### 4. Create or Update a Real Admin Account
```powershell
cd backend
.\.venv\Scripts\python.exe manage.py createsuperuser
```
Then promote the user's `role` to `'admin'` in MySQL:
```sql
UPDATE users SET role='admin', is_verified=1, is_email_verified=1 WHERE username='your_admin_username';
```
*(If an `admin` user already exists from seeding, update its email and password using `manage.py shell` instead.)*

### 5. React Frontend
```powershell
cd frontend
npm install
npm run dev
```
Open in Google Chrome: `http://localhost:5173`

Or launch all 3 servers together from the project root:
```powershell
.\start_dev.ps1
```
*(If blocked by PowerShell execution policy, run `powershell -ExecutionPolicy Bypass -File .\start_dev.ps1`.)*

---

## Automated Tests

```powershell
# Backend (uses SQLite in-memory test DB when DB_ENGINE=sqlite is set)
cd backend
$env:DB_ENGINE="sqlite"
.\.venv\Scripts\python.exe manage.py test tests.test_foodrescue

# Frontend production build check
cd ..\frontend
npm run build
```

---

## Key Frontend Routes

| Route | Purpose |
|---|---|
| `/` | Public landing page with live platform snapshot |
| `/donations` | Browse available food donations on map & list |
| `/about` | System architecture & AI formula overview |
| `/register` | Unified signup (`Donor`, `NGO`, `Volunteer`) with email verification |
| `/verify-email` | Confirms email address from verification link (`?uid=...&token=...`) |
| `/login` | Sign in with **username or email** (demo quick-fill buttons removed) |
| `/forgot-password` | Request a password reset link |
| `/reset-password` | Set a new password from reset link (`?uid=...&token=...`) |
| `/donor` | Donor dashboard (post food, AI NGO matches, requests, deliveries) |
| `/ngo` | NGO dashboard (AI recommendations, live GPS tracking, feedback) |
| `/volunteer` | Volunteer dashboard (live GPS streaming, auto-assigned deliveries) |
| `/admin` | Admin control center (analytics, Donors/NGOs/Volunteers CRUD, map, feedback) |

---

## Online Deployment Guide (Google Chrome Public URL)

1. **Database**: Create a managed MySQL 8 database (e.g., Aiven / Railway / PlanetScale) and let Django create tables via `python manage.py migrate`.
2. **Backend & AI Service (Render)**: Push this repository to GitHub (`.gitignore` excludes `.env`, `db.sqlite3`, `.venv/`, `node_modules/`, and build artifacts), connect it to [Render](https://render.com) using `render.yaml`, and configure environment variables (`DB_PASSWORD`, `DB_HOST`, `DB_USER`, `DB_NAME`, `FASTAPI_URL`, `CORS_ALLOWED_ORIGINS`, `FRONTEND_URL`, and SMTP `EMAIL_*` variables).
3. **Frontend (Vercel)**: Import the `frontend/` folder into [Vercel](https://vercel.com), set:
   - `VITE_API_URL=https://<your-django-service>.onrender.com/api`
   - `VITE_WS_URL=wss://<your-django-service>.onrender.com`
   `vercel.json` is already included for SPA routing!
