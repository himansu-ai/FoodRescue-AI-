import { Database, Layers, MapPin, Server, Shield, Sparkles } from "lucide-react";

export default function AboutPage() {
  const stack = [
    { icon: Layers, title: "React.js + Tailwind CSS", desc: "Responsive web application accessible directly in Google Chrome with Leaflet maps." },
    { icon: Server, title: "Django + DRF + Channels", desc: "Core backend APIs, JWT auth, role-based permissions, atomic transactions, and WebSockets." },
    { icon: Sparkles, title: "FastAPI AI Service", desc: "Dedicated Python microservice for NGO Smart Matching and Automatic Volunteer Assignment." },
    { icon: Database, title: "MySQL 8.0 Database", desc: "Normalized 11-table relational schema (`foodrescue_db`) with foreign keys and GPS history." },
    { icon: MapPin, title: "Live GPS + OpenStreetMap", desc: "Continuous browser Geolocation tracking plus one-click Google Maps turn-by-turn navigation." },
    { icon: Shield, title: "Food Safety & Verification", desc: "Strict expiry safety gates, hygiene confirmations, and admin verification controls." },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-3xl">
        <span className="text-xs font-bold uppercase tracking-wider text-brand-600">
          System Architecture & MCA Project Overview
        </span>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900 sm:text-4xl">
          How FoodRescue Works Under the Hood
        </h1>
        <p className="mt-4 text-base text-slate-600">
          FoodRescue separates core business operations (Django) from intelligent spatial scoring
          (FastAPI) while storing all state safely in MySQL 8.0. Real-time volunteer location streams
          update over WebSockets using Django Channels.
        </p>
      </div>

      <div className="mt-10 card p-6">
        <h2 className="text-lg font-bold text-slate-900">Architecture Flow</h2>
        <div className="mt-4 grid gap-3 text-center text-sm font-semibold sm:grid-cols-5">
          {[
            { box: "Google Chrome", sub: "React + Leaflet" },
            { box: "Django + DRF", sub: "JWT + WebSockets" },
            { box: "FastAPI AI", sub: "Haversine + Scoring" },
            { box: "MySQL 8.0", sub: "11 Tables" },
            { box: "Live Tracking", sub: "GPS + Maps Nav" },
          ].map((item, idx) => (
            <div key={item.box} className="relative rounded-2xl border border-brand-200 bg-brand-50 p-4">
              <div className="text-brand-800">{item.box}</div>
              <div className="mt-1 text-xs font-normal text-brand-700">{item.sub}</div>
              {idx < 4 && (
                <span className="hidden text-brand-500 sm:absolute sm:-right-2.5 sm:top-1/2 sm:block sm:-translate-y-1/2 sm:font-black">
                  →
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {stack.map((item) => (
          <div key={item.title} className="card p-5">
            <item.icon className="h-6 w-6 text-brand-600" />
            <h3 className="mt-3 text-base font-bold text-slate-900">{item.title}</h3>
            <p className="mt-1.5 text-sm text-slate-600">{item.desc}</p>
          </div>
        ))}
      </div>

      <div className="mt-10 card p-6">
        <h2 className="text-lg font-bold text-slate-900">AI Matching Formula (Explainable Scoring)</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl bg-slate-50 p-4">
            <h3 className="font-bold text-slate-800">1. AI Food-to-NGO Matching</h3>
            <ul className="mt-2 space-y-1 text-sm text-slate-600">
              <li>• <strong>Safety Gate First:</strong> Expired food strictly excluded.</li>
              <li>• <strong>40% Distance Score:</strong> Exponential decay over road-adjusted Haversine distance.</li>
              <li>• <strong>30% Quantity Fit:</strong> Matches donation packets with NGO requirement & capacity.</li>
              <li>• <strong>15% Category Match:</strong> Vegetarian, vegan, bakery, packaged compatibility.</li>
              <li>• <strong>15% Urgency Score:</strong> Ensures ETA fits inside safe consumption deadline.</li>
            </ul>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <h3 className="font-bold text-slate-800">2. Automatic Volunteer Assignment (Option A)</h3>
            <ul className="mt-2 space-y-1 text-sm text-slate-600">
              <li>• <strong>Eligibility Filter:</strong> Verified + Available + Zero active deliveries.</li>
              <li>• <strong>75% Proximity & ETA:</strong> Nearest volunteer using live GPS coordinates.</li>
              <li>• <strong>15% GPS Freshness:</strong> Prefers actively streaming volunteers (&le; 45 min).</li>
              <li>• <strong>10% Reliability Rating:</strong> Rewards consistently high-rated volunteers.</li>
              <li>• <strong>Atomic Lock:</strong> DB row locking prevents double-assigning simultaneously.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
