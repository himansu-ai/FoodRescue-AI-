import { useEffect, useState } from "react";
import { ClipboardList, Crosshair, HeartHandshake, MapPin, MessageSquare, PackageCheck, Sparkles, Truck } from "lucide-react";
import api, { WS_BASE, googleMapsNavUrl } from "../api/client";
import { useAuth } from "../context/AuthContext";
import LiveMap from "../components/LiveMap";
import StatusBadge from "../components/StatusBadge";

export default function NgoDashboard() {
  const { user, refreshProfile } = useAuth();
  const profile = user?.ngo_profile;

  const [tab, setTab] = useState("recommendations");
  const [recommendations, setRecommendations] = useState([]);
  const [requests, setRequests] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [liveCoords, setLiveCoords] = useState({});
  const [banner, setBanner] = useState("");
  const [feedback, setFeedback] = useState({ delivery: "", rating: 5, comment: "", feedback_type: "rating" });

  const loadAll = async () => {
    const [recRes, reqRes, dlRes] = await Promise.all([
      api.get("/ngo/recommendations/"),
      api.get("/requests/"),
      api.get("/deliveries/"),
    ]);
    setRecommendations(recRes.data);
    setRequests(reqRes.data);
    setDeliveries(dlRes.data);
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  // Subscribe to WebSocket live volunteer location updates for active deliveries
  useEffect(() => {
    const active = deliveries.filter((d) =>
      ["assigned", "heading_to_pickup", "picked_up", "in_transit"].includes(d.status)
    );
    const sockets = active.map((d) => {
      try {
        const ws = new WebSocket(`${WS_BASE}/ws/tracking/delivery/${d.id}/`);
        ws.onmessage = (e) => {
          const msg = JSON.parse(e.data);
          if (msg.event === "location_update") {
            setLiveCoords((prev) => ({
              ...prev,
              [d.id]: { lat: msg.data.latitude, lng: msg.data.longitude },
            }));
          } else if (msg.event === "status_update") {
            loadAll();
          }
        };
        return ws;
      } catch {
        return null;
      }
    });
    return () => sockets.forEach((ws) => ws && ws.close());
  }, [deliveries.length]);

  const requestFood = async (donationId) => {
    try {
      await api.post(`/donations/${donationId}/request/`, {
        requested_quantity: profile?.required_quantity,
      });
      setBanner("Food request submitted to donor!");
      loadAll();
    } catch (err) {
      setBanner(err.response?.data?.detail || "Could not submit request.");
    }
  };

  const shareExactLocation = () => {
    if (!navigator.geolocation) {
      setBanner("Browser geolocation not available.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        await api.patch("/ngo/location/", {
          latitude: lat,
          longitude: lng,
          maps_link: `https://www.google.com/maps?q=${lat},${lng}`,
        });
        await refreshProfile();
        setBanner(`Exact NGO GPS location saved (${lat}, ${lng}) for volunteer navigation!`);
      },
      () => setBanner("Location permission denied. Please allow location access in Chrome.")
    );
  };

  const submitFeedback = async (e) => {
    e.preventDefault();
    await api.post("/feedback/", {
      delivery: feedback.delivery || null,
      rating: Number(feedback.rating),
      comment: feedback.comment,
      feedback_type: feedback.feedback_type,
    });
    setBanner("Thank you! Your feedback has been submitted.");
    setFeedback({ delivery: "", rating: 5, comment: "", feedback_type: "rating" });
  };

  const activeDeliveries = deliveries.filter((delivery) =>
    ["assigned", "heading_to_pickup", "picked_up", "in_transit"].includes(delivery.status)
  );
  const pendingRequests = requests.filter((request) => request.status === "pending").length;

  return (
    <div className="dashboard-shell">
      <div className="dashboard-hero">
        <div className="absolute -right-8 -top-20 h-56 w-56 rounded-full bg-sky-300/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-sky-200">NGO workspace</span>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
              {profile?.organization_name || user?.full_name}
            </h1>
            <p className="mt-2 text-sm text-white/75">Find nearby food and keep incoming rescues on track.</p>
          </div>
          <button onClick={shareExactLocation} className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20">
            <Crosshair className="h-4 w-4" /> Share location
          </button>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <NgoKpi label="Packets needed" value={profile?.required_quantity || 0} icon={ClipboardList} />
        <NgoKpi label="Packets received" value={profile?.total_received_packets || 0} icon={PackageCheck} />
        <NgoKpi label="Pending requests" value={pendingRequests} icon={HeartHandshake} />
        <NgoKpi label="Active deliveries" value={activeDeliveries.length} icon={Truck} />
      </div>

      {banner && (
        <div className="mt-5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-medium text-sky-900">
          {banner}
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2 rounded-2xl bg-slate-100 p-1.5">
        {[
          { id: "recommendations", label: `AI Recommendations (${recommendations.length})` },
          { id: "deliveries", label: `Live Tracking (${deliveries.length})` },
          { id: "requests", label: `My Requests (${requests.length})` },
          { id: "feedback", label: "Feedback / Support" },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === t.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:bg-white/70"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "recommendations" && (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {recommendations.length === 0 ? (
            <div className="card col-span-full py-12 text-center text-sm text-slate-500">
              No active AI recommendations right now. Browse Available Food to request manually.
            </div>
          ) : (
            recommendations.map(({ match, donation }) => (
              <div key={match.id} className="card p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-bold text-sky-800">
                      <Sparkles className="h-3 w-3" /> Score {match.match_score}/100
                    </span>
                    <h3 className="mt-2 text-lg font-bold text-slate-900">{donation.food_name}</h3>
                    <p className="text-xs text-slate-500">{donation.donor_name}</p>
                  </div>
                  <div className="text-right text-xs text-slate-600">
                    <div className="font-bold text-slate-900">{donation.quantity_packets} {donation.unit_label}</div>
                    <div>{match.distance_km} km • ~{match.estimated_eta_minutes}m</div>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <span className="text-xs text-amber-700">Safe for {donation.minutes_remaining} min</span>
                  <button onClick={() => requestFood(donation.id)} className="btn-primary !py-2 !text-xs">
                    Request Food
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "deliveries" && (
        <div className="mt-6 space-y-4">
          {deliveries.length === 0 ? (
            <div className="card py-12 text-center text-sm text-slate-500">No active or past deliveries yet.</div>
          ) : (
            deliveries.map((dl) => {
              const live = liveCoords[dl.id];
              const volLat = live?.lat ?? dl.volunteer_latitude;
              const volLng = live?.lng ?? dl.volunteer_longitude;
              return (
                <div key={dl.id} className="card grid gap-5 p-5 lg:grid-cols-12">
                  <div className="space-y-2 lg:col-span-5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-indigo-700">{dl.tracking_code}</span>
                      <StatusBadge status={dl.status} />
                    </div>
                    <h3 className="text-lg font-bold text-slate-900">{dl.food_name}</h3>
                    <p className="text-sm text-slate-600">From: <strong>{dl.donor_name}</strong></p>
                    <p className="text-sm text-slate-600">
                      Volunteer:{" "}
                      <strong>{dl.volunteer_name ? `${dl.volunteer_name} (${dl.volunteer_phone || ""})` : "Awaiting assignment"}</strong>
                    </p>
                    {dl.distance_to_pickup_km && (
                      <p className="text-xs text-slate-500">
                        Pickup ETA ~{dl.estimated_minutes} min • Drop distance {dl.pickup_to_drop_km} km
                      </p>
                    )}
                    <a
                      href={googleMapsNavUrl(dl.delivery_latitude, dl.delivery_longitude)}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-secondary mt-2 !py-2 !text-xs"
                    >
                      <MapPin className="h-3.5 w-3.5 text-sky-600" /> View Delivery Pin in Google Maps
                    </a>
                    {live && (
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-600" />
                        Live GPS Stream Connected
                      </div>
                    )}
                  </div>
                  <div className="lg:col-span-7">
                    <LiveMap
                      height="260px"
                      markers={[
                        { lat: dl.pickup_latitude, lng: dl.pickup_longitude, type: "pickup", label: "Pickup", sublabel: dl.donor_name },
                        { lat: dl.delivery_latitude, lng: dl.delivery_longitude, type: "delivery", label: "Your NGO", sublabel: dl.delivery_address },
                        ...(volLat ? [{ lat: volLat, lng: volLng, type: "volunteer", label: dl.volunteer_name || "Volunteer", sublabel: "Live Location" }] : []),
                      ]}
                      polylines={[
                        {
                          points: [
                            [Number(dl.pickup_latitude), Number(dl.pickup_longitude)],
                            ...(volLat ? [[Number(volLat), Number(volLng)]] : []),
                            [Number(dl.delivery_latitude), Number(dl.delivery_longitude)],
                          ],
                          color: "#2563eb",
                          dashed: true,
                        },
                      ]}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === "requests" && (
        <div className="mt-6 space-y-3">
          {requests.map((r) => (
            <div key={r.id} className="card flex items-center justify-between p-4">
              <div>
                <div className="font-bold text-slate-900">{r.donation_name}</div>
                <div className="text-xs text-slate-500">
                  {r.donor_name} • Requested {r.requested_quantity} units
                </div>
              </div>
              <StatusBadge status={r.status} />
            </div>
          ))}
        </div>
      )}

      {tab === "feedback" && (
        <form onSubmit={submitFeedback} className="card mt-6 max-w-xl space-y-4 p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <MessageSquare className="h-5 w-5 text-sky-600" /> Submit Feedback or Complaint
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Type</label>
              <select className="input" value={feedback.feedback_type} onChange={(e) => setFeedback({ ...feedback, feedback_type: e.target.value })}>
                <option value="rating">Rating</option>
                <option value="complaint">Complaint</option>
                <option value="suggestion">Suggestion</option>
              </select>
            </div>
            <div>
              <label className="label">Rating (1–5)</label>
              <input type="number" min={1} max={5} className="input" value={feedback.rating} onChange={(e) => setFeedback({ ...feedback, rating: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label">Comment</label>
            <textarea rows={3} required className="input" value={feedback.comment} onChange={(e) => setFeedback({ ...feedback, comment: e.target.value })} />
          </div>
          <button type="submit" className="btn-primary">Submit Feedback</button>
        </form>
      )}
    </div>
  );
}

function NgoKpi({ label, value, icon: Icon }) {
  return (
    <div className="card flex items-center gap-3 p-4">
      <div className="rounded-xl bg-sky-50 p-2.5 text-sky-700"><Icon className="h-5 w-5" /></div>
      <div>
        <div className="text-2xl font-extrabold text-slate-900">{value}</div>
        <div className="text-xs font-medium text-slate-500">{label}</div>
      </div>
    </div>
  );
}
