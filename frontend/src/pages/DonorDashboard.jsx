import { useEffect, useState } from "react";
import { CheckCircle2, Clock, Crosshair, MapPin, PlusCircle, RefreshCw, Sparkles, Truck } from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import LiveMap from "../components/LiveMap";
import StatusBadge from "../components/StatusBadge";

function defaultSafeUntil() {
  const dt = new Date(Date.now() + 4 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

export default function DonorDashboard() {
  const { user } = useAuth();
  const profile = user?.donor_profile;

  const [tab, setTab] = useState("donations");
  const [donations, setDonations] = useState([]);
  const [requests, setRequests] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [selectedDonation, setSelectedDonation] = useState(null);
  const [matches, setMatches] = useState([]);
  const [matchSource, setMatchSource] = useState("");
  const [banner, setBanner] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    food_name: "",
    description: "",
    food_category: "vegetarian",
    quantity_packets: 50,
    unit_label: "packets",
    safe_until: defaultSafeUntil(),
    pickup_address: profile?.address || "Saheed Nagar, Bhubaneswar",
    city: profile?.city || "Bhubaneswar",
    pincode: profile?.pincode || "751007",
    latitude: Number(profile?.latitude || 20.2961),
    longitude: Number(profile?.longitude || 85.8435),
    hygiene_confirmed: true,
  });

  const loadAll = async () => {
    const [dRes, rRes, dlRes] = await Promise.all([
      api.get("/donations/", { params: { mine: "true" } }),
      api.get("/requests/"),
      api.get("/deliveries/"),
    ]);
    setDonations(dRes.data);
    setRequests(rRes.data);
    setDeliveries(dlRes.data);
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  const viewMatches = async (donation, rerun = false) => {
    setSelectedDonation(donation);
    try {
      if (rerun) {
        const res = await api.post(`/donations/${donation.id}/matches/`);
        setMatches(res.data.matches || []);
        setMatchSource(res.data.source || "");
      } else {
        const res = await api.get(`/donations/${donation.id}/matches/`);
        setMatches(res.data || []);
        setMatchSource("saved");
      }
      setTab("matches");
    } catch (err) {
      setBanner(err.response?.data?.detail || "Unable to fetch AI matches.");
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setBanner("");
    try {
      const payload = {
        ...form,
        safe_until: new Date(form.safe_until).toISOString(),
        maps_link: `https://www.google.com/maps?q=${form.latitude},${form.longitude}`,
      };
      const res = await api.post("/donations/", payload);
      setSelectedDonation(res.data.donation);
      setMatches(res.data.ai_matching?.matches || []);
      setMatchSource(res.data.ai_matching?.source || "fastapi");
      setBanner(
        `Donation posted! AI Matching (${res.data.ai_matching?.source}) found ${
          res.data.ai_matching?.matches?.length || 0
        } suitable NGO(s).`
      );
      setForm((f) => ({ ...f, food_name: "", description: "" }));
      await loadAll();
      setTab("matches");
    } catch (err) {
      setBanner(err.response?.data?.detail || "Failed to post donation.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssignNgo = async (ngoId) => {
    if (!selectedDonation) return;
    setBanner("");
    try {
      const res = await api.post(`/donations/${selectedDonation.id}/assign-ngo/`, { ngo_id: ngoId });
      const dl = res.data.delivery;
      setBanner(
        dl.volunteer_name
          ? `Assigned! Tracking ${dl.tracking_code} • Nearest Volunteer ${dl.volunteer_name} (${dl.distance_to_pickup_km} km away) automatically dispatched.`
          : `NGO selected (${dl.tracking_code}). No available volunteer online right now — status: Pending Assignment.`
      );
      await loadAll();
      setTab("deliveries");
    } catch (err) {
      setBanner(err.response?.data?.detail || "Could not assign NGO.");
    }
  };

  const handleAcceptReq = async (reqId) => {
    const res = await api.post(`/requests/${reqId}/accept/`);
    const dl = res.data.delivery;
    setBanner(
      dl.volunteer_name
        ? `Request accepted! Auto-assigned ${dl.volunteer_name} (${dl.tracking_code}).`
        : `Request accepted (${dl.tracking_code}). Waiting for an available volunteer.`
    );
    await loadAll();
    setTab("deliveries");
  };

  const handleRejectReq = async (reqId) => {
    await api.post(`/requests/${reqId}/reject/`);
    await loadAll();
  };

  const useGps = () => {
    navigator.geolocation?.getCurrentPosition((pos) => {
      setForm((f) => ({
        ...f,
        latitude: Number(pos.coords.latitude.toFixed(6)),
        longitude: Number(pos.coords.longitude.toFixed(6)),
      }));
    });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-brand-600">Donor Dashboard</span>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {profile?.organization_name || user?.full_name}
          </h1>
        </div>
        <button onClick={() => setTab("create")} className="btn-primary">
          <PlusCircle className="h-4 w-4" /> Donate Surplus Food
        </button>
      </div>

      {/* Quick KPIs */}
      <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        <Kpi label="Total Donations" value={donations.length} />
        <Kpi label="Packets Posted" value={donations.reduce((a, b) => a + b.quantity_packets, 0)} />
        <Kpi label="Pending Requests" value={requests.filter((r) => r.status === "pending").length} />
        <Kpi label="Active Deliveries" value={deliveries.filter((d) => d.status !== "delivered").length} />
      </div>

      {banner && (
        <div className="mt-5 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-medium text-brand-900">
          {banner}
        </div>
      )}

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: "donations", label: `My Donations (${donations.length})` },
          { id: "create", label: "Post Food" },
          { id: "matches", label: "AI NGO Matches" },
          { id: "requests", label: `Incoming Requests (${requests.length})` },
          { id: "deliveries", label: `Deliveries (${deliveries.length})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === t.id ? "bg-brand-600 text-white" : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab: My Donations */}
      {tab === "donations" && (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {donations.length === 0 ? (
            <div className="card col-span-full py-12 text-center text-sm text-slate-500">
              No donations posted yet. Click "Donate Surplus Food" to test AI matching!
            </div>
          ) : (
            donations.map((d) => (
              <div key={d.id} className="card p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">{d.food_name}</h3>
                    <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
                      <span>{d.quantity_packets} {d.unit_label}</span>
                      <span className="capitalize">{d.food_category.replace("_", " ")}</span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {d.is_expired ? "Expired" : `${d.minutes_remaining}m left`}
                      </span>
                    </div>
                  </div>
                  <StatusBadge status={d.status} />
                </div>

                {d.top_match && (
                  <div className="mt-3 rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-900">
                    <Sparkles className="mr-1 inline h-3.5 w-3.5 text-sky-600" />
                    #1 AI Match: <strong>{d.top_match.ngo_name}</strong> • Score {d.top_match.match_score} • {d.top_match.distance_km} km
                  </div>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  <button onClick={() => viewMatches(d, false)} className="btn-secondary !py-2 !text-xs">
                    <Sparkles className="h-3.5 w-3.5 text-brand-600" /> View AI Matches
                  </button>
                  <button onClick={() => viewMatches(d, true)} className="btn-secondary !py-2 !text-xs">
                    <RefreshCw className="h-3.5 w-3.5" /> Re-Run AI Match
                  </button>
                  {d.tracking_code && (
                    <span className="ml-auto self-center text-xs font-semibold text-indigo-700">
                      Track: {d.tracking_code}
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab: Post Food */}
      {tab === "create" && (
        <form onSubmit={handleCreate} className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="card space-y-4 p-6 lg:col-span-7">
            <h2 className="text-lg font-bold text-slate-900">Post Surplus Food Donation</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label">Food Name</label>
                <input className="input" required placeholder="e.g., Vegetable Biryani" value={form.food_name} onChange={(e) => setForm({ ...form, food_name: e.target.value })} />
              </div>
              <div>
                <label className="label">Food Category</label>
                <select className="input" value={form.food_category} onChange={(e) => setForm({ ...form, food_category: e.target.value })}>
                  <option value="vegetarian">Vegetarian</option>
                  <option value="non_vegetarian">Non-Vegetarian</option>
                  <option value="vegan">Vegan</option>
                  <option value="bakery">Bakery</option>
                  <option value="packaged">Packaged</option>
                  <option value="mixed">Mixed</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label">Quantity</label>
                  <input type="number" min={1} required className="input" value={form.quantity_packets} onChange={(e) => setForm({ ...form, quantity_packets: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="label">Unit</label>
                  <input className="input" value={form.unit_label} onChange={(e) => setForm({ ...form, unit_label: e.target.value })} />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="label">Safe Until (Consumption Deadline)</label>
                <input type="datetime-local" required className="input" value={form.safe_until} onChange={(e) => setForm({ ...form, safe_until: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Pickup Address</label>
                <input className="input" required value={form.pickup_address} onChange={(e) => setForm({ ...form, pickup_address: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Description / Packaging Notes</label>
                <textarea rows={2} className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Freshly packed in food-grade boxes..." />
              </div>
            </div>

            <label className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
              <input type="checkbox" required checked={form.hygiene_confirmed} onChange={(e) => setForm({ ...form, hygiene_confirmed: e.target.checked })} />
              I confirm this food is freshly prepared, hygienically stored, and safe for human consumption.
            </label>

            <button type="submit" disabled={submitting} className="btn-primary w-full !py-3">
              <Sparkles className="h-4 w-4" />
              {submitting ? "Posting & Running AI Match..." : "Post Food & Find Best NGOs (AI)"}
            </button>
          </div>

          <div className="card space-y-3 p-5 lg:col-span-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800">Pickup GPS Location</h3>
              <button type="button" onClick={useGps} className="btn-secondary !px-3 !py-1.5 !text-xs">
                <Crosshair className="h-3.5 w-3.5" /> Use GPS
              </button>
            </div>
            <p className="text-xs text-slate-500">Click anywhere on the map to adjust the exact pickup pin.</p>
            <LiveMap
              center={[form.latitude, form.longitude]}
              markers={[{ lat: form.latitude, lng: form.longitude, type: "pickup", label: "Pickup Point" }]}
              height="280px"
              onPickLocation={(pos) => setForm((f) => ({ ...f, ...pos }))}
            />
            <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
              <div className="rounded-lg bg-slate-50 px-3 py-2">Lat: <strong>{form.latitude}</strong></div>
              <div className="rounded-lg bg-slate-50 px-3 py-2">Lng: <strong>{form.longitude}</strong></div>
            </div>
          </div>
        </form>
      )}

      {/* Tab: AI NGO Matches */}
      {tab === "matches" && (
        <div className="mt-6 space-y-4">
          {!selectedDonation ? (
            <div className="card py-12 text-center text-sm text-slate-500">
              Select a donation from "My Donations" to inspect AI-ranked NGO matches.
            </div>
          ) : (
            <>
              <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-brand-600">
                    AI Recommendations ({matchSource || "FastAPI"})
                  </div>
                  <div className="text-lg font-bold text-slate-900">
                    {selectedDonation.food_name} ({selectedDonation.quantity_packets} {selectedDonation.unit_label})
                  </div>
                </div>
                <StatusBadge status={selectedDonation.status} />
              </div>

              {matches.length === 0 ? (
                <div className="card py-10 text-center text-sm text-slate-500">
                  No eligible matches (donation may be expired or no verified NGO is accepting right now).
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {matches.map((m) => (
                    <div key={m.id || m.ngo} className="card p-5">
                      <div className="flex items-start justify-between">
                        <div>
                          <span className="inline-flex rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-bold text-brand-800">
                            Rank #{m.rank_position}
                          </span>
                          <h3 className="mt-2 text-lg font-bold text-slate-900">{m.ngo_name}</h3>
                          <p className="text-xs text-slate-500">{m.ngo_address}</p>
                        </div>
                        <div className="text-right">
                          <div className="text-2xl font-black text-brand-600">{m.match_score}</div>
                          <div className="text-[10px] font-semibold uppercase text-slate-400">Match Score</div>
                        </div>
                      </div>

                      <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">{m.reason}</p>

                      <div className="mt-3 grid grid-cols-4 gap-2 text-center text-[11px]">
                        <ScoreMini label="Dist" val={m.distance_score} />
                        <ScoreMini label="Qty Fit" val={m.quantity_fit_score} />
                        <ScoreMini label="Category" val={m.category_score} />
                        <ScoreMini label="Urgency" val={m.urgency_score} />
                      </div>

                      <div className="mt-4 flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-600">
                          <MapPin className="mr-1 inline h-3.5 w-3.5 text-brand-600" />
                          {m.distance_km} km • ~{m.estimated_eta_minutes} min
                        </span>
                        {selectedDonation.status === "available" && (
                          <button onClick={() => handleAssignNgo(m.ngo)} className="btn-primary !py-2 !text-xs">
                            <Truck className="h-3.5 w-3.5" /> Select & Auto-Assign Volunteer
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Tab: Requests */}
      {tab === "requests" && (
        <div className="mt-6 space-y-3">
          {requests.length === 0 ? (
            <div className="card py-12 text-center text-sm text-slate-500">No incoming NGO requests yet.</div>
          ) : (
            requests.map((r) => (
              <div key={r.id} className="card flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-900">{r.ngo_name}</h3>
                    <StatusBadge status={r.status} />
                  </div>
                  <p className="mt-1 text-sm text-slate-600">
                    Requested <strong>{r.requested_quantity}</strong> of {r.donation_name}
                  </p>
                  {r.notes && <p className="mt-1 text-xs text-slate-500">{r.notes}</p>}
                </div>
                {r.status === "pending" && (
                  <div className="flex gap-2">
                    <button onClick={() => handleAcceptReq(r.id)} className="btn-primary !py-2 !text-xs">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Accept & Auto-Dispatch
                    </button>
                    <button onClick={() => handleRejectReq(r.id)} className="btn-secondary !py-2 !text-xs">
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab: Deliveries */}
      {tab === "deliveries" && (
        <div className="mt-6 space-y-4">
          {deliveries.length === 0 ? (
            <div className="card py-12 text-center text-sm text-slate-500">No deliveries dispatched yet.</div>
          ) : (
            deliveries.map((dl) => (
              <div key={dl.id} className="card grid gap-4 p-5 lg:grid-cols-12">
                <div className="space-y-2 lg:col-span-6">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-indigo-700">{dl.tracking_code}</span>
                    <StatusBadge status={dl.status} />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900">{dl.food_name}</h3>
                  <div className="text-sm text-slate-600">NGO: <strong>{dl.ngo_name}</strong></div>
                  <div className="text-sm text-slate-600">
                    Volunteer:{" "}
                    <strong>{dl.volunteer_name ? `${dl.volunteer_name} (${dl.volunteer_vehicle})` : "Pending AI Assignment"}</strong>
                  </div>
                  <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700">{dl.assignment_reason}</p>
                </div>
                <div className="lg:col-span-6">
                  <LiveMap
                    height="220px"
                    markers={[
                      { lat: dl.pickup_latitude, lng: dl.pickup_longitude, type: "pickup", label: "Pickup", sublabel: dl.donor_name },
                      { lat: dl.delivery_latitude, lng: dl.delivery_longitude, type: "delivery", label: "NGO", sublabel: dl.ngo_name },
                      ...(dl.volunteer_latitude
                        ? [{ lat: dl.volunteer_latitude, lng: dl.volunteer_longitude, type: "volunteer", label: dl.volunteer_name || "Volunteer" }]
                        : []),
                    ]}
                    polylines={[
                      {
                        points: [
                          [Number(dl.pickup_latitude), Number(dl.pickup_longitude)],
                          [Number(dl.delivery_latitude), Number(dl.delivery_longitude)],
                        ],
                        color: "#059669",
                        dashed: true,
                      },
                    ]}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function Kpi({ label, value }) {
  return (
    <div className="card p-4">
      <div className="text-2xl font-extrabold text-slate-900">{value}</div>
      <div className="text-xs font-medium text-slate-500">{label}</div>
    </div>
  );
}

function ScoreMini({ label, val }) {
  return (
    <div className="rounded-lg bg-slate-100 px-2 py-1.5">
      <div className="font-bold text-slate-800">{Math.round(Number(val || 0))}</div>
      <div className="text-[10px] text-slate-500">{label}</div>
    </div>
  );
}
