import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Brain,
  Clock,
  LifeBuoy,
  Mail,
  MapPin,
  MessageCircle,
  Navigation,
  ShieldCheck,
  Sparkles,
  Truck,
  Utensils,
} from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";

const SUPPORT_EMAIL = "foodsecure@help.in";

export default function HomePage() {
  const { user } = useAuth();
  const [stats, setStats] = useState({
    total_donors: 0,
    total_ngos: 0,
    total_volunteers: 0,
    available_volunteers: 0,
    active_donations: 0,
    completed_deliveries: 0,
    total_meals_rescued: 0,
  });
  const [supportForm, setSupportForm] = useState({
    name: "",
    email: "",
    role: "",
    field: "",
    correction: "",
    details: "",
  });

  useEffect(() => {
    if (user) {
      setSupportForm((current) => ({
        ...current,
        name: current.name || user.full_name || "",
        email: current.email || user.email || "",
        role: current.role || (["donor", "ngo", "volunteer"].includes(user.role) ? user.role : ""),
      }));
    }
  }, [user]);

  useEffect(() => {
    api.get("/public/overview/").then((r) => setStats(r.data)).catch(() => {});
  }, []);

  const updateSupportForm = (event) => {
    const { name, value } = event.target;
    setSupportForm((current) => ({ ...current, [name]: value }));
  };

  const sendCorrectionRequest = (event) => {
    event.preventDefault();
    const subject = `FoodRescue profile correction request - ${supportForm.role}`;
    const body = [
      "Hello FoodRescue Support,",
      "",
      "I would like to request a correction to my account information.",
      "",
      `Name: ${supportForm.name}`,
      `Registered email: ${supportForm.email}`,
      `Account type: ${supportForm.role}`,
      `Information to update: ${supportForm.field}`,
      `Correct information: ${supportForm.correction}`,
      "",
      "Additional details:",
      supportForm.details || "None",
    ].join("\n");
    window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-brand-900 via-brand-800 to-emerald-700 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.12),transparent_40%),radial-gradient(circle_at_80%_80%,rgba(245,158,11,0.18),transparent_45%)]" />
        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold backdrop-blur">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                AI-Powered Smart Food Matching & Auto Volunteer Dispatch
              </div>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
                Reduce Food Waste.
                <span className="block text-amber-300">Feed More People.</span>
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-emerald-50 sm:text-lg">
                FoodRescue connects surplus food from restaurants, hotels, and events with verified NGOs
                using a FastAPI AI matching engine, automatic nearest-volunteer assignment, and live
                real-time GPS tracking right inside Google Chrome.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-6 py-3.5 text-sm font-bold text-slate-900 shadow-lg transition hover:bg-amber-300"
                >
                  Start Donating or Volunteering
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/donations"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
                >
                  Explore Available Food
                </Link>
              </div>
            </div>

            {/* Live Impact Snapshot */}
            <div className="lg:col-span-5">
              <div className="rounded-3xl border border-white/20 bg-white/10 p-6 shadow-2xl backdrop-blur-md">
                <div className="mb-4 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-200">
                    Live Platform Snapshot
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-100">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300" />
                    Online
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <StatTile label="Meals Rescued" value={stats.total_meals_rescued} accent="text-amber-300" />
                  <StatTile label="Active Food Posts" value={stats.active_donations} accent="text-white" />
                  <StatTile label="Verified NGOs" value={stats.total_ngos} accent="text-emerald-200" />
                  <StatTile label="Live Volunteers" value={stats.available_volunteers} accent="text-sky-200" />
                </div>
                <div className="mt-5 rounded-2xl bg-slate-950/30 p-3.5 text-xs text-emerald-100">
                  <div className="font-semibold text-white">End-to-End Automated Flow</div>
                  <div className="mt-1">
                    Donor Posts Food → FastAPI Scores NGOs → Atomic Auto-Assign Nearest Volunteer → Live GPS Map
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Innovation Cards */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-slate-900">
            Two Intelligent AI Engines Working Together
          </h2>
          <p className="mt-3 text-slate-600">
            Unlike traditional CRUD donation portals, FoodRescue decides both <strong>where</strong> the
            food should go and <strong>who</strong> should pick it up automatically.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <FeatureCard
            icon={<Brain className="h-6 w-6 text-brand-600" />}
            title="AI Food Matching"
            desc="FastAPI scores NGOs using distance (40%), quantity fit (30%), category match (15%), and safe-time reachability (15%)."
          />
          <FeatureCard
            icon={<Truck className="h-6 w-6 text-amber-600" />}
            title="Auto Volunteer Dispatch"
            desc="Option A automatic assignment picks the nearest verified available volunteer inside an atomic DB transaction."
          />
          <FeatureCard
            icon={<Navigation className="h-6 w-6 text-sky-600" />}
            title="Real-Time GPS Tracking"
            desc="Option B continuous browser GPS streaming over Django Channels WebSockets with Google Maps turn-by-turn links."
          />
          <FeatureCard
            icon={<ShieldCheck className="h-6 w-6 text-rose-600" />}
            title="Safety-First Expiry Gate"
            desc="Strict food safety filter excludes expired donations automatically and surfaces alerts before safe consumption deadlines."
          />
        </div>
      </section>

      {/* Workflow Steps */}
      <section className="border-y border-slate-200 bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-center text-2xl font-extrabold text-slate-900">
            How Every Food Rescue Happens in Minutes
          </h2>
          <div className="mt-10 grid gap-6 md:grid-cols-4">
            {[
              { step: "01", icon: Utensils, title: "Donor Posts Surplus", text: "Add food name, quantity, photo, safe deadline, and GPS pickup pin." },
              { step: "02", icon: Brain, title: "AI Ranks NGOs", text: "FastAPI excludes expired items and ranks nearby verified NGOs with score breakdowns." },
              { step: "03", icon: MapPin, title: "Nearest Volunteer Assigned", text: "Available volunteer closest to the pickup gets assigned automatically with ETA." },
              { step: "04", icon: Clock, title: "Live Track & Deliver", text: "NGO tracks volunteer live on the map until delivery is completed and verified." },
            ].map((item) => (
              <div key={item.step} className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                <div className="flex items-center justify-between">
                  <span className="text-2xl font-black text-brand-200">{item.step}</span>
                  <item.icon className="h-5 w-5 text-brand-600" />
                </div>
                <h3 className="mt-3 text-base font-bold text-slate-900">{item.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="help-support" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
              <LifeBuoy className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900">
              Need a hand?
            </h2>
            <p className="mt-3 text-slate-600">
              Donors, NGOs, and volunteers can contact our support team for help using FoodRescue or
              correcting account details entered during registration.
            </p>
            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("FoodRescue help request")}`}
              className="mt-5 inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-3 text-sm font-semibold text-brand-800 transition hover:bg-brand-50"
            >
              <MessageCircle className="h-4 w-4" />
              Email support: {SUPPORT_EMAIL}
            </a>
            <p className="mt-3 text-xs text-slate-500">
              Email support is not live chat. Your email app will open so you can send your message.
            </p>
          </div>

          <form onSubmit={sendCorrectionRequest} className="card p-6 lg:col-span-7">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-xl bg-amber-50 p-2 text-amber-700">
                <Mail className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Request an account correction</h3>
                <p className="mt-1 text-sm text-slate-600">
                  Tell us which profile information needs fixing. We’ll prepare an email for you to review and send.
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label>
                <span className="label">Your name</span>
                <input className="input" name="name" value={supportForm.name} onChange={updateSupportForm} required />
              </label>
              <label>
                <span className="label">Registered email</span>
                <input
                  className="input"
                  name="email"
                  type="email"
                  value={supportForm.email}
                  onChange={updateSupportForm}
                  required
                />
              </label>
              <label>
                <span className="label">Account type</span>
                <select className="input" name="role" value={supportForm.role} onChange={updateSupportForm} required>
                  <option value="">Select your role</option>
                  <option value="donor">Donor</option>
                  <option value="ngo">NGO</option>
                  <option value="volunteer">Volunteer</option>
                </select>
              </label>
              <label>
                <span className="label">Information to update</span>
                <input
                  className="input"
                  name="field"
                  value={supportForm.field}
                  onChange={updateSupportForm}
                  placeholder="For example: organization name or phone"
                  required
                />
              </label>
              <label className="sm:col-span-2">
                <span className="label">Correct information</span>
                <input
                  className="input"
                  name="correction"
                  value={supportForm.correction}
                  onChange={updateSupportForm}
                  required
                />
              </label>
              <label className="sm:col-span-2">
                <span className="label">Additional details (optional)</span>
                <textarea
                  className="input min-h-24"
                  name="details"
                  value={supportForm.details}
                  onChange={updateSupportForm}
                />
              </label>
            </div>
            <button type="submit" className="btn-primary mt-5">
              Prepare correction email <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}

function StatTile({ label, value, accent }) {
  return (
    <div className="rounded-2xl bg-white/10 p-4">
      <div className={`text-3xl font-extrabold ${accent}`}>{value}</div>
      <div className="mt-1 text-xs font-medium text-emerald-100">{label}</div>
    </div>
  );
}

function FeatureCard({ icon, title, desc }) {
  return (
    <div className="card p-6 transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100">{icon}</div>
      <h3 className="mt-4 text-lg font-bold text-slate-900">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">{desc}</p>
    </div>
  );
}
