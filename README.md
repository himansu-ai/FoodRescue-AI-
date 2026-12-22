# FoodRescue — AI-Powered Food Donation & Smart Matching Platform

**Tagline:** *Reduce Food Waste, Feed More People.*  
**MCA 4th Semester Final Project** — Full-stack, online-deployable web application built with **React.js, Tailwind CSS, Django + DRF + Channels (WebSockets), FastAPI, and MySQL 8.0**.

---

## Project Structure

```text
FoodRescue/
├── ai_service/        # FastAPI AI Matching Engine (NGO ranking + Auto Volunteer Assignment)
├── backend/           # Django + DRF + JWT + Channels (WebSockets) main backend
├── database/          # foodrescue_db.sql (MySQL 8.0 schema for all 11 tables)
├── frontend/          # React + Vite + Tailwind CSS + Leaflet live maps
├── render.yaml        # Cloud deployment blueprint for Render
├── start_dev.ps1      # One-click Windows PowerShell local launcher
└── MCA_PROJECT_DOCS.md # Complete MCA final report content, ER/DFD/Use Case diagrams, Viva Q&A
```

---

## Key Features Implemented

1. **4 User Roles** with unified registration & JWT authentication: `Donor`, `NGO`, `Volunteer`, `Admin`.
2. **AI Food Matching (`FastAPI /match-ngos`)**:
   - Strict **Food Safety Gate** — expired food is automatically excluded.
   - Weighted scoring: **40% Distance** (road-adjusted Haversine), **30% Quantity Fit**, **15% Category Match**, **15% Urgency/Reachability**.
3. **Automatic Nearest-Volunteer Assignment (`Option A`, `FastAPI /match-volunteer`)**:
   - Automatically selects the closest verified `available` volunteer inside an **atomic DB transaction (`select_for_update`)**.
   - Marks volunteer `busy` during delivery and automatically resets to `available` upon completion.
4. **Real-Time GPS Location Tracking (`Option B`)**:
   - Continuous Browser Geolocation API streaming (`useGeolocation.js`) pushed to Django Channels WebSockets + MySQL `volunteer_locations` history table.
   - Includes a **Simulate GPS Move (Demo)** button in the Volunteer Dashboard for indoor MCA viva presentations!
5. **Smart Maps & Navigation**:
   - Interactive OpenStreetMap (Leaflet) maps with **zero API key required** + one-click **Navigate in Google Maps** buttons for both pickup and NGO drop-off.
6. **Admin Analytics & Verification**:
   - Live platform KPIs (Meals Rescued, kg Food Saved, CO₂ Prevented), operations map, user verification toggles, pending delivery reassignment, and feedback/complaint resolution.

---

## Local Setup Guide (Windows)

### 1. MySQL 8.0 Database Setup
Open **MySQL Workbench** or **MySQL Command Line** and create an empty database so Django can create all tables (including auth/M2M tables) via migrations:
```sql
CREATE DATABASE IF NOT EXISTS foodrescue_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```
*(Reference schema SQL for documentation/submission is available at `d:/My Project/FoodRescue/database/foodrescue_db.sql`. Do not run it before `python manage.py migrate`, since Django's `AbstractUser` table includes extra columns like `first_name` and `last_name` plus auth tables.)*

Then configure `backend/.env` (copy from `backend/.env.example`):
```env
DB_ENGINE=mysql
DB_NAME=foodrescue_db
DB_USER=root
DB_PASSWORD=YOUR_MYSQL_PASSWORD
DB_HOST=127.0.0.1
DB_PORT=3306
FASTAPI_URL=http://127.0.0.1:8001
```
*(Tip: For quick offline testing without MySQL credentials, set `DB_ENGINE=sqlite`.)*

### 2. FastAPI AI Matching Service
```powershell
cd ai_service
pip install -r requirements.txt
uvicorn main:app --reload --port 8001
```
Verify Swagger AI Docs in Google Chrome: `http://localhost:8001/docs`

### 3. Django Backend (DRF + Channels)
```powershell
cd backend
pip install -r requirements.txt
python manage.py makemigrations core
python manage.py migrate
python manage.py seed_foodrescue
python manage.py runserver 0.0.0.0:8000
```

### 4. React Frontend
```powershell
cd frontend
npm install
npm run dev
```
Open in Google Chrome: `http://localhost:5173`

Or run everything together using `.\start_dev.ps1`!

---

## Demo Login Accounts (Created by `seed_foodrescue`)

| Role | Username | Password | Description |
|---|---|---|---|
| **Donor** | `donor1` | `donor123` | Royal Spice Kitchen, Saheed Nagar |
| **NGO** | `ngo1` | `ngo123` | Hope Foundation Odisha, Unit 4 |
| **Volunteer** | `volunteer1` | `vol123` | Rahul Nayak (Nearest available bike volunteer) |
| **Admin** | `admin` | `admin123` | Full analytics, verification & live map |

*(Note: `volunteer4` is seeded intentionally closer to `donor1` but marked `busy`, so during your viva you can demonstrate how AI skips busy volunteers and picks `volunteer1`!)*

---

## Online Deployment Guide (Google Chrome Public URL)

1. **Database**: Create a managed MySQL 8 database (e.g., Aiven / Railway / PlanetScale) and run `database/foodrescue_db.sql`.
2. **Backend & AI Service (Render)**: Push this repository to GitHub, connect it to [Render](https://render.com) using `render.yaml`, and configure environment variables (`DB_PASSWORD`, `DB_HOST`, `FASTAPI_URL`, `CORS_ALLOWED_ORIGINS`).
3. **Frontend (Vercel)**: Import the `frontend/` folder into [Vercel](https://vercel.com), set:
   - `VITE_API_URL=https://<your-django-service>.onrender.com/api`
   - `VITE_WS_URL=wss://<your-django-service>.onrender.com`
   `vercel.json` is already included for SPA routing!
