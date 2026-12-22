import { useEffect, useState } from "react";
import { AlertTriangle, Clock, MapPin, Package, Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import LiveMap from "../components/LiveMap";
import StatusBadge from "../components/StatusBadge";

export default function AvailableDonationsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [donations, setDonations] = useState([]);
  const [category, setCategory] = useState("all");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  const load = async (cat = category) => {
    setLoading(true);
    try {
      const res = await api.get("/donations/", { params: { category: cat } });
      setDonations(res.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(category);
  }, [category]);

  const handleRequest = async (donationId) => {
    if (!user) {
      navigate("/login");
      return;
    }
    try {
      await api.post(`/donations/${donationId}/request/`, {});
      setMessage("Food request sent to donor! You will be notified when accepted.");
      load();
    } catch (err) {
      setMessage(err.response?.data?.detail || "Could not send request.");
    }
  };

  const markers = donations.map((d) => ({
    lat: d.latitude,
    lng: d.longitude,
    type: "donor",
    label: d.food_name,
    sublabel: `${d.donor_name} • ${d.quantity_packets} ${d.unit_label}`,
  }));

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900">Available Food Donations</h1>
          <p className="mt-1 text-sm text-slate-600">
            Browse verified surplus food currently safe for collection and rescue.
          </p>
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="input !w-auto"
        >
          <option value="all">All Categories</option>
          <option value="vegetarian">Vegetarian</option>
          <option value="non_vegetarian">Non-Vegetarian</option>
          <option value="vegan">Vegan</option>
          <option value="bakery">Bakery</option>
          <option value="packaged">Packaged</option>
          <option value="mixed">Mixed</option>
        </select>
      </div>

      {message && (
        <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800">
          {message}
        </div>
      )}

      {markers.length > 0 && (
        <div className="mt-6 card p-3">
          <LiveMap markers={markers} height="280px" />
        </div>
      )}

      {loading ? (
        <div className="py-16 text-center text-sm text-slate-500">Loading available donations...</div>
      ) : donations.length === 0 ? (
        <div className="mt-8 card py-16 text-center text-slate-500">No active food donations found.</div>
      ) : (
        <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {donations.map((d) => {
            const expiringSoon = !d.is_expired && d.minutes_remaining > 0 && d.minutes_remaining <= 120;
            return (
              <div key={d.id} className="card flex flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <StatusBadge status={d.status} />
                  {expiringSoon && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                      <AlertTriangle className="h-3 w-3" /> {d.minutes_remaining}m left
                    </span>
                  )}
                </div>
                <h3 className="mt-3 text-lg font-bold text-slate-900">{d.food_name}</h3>
                <p className="text-xs font-medium text-slate-500">{d.donor_name}</p>
                <p className="mt-2 line-clamp-2 text-sm text-slate-600">{d.description || "Freshly packed surplus food."}</p>

                <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <Package className="h-4 w-4 text-brand-600" />
                    <span className="font-semibold text-slate-800">
                      {d.quantity_packets} {d.unit_label}
                    </span>
                    <span className="capitalize text-slate-500">({d.food_category.replace("_", " ")})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-brand-600" />
                    <span className="truncate">{d.pickup_address}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-amber-600" />
                    <span>{d.is_expired ? "Expired" : `Safe for ${d.minutes_remaining} min`}</span>
                  </div>
                </div>

                {d.top_match && (
                  <div className="mt-4 rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-900">
                    <Sparkles className="mr-1 inline h-3.5 w-3.5 text-sky-600" />
                    Top AI Match: <strong>{d.top_match.ngo_name}</strong> ({d.top_match.match_score}/100)
                  </div>
                )}

                <div className="mt-auto pt-4">
                  {user?.role === "ngo" && d.status === "available" && !d.is_expired ? (
                    <button onClick={() => handleRequest(d.id)} className="btn-primary w-full">
                      Request This Food
                    </button>
                  ) : !user && d.status === "available" && !d.is_expired ? (
                    <button onClick={() => navigate("/login")} className="btn-secondary w-full">
                      Sign In as NGO to Request
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
