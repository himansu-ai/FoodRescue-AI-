import { useCallback, useEffect, useState } from "react";
import { Award, CheckCircle2, Navigation, PackageCheck, Radio, Truck } from "lucide-react";
import api, { googleMapsNavUrl } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useGeolocation } from "../hooks/useGeolocation";
import LiveMap from "../components/LiveMap";
import StatusBadge from "../components/StatusBadge";

const NEXT_STEPS = [
  { key: "heading_to_pickup", label: "Start Heading to Pickup" },
  { key: "picked_up", label: "Mark Food Picked Up" },
  { key: "in_transit", label: "In Transit to NGO" },
  { key: "delivered", label: "Complete Delivery" },
];

export default function VolunteerDashboard() {
  const { user, refreshProfile } = useAuth();
  const profile = user?.volunteer_profile;

  const [deliveries, setDeliveries] = useState([]);
  const [trackingOn, setTrackingOn] = useState(Boolean(profile?.is_tracking_enabled));
  const [banner, setBanner] = useState("");
  const [proofFile, setProofFile] = useState(null);

  const loadDeliveries = async () => {
    const res = await api.get("/deliveries/");
    setDeliveries(res.data);
  };

  useEffect(() => {
    loadDeliveries().catch(() => {});
  }, []);

  const pushLocation = useCallback(async (pos) => {
    try {
      await api.post("/volunteer/location/", pos);
      await refreshProfile();
    } catch {
      // silent retry on next tick
    }
  }, []);

  const { coords, error: gpsError, tracking } = useGeolocation({
    enabled: trackingOn,
    onPosition: pushLocation,
  });

  const activeDelivery = deliveries.find((d) =>
    ["assigned", "heading_to_pickup", "picked_up", "in_transit"].includes(d.status)
  );
  const completedDeliveries = deliveries.filter((d) => d.status === "delivered");

  const toggleAvailability = async (newStatus) => {
    try {
      await api.patch("/volunteer/status/", {
        availability_status: newStatus,
        is_tracking_enabled: newStatus === "available" ? trackingOn : false,
      });
      await refreshProfile();
      setBanner(`Status updated to ${newStatus.toUpperCase()}.`);
    } catch (err) {
      setBanner(err.response?.data?.detail || "Could not update status.");
    }
  };

  const updateStatus = async (deliveryId, newStatus) => {
    const formData = new FormData();
    formData.append("status", newStatus);
    if (proofFile && newStatus === "delivered") {
      formData.append("proof_image", proofFile);
    }
    await api.patch(`/deliveries/${deliveryId}/status/`, formData);
    setProofFile(null);
    setBanner(`Delivery marked as ${newStatus.replace("_", " ").toUpperCase()}.`);
    await Promise.all([loadDeliveries(), refreshProfile()]);
  };

  const currentLat = coords?.latitude ?? Number(profile?.current_latitude || 20.2961);
  const currentLng = coords?.longitude ?? Number(profile?.current_longitude || 85.8245);

  return (
    <div className="dashboard-shell">
      <div className="dashboard-hero">
        <div className="absolute -right-8 -top-20 h-56 w-56 rounded-full bg-amber-300/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-amber-200">Volunteer workspace</span>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">{user?.full_name}</h1>
            <div className="mt-3 flex items-center gap-2">
              <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold capitalize text-white">
                {profile?.availability_status || "offline"}
              </span>
              <span className="text-xs text-white/70">{tracking ? "GPS is sharing your location" : "GPS sharing is off"}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setTrackingOn((v) => !v)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm transition ${
                trackingOn ? "bg-emerald-500 text-white hover:bg-emerald-400" : "border border-white/25 bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <Radio className={`h-4 w-4 ${tracking ? "animate-pulse" : ""}`} />
              {trackingOn ? "GPS on" : "Start GPS"}
            </button>
            {profile?.availability_status !== "busy" && (
              <button
                onClick={() =>
                  toggleAvailability(profile?.availability_status === "available" ? "offline" : "available")
                }
                className="rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
              >
                Set {profile?.availability_status === "available" ? "offline" : "available"}
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <VolunteerKpi label="Completed deliveries" value={profile?.completed_deliveries || 0} icon={PackageCheck} />
        <VolunteerKpi label="Active assignment" value={activeDelivery ? 1 : 0} icon={Truck} />
        <VolunteerKpi label="Rating" value={`${profile?.rating || "5.0"}/5`} icon={Award} />
      </div>

      {gpsError && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
          {gpsError}
        </div>
      )}
      {banner && (
        <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-medium text-brand-900">
          {banner}
        </div>
      )}

      {/* Active Automatic Assignment */}
      <div className="mt-6">
        <h2 className="text-lg font-bold text-slate-900">Active Automatic Assignment</h2>
        {!activeDelivery ? (
          <div className="card mt-3 p-8 text-center">
            <p className="text-sm font-medium text-slate-600">
              No active assignment right now. Stay <strong>Available</strong> with Live GPS enabled —
              FoodRescue AI will automatically assign you when the nearest pickup matches!
            </p>
            <div className="mt-5">
              <LiveMap
                height="240px"
                center={[currentLat, currentLng]}
                markers={[{ lat: currentLat, lng: currentLng, type: "volunteer", label: "Your Live GPS Position" }]}
              />
            </div>
          </div>
        ) : (
          <div className="card mt-3 grid gap-6 p-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-6">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-indigo-700">{activeDelivery.tracking_code}</span>
                <StatusBadge status={activeDelivery.status} />
              </div>

              <div>
                <h3 className="text-xl font-extrabold text-slate-900">
                  {activeDelivery.food_name} ({activeDelivery.quantity_packets} {activeDelivery.unit_label})
                </h3>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs">
                  <div className="font-bold uppercase text-emerald-800">Pickup (Donor)</div>
                  <div className="mt-1 font-semibold text-slate-900">{activeDelivery.donor_name}</div>
                  <div className="text-slate-600">{activeDelivery.pickup_address}</div>
                  <a
                    href={googleMapsNavUrl(activeDelivery.pickup_latitude, activeDelivery.pickup_longitude)}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline"
                  >
                    <Navigation className="h-3.5 w-3.5" /> Navigate in Google Maps
                  </a>
                </div>
                <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs">
                  <div className="font-bold uppercase text-sky-800">Delivery (NGO)</div>
                  <div className="mt-1 font-semibold text-slate-900">{activeDelivery.ngo_name}</div>
                  <div className="text-slate-600">{activeDelivery.delivery_address}</div>
                  <a
                    href={googleMapsNavUrl(activeDelivery.delivery_latitude, activeDelivery.delivery_longitude)}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 font-bold text-sky-700 hover:underline"
                  >
                    <Navigation className="h-3.5 w-3.5" /> Navigate in Google Maps
                  </a>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 p-3">
                <label className="label">Optional Proof of Delivery Photo</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                  className="text-xs text-slate-600"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {NEXT_STEPS.map((st) => (
                  <button
                    key={st.key}
                    onClick={() => updateStatus(activeDelivery.id, st.key)}
                    disabled={activeDelivery.status === st.key}
                    className={st.key === "delivered" ? "btn-primary !py-2 !text-xs" : "btn-secondary !py-2 !text-xs"}
                  >
                    {st.key === "delivered" && <CheckCircle2 className="h-3.5 w-3.5" />}
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6">
              <LiveMap
                height="340px"
                markers={[
                  { lat: activeDelivery.pickup_latitude, lng: activeDelivery.pickup_longitude, type: "pickup", label: "Pickup", sublabel: activeDelivery.donor_name },
                  { lat: activeDelivery.delivery_latitude, lng: activeDelivery.delivery_longitude, type: "delivery", label: "NGO", sublabel: activeDelivery.ngo_name },
                  { lat: currentLat, lng: currentLng, type: "volunteer", label: "You (Live GPS)" },
                ]}
                polylines={[
                  {
                    points: [
                      [currentLat, currentLng],
                      [Number(activeDelivery.pickup_latitude), Number(activeDelivery.pickup_longitude)],
                      [Number(activeDelivery.delivery_latitude), Number(activeDelivery.delivery_longitude)],
                    ],
                    color: "#f59e0b",
                    dashed: true,
                  },
                ]}
              />
            </div>
          </div>
        )}
      </div>

      {/* Delivery History */}
      <div className="mt-8">
        <h2 className="text-lg font-bold text-slate-900">Completed Deliveries ({completedDeliveries.length})</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {completedDeliveries.map((dl) => (
            <div key={dl.id} className="card flex items-center justify-between p-4">
              <div>
                <div className="font-mono text-xs font-bold text-brand-700">{dl.tracking_code}</div>
                <div className="font-bold text-slate-900">{dl.food_name}</div>
                <div className="text-xs text-slate-500">
                  {dl.donor_name} → {dl.ngo_name}
                </div>
              </div>
              <StatusBadge status={dl.status} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function VolunteerKpi({ label, value, icon: Icon }) {
  return (
    <div className="card flex items-center gap-3 p-4">
      <div className="rounded-xl bg-amber-50 p-2.5 text-amber-700"><Icon className="h-5 w-5" /></div>
      <div>
        <div className="text-2xl font-extrabold text-slate-900">{value}</div>
        <div className="text-xs font-medium text-slate-500">{label}</div>
      </div>
    </div>
  );
}
