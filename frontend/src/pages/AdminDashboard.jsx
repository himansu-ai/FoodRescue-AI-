import { useEffect, useState } from "react";
import { CheckCircle2, RefreshCw, ShieldCheck } from "lucide-react";
import api from "../api/client";
import LiveMap from "../components/LiveMap";
import StatusBadge from "../components/StatusBadge";

export default function AdminDashboard() {
  const [analytics, setAnalytics] = useState(null);
  const [users, setUsers] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);
  const [tab, setTab] = useState("overview");
  const [banner, setBanner] = useState("");

  const loadAll = async () => {
    const [aRes, uRes, dRes, fRes] = await Promise.all([
      api.get("/admin/analytics/"),
      api.get("/admin/users/"),
      api.get("/deliveries/"),
      api.get("/feedback/"),
    ]);
    setAnalytics(aRes.data);
    setUsers(uRes.data);
    setDeliveries(dRes.data);
    setFeedbacks(fRes.data);
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  const toggleVerify = async (userId) => {
    await api.patch(`/admin/users/${userId}/verify/`);
    await loadAll();
  };

  const retryAssign = async (deliveryId) => {
    const res = await api.post(`/deliveries/${deliveryId}/retry-assign/`);
    setBanner(res.data.ai_volunteer_matching?.message || "Re-attempted AI volunteer assignment.");
    await loadAll();
  };

  const toggleResolve = async (fbId) => {
    await api.patch(`/feedback/${fbId}/resolve/`);
    await loadAll();
  };

  const totals = analytics?.totals || {};
  const mapMarkers = [
    ...(analytics?.ngos || []).map((n) => ({
      lat: n.latitude,
      lng: n.longitude,
      type: "ngo",
      label: n.name,
      sublabel: `NGO • Needs ${n.required_quantity} packets`,
    })),
    ...(analytics?.live_volunteers || []).map((v) => ({
      lat: v.latitude,
      lng: v.longitude,
      type: v.availability_status === "busy" ? "busy" : "volunteer",
      label: v.full_name,
      sublabel: `Volunteer (${v.availability_status}) • ${v.vehicle_type}`,
    })),
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-purple-600">
            Administrator Control Center
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900">Platform Analytics & Operations</h1>
        </div>
        <button onClick={loadAll} className="btn-secondary">
          <RefreshCw className="h-4 w-4" /> Refresh Live Data
        </button>
      </div>

      {banner && (
        <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-medium text-brand-900">
          {banner}
        </div>
      )}

      {/* Analytics KPIs */}
      <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        <Kpi label="Meals Rescued" value={totals.meals_rescued ?? 0} accent="text-brand-600" />
        <Kpi label="Food Saved (kg)" value={totals.estimated_kg_saved ?? 0} accent="text-emerald-700" />
        <Kpi label="CO₂ Saved (kg)" value={totals.estimated_co2_saved_kg ?? 0} accent="text-teal-700" />
        <Kpi label="Donors" value={totals.donors ?? 0} />
        <Kpi label="NGOs" value={totals.ngos ?? 0} />
        <Kpi label="Volunteers" value={totals.volunteers ?? 0} />
      </div>

      <div className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: "overview", label: "Live Map & Breakdown" },
          { id: "users", label: `Users & Verification (${users.length})` },
          { id: "deliveries", label: `Deliveries (${deliveries.length})` },
          { id: "feedback", label: `Feedback (${feedbacks.length})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === t.id ? "bg-purple-600 text-white" : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="card p-5 lg:col-span-7">
            <h2 className="mb-3 text-base font-bold text-slate-900">
              Live Operations Map (NGOs & Volunteers)
            </h2>
            <LiveMap markers={mapMarkers} height="340px" />
          </div>

          <div className="card space-y-5 p-5 lg:col-span-5">
            <div>
              <h3 className="text-sm font-bold text-slate-800">Donations by Category (Packets)</h3>
              <div className="mt-3 space-y-2.5">
                {(analytics?.category_breakdown || []).map((c) => {
                  const maxVal = Math.max(1, ...(analytics?.category_breakdown || []).map((x) => x.packets));
                  const pct = Math.round((c.packets / maxVal) * 100);
                  return (
                    <div key={c.food_category}>
                      <div className="flex justify-between text-xs font-medium text-slate-600">
                        <span className="capitalize">{c.food_category.replace("_", " ")}</span>
                        <span>{c.packets}</span>
                      </div>
                      <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-bold text-slate-800">Donation Status Counts</h3>
              <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
                {Object.entries(analytics?.status_breakdown || {}).map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-slate-50 p-2.5">
                    <div className="text-lg font-extrabold text-slate-900">{v}</div>
                    <div className="capitalize text-slate-500">{k.replace("_", " ")}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "users" && (
        <div className="card mt-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Verified</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{u.full_name}</td>
                  <td className="px-4 py-3 capitalize">{u.role}</td>
                  <td className="px-4 py-3 text-slate-600">{u.email}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        u.is_verified ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {u.is_verified ? "Verified" : "Pending"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {u.role !== "admin" && (
                      <button onClick={() => toggleVerify(u.id)} className="btn-secondary !px-3 !py-1.5 !text-xs">
                        Toggle Verify
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "deliveries" && (
        <div className="mt-6 space-y-3">
          {deliveries.map((dl) => (
            <div key={dl.id} className="card flex flex-wrap items-center justify-between gap-4 p-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-indigo-700">{dl.tracking_code}</span>
                  <StatusBadge status={dl.status} />
                </div>
                <div className="mt-1 font-bold text-slate-900">{dl.food_name}</div>
                <div className="text-xs text-slate-500">
                  {dl.donor_name} → {dl.ngo_name} • Volunteer: {dl.volunteer_name || "Unassigned"}
                </div>
              </div>
              {dl.status === "pending_assignment" && (
                <button onClick={() => retryAssign(dl.id)} className="btn-primary !py-2 !text-xs">
                  Retry AI Volunteer Assignment
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === "feedback" && (
        <div className="mt-6 space-y-3">
          {feedbacks.map((fb) => (
            <div key={fb.id} className="card flex flex-wrap items-center justify-between gap-4 p-4">
              <div>
                <div className="text-xs font-semibold uppercase text-slate-500">
                  {fb.feedback_type} • Rating {fb.rating}/5 • By {fb.user_name} ({fb.user_role})
                </div>
                <p className="mt-1 text-sm text-slate-800">{fb.comment}</p>
              </div>
              <button onClick={() => toggleResolve(fb.id)} className={fb.admin_resolved ? "btn-secondary !py-1.5 !text-xs" : "btn-primary !py-1.5 !text-xs"}>
                <CheckCircle2 className="h-3.5 w-3.5" />
                {fb.admin_resolved ? "Resolved" : "Mark Resolved"}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Kpi({ label, value, accent = "text-slate-900" }) {
  return (
    <div className="card p-4">
      <div className={`text-2xl font-extrabold ${accent}`}>{value}</div>
      <div className="text-xs font-medium text-slate-500">{label}</div>
    </div>
  );
}
