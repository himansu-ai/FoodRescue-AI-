import { useEffect, useState } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ClipboardList,
  Edit2,
  Eye,
  HeartHandshake,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  Truck,
  Users,
  X,
} from "lucide-react";
import api, { googleMapsNavUrl } from "../api/client";
import LiveMap from "../components/LiveMap";
import StatusBadge from "../components/StatusBadge";

const profileFields = {
  donor: [
    { name: "organization_name", label: "Organization name" },
    {
      name: "donor_type",
      label: "Donor type",
      type: "select",
      options: ["restaurant", "hotel", "event_hall", "caterer", "individual"],
    },
    { name: "fssai_license", label: "FSSAI license" },
    { name: "address", label: "Address" },
    { name: "city", label: "City" },
    { name: "pincode", label: "Pincode" },
  ],
  ngo: [
    { name: "organization_name", label: "Organization name" },
    { name: "registration_number", label: "Registration number" },
    { name: "description", label: "Description", type: "textarea" },
    { name: "address", label: "Address" },
    { name: "city", label: "City" },
    { name: "pincode", label: "Pincode" },
    { name: "required_quantity", label: "Required packets", type: "number", min: 1 },
    { name: "serving_capacity", label: "Serving capacity", type: "number", min: 1 },
    { name: "is_accepting_donations", label: "Accepting donations", type: "checkbox" },
  ],
  volunteer: [
    {
      name: "vehicle_type",
      label: "Vehicle type",
      type: "select",
      options: ["bicycle", "bike", "scooter", "car", "van"],
    },
    { name: "vehicle_number", label: "Vehicle number" },
    { name: "city", label: "City" },
    {
      name: "availability_status",
      label: "Availability",
      type: "select",
      options: ["available", "busy", "offline"],
    },
  ],
};

const ROLE_STYLES = {
  donor: {
    avatar: "bg-emerald-100 text-emerald-700",
    pill: "bg-emerald-50 text-emerald-700 ring-emerald-200/70",
    bar: "bg-emerald-500",
  },
  ngo: {
    avatar: "bg-sky-100 text-sky-700",
    pill: "bg-sky-50 text-sky-700 ring-sky-200/70",
    bar: "bg-sky-500",
  },
  volunteer: {
    avatar: "bg-amber-100 text-amber-700",
    pill: "bg-amber-50 text-amber-700 ring-amber-200/70",
    bar: "bg-amber-500",
  },
  admin: {
    avatar: "bg-purple-100 text-purple-700",
    pill: "bg-purple-50 text-purple-700 ring-purple-200/70",
    bar: "bg-purple-500",
  },
};

export default function AdminDashboard() {
  const [analytics, setAnalytics] = useState(null);
  const [users, setUsers] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);
  const [tab, setTab] = useState("overview");
  const [searchQuery, setSearchQuery] = useState("");
  const [banner, setBanner] = useState("");
  const [loading, setLoading] = useState(false);
  const [viewingUser, setViewingUser] = useState(null);
  const [editingUser, setEditingUser] = useState(null);
  const [deletingUser, setDeletingUser] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [deletingInProgress, setDeletingInProgress] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [editError, setEditError] = useState("");
  const [savingUser, setSavingUser] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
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
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  const toggleVerify = async (userId) => {
    await api.patch(`/admin/users/${userId}/verify/`);
    await loadAll();
  };

  const confirmDeleteUser = async () => {
    if (!deletingUser) return;
    setDeletingInProgress(true);
    setDeleteError("");
    try {
      const { data } = await api.delete(`/admin/users/${deletingUser.id}/`);
      setDeletingUser(null);
      setBanner(data?.detail || `Deleted ${deletingUser.role} account.`);
      await loadAll();
    } catch (error) {
      setDeleteError(
        error.response?.data?.detail || "Unable to delete this account. Please try again."
      );
    } finally {
      setDeletingInProgress(false);
    }
  };

  const startEditingUser = (user) => {
    const profile = user[`${user.role}_profile`] || {};
    setEditingUser(user);
    setEditForm({
      full_name: user.full_name || "",
      email: user.email || "",
      phone: user.phone || "",
      ...Object.fromEntries(
        (profileFields[user.role] || []).map(({ name }) => [name, profile[name] ?? ""])
      ),
    });
    setEditError("");
  };

  const saveUser = async (event) => {
    event.preventDefault();
    setSavingUser(true);
    setEditError("");
    try {
      const { data } = await api.patch(`/admin/users/${editingUser.id}/`, editForm);
      setUsers((current) => current.map((user) => (user.id === data.id ? data : user)));
      setEditingUser(null);
      setBanner(`Updated details for ${data.full_name}.`);
    } catch (error) {
      const responseData = error.response?.data;
      setEditError(
        responseData?.detail ||
          (responseData && Object.values(responseData).flat().join(" ")) ||
          "Unable to update this user. Please try again."
      );
    } finally {
      setSavingUser(false);
    }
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
  const needsAttention = (totals.pending_assignments || 0) + (totals.open_complaints || 0);

  const filterUsers = (list) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((u) => {
      const profile = u.donor_profile || u.ngo_profile || u.volunteer_profile || {};
      const haystack = [
        u.full_name,
        u.username,
        u.email,
        u.phone,
        u.role,
        profile.organization_name,
        profile.city,
        profile.address,
        profile.vehicle_number,
        profile.vehicle_type,
        profile.fssai_license,
        profile.registration_number,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  };

  const donors = users.filter((u) => u.role === "donor");
  const ngos = users.filter((u) => u.role === "ngo");
  const volunteers = users.filter((u) => u.role === "volunteer");
  const filteredDonors = filterUsers(donors);
  const filteredNgos = filterUsers(ngos);
  const filteredVolunteers = filterUsers(volunteers);
  const filteredUsers = filterUsers(users);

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

  const tabs = [
    { id: "overview", label: "Overview", icon: ClipboardList },
    { id: "donors", label: "Donors", count: donors.length, icon: Store },
    { id: "ngos", label: "NGOs", count: ngos.length, icon: Building2 },
    { id: "volunteers", label: "Volunteers", count: volunteers.length, icon: Truck },
    { id: "users", label: "All Users", count: users.length, icon: Users },
    { id: "deliveries", label: "Deliveries", count: deliveries.length, icon: MapPin },
    { id: "feedback", label: "Feedback", count: feedbacks.length, icon: Star },
  ];

  const categoryRows = analytics?.category_breakdown || [];
  const maxCategoryPackets = Math.max(1, ...categoryRows.map((x) => x.packets));

  return (
    <div className="dashboard-shell space-y-6">
      {/* Hero Header */}
      <section className="dashboard-hero">
        <div className="pointer-events-none absolute -right-12 -top-24 h-64 w-64 rounded-full bg-emerald-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-12 h-56 w-56 rounded-full bg-teal-300/10 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-emerald-100">
              <span className="h-2 w-2 rounded-full bg-emerald-300" />
              Admin Control Center
            </span>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
              FoodRescue Overview
            </h1>
            <p className="mt-1.5 text-sm text-white/75">
              Track rescues, manage donors, NGOs, and volunteers in one clean place.
            </p>
          </div>
          <button
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        <div className="relative mt-6 flex flex-wrap gap-2">
          <HeroPill label="Donors" value={donors.length} onClick={() => setTab("donors")} />
          <HeroPill label="NGOs" value={ngos.length} onClick={() => setTab("ngos")} />
          <HeroPill label="Volunteers" value={volunteers.length} onClick={() => setTab("volunteers")} />
          <HeroPill
            label="CO₂ Saved"
            value={`${totals.estimated_co2_saved_kg ?? 0} kg`}
          />
        </div>
      </section>

      {banner && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            {banner}
          </span>
          <button
            type="button"
            onClick={() => setBanner("")}
            className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100"
            aria-label="Dismiss message"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 4 Clean KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard
          label="Meals Rescued"
          value={totals.meals_rescued ?? 0}
          sub={`${totals.estimated_kg_saved ?? 0} kg food saved`}
          icon={HeartHandshake}
          iconStyle="bg-emerald-100 text-emerald-700"
        />
        <KpiCard
          label="Total Users"
          value={totals.users ?? users.length}
          sub={`${donors.length} donors • ${ngos.length} NGOs • ${volunteers.length} vols`}
          icon={Users}
          iconStyle="bg-indigo-100 text-indigo-700"
        />
        <KpiCard
          label="Active Deliveries"
          value={totals.active_deliveries ?? 0}
          sub={`${deliveries.length} total recorded`}
          icon={Truck}
          iconStyle="bg-sky-100 text-sky-700"
        />
        <KpiCard
          label="Needs Attention"
          value={needsAttention}
          sub={
            needsAttention === 0
              ? "Everything looks good"
              : `${totals.pending_assignments || 0} pending • ${totals.open_complaints || 0} open`
          }
          icon={needsAttention === 0 ? CheckCircle2 : AlertCircle}
          iconStyle={
            needsAttention === 0
              ? "bg-emerald-100 text-emerald-700"
              : "bg-amber-100 text-amber-700"
          }
        />
      </div>

      {/* Segmented Navigation Bar */}
      <nav className="flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
        {tabs.map(({ id, label, count, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                active
                  ? "bg-slate-900 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
              {typeof count === "number" && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* OVERVIEW */}
      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="card p-5 lg:col-span-7">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">Live Operations Map</h2>
                <p className="text-xs text-slate-500">Real-time NGO pins and volunteer locations</p>
              </div>
              <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-sky-700">
                  <span className="h-2 w-2 rounded-full bg-sky-500" /> NGOs
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-amber-700">
                  <span className="h-2 w-2 rounded-full bg-amber-500" /> Available
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-rose-700">
                  <span className="h-2 w-2 rounded-full bg-rose-500" /> Busy
                </span>
              </div>
            </div>
            <LiveMap markers={mapMarkers} height="360px" />
          </div>

          <div className="flex flex-col gap-5 lg:col-span-5">
            <div className="card p-5">
              <h3 className="text-sm font-bold text-slate-900">Food by Category</h3>
              <p className="text-xs text-slate-500">Total packets donated</p>
              <div className="mt-4 space-y-3">
                {categoryRows.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400">No donations yet.</p>
                ) : (
                  categoryRows.map((c) => {
                    const pct = Math.round((c.packets / maxCategoryPackets) * 100);
                    return (
                      <div key={c.food_category}>
                        <div className="flex justify-between text-xs font-semibold text-slate-700">
                          <span className="capitalize">{c.food_category.replace("_", " ")}</span>
                          <span className="text-slate-900">{c.packets}</span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-brand-500 to-emerald-400 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="card p-5">
              <h3 className="text-sm font-bold text-slate-900">Donation Status</h3>
              <div className="mt-3 grid grid-cols-3 gap-2.5 text-center">
                {Object.entries(analytics?.status_breakdown || {}).map(([k, v]) => (
                  <div
                    key={k}
                    className="rounded-xl border border-slate-100 bg-slate-50/80 px-2 py-3"
                  >
                    <div className="text-xl font-extrabold text-slate-900">{v}</div>
                    <div className="mt-0.5 text-[11px] font-medium capitalize text-slate-500">
                      {k.replace("_", " ")}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SHARED SEARCH BAR */}
      {(tab === "donors" || tab === "ngos" || tab === "volunteers" || tab === "users") && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${tab === "users" ? "all users" : tab} by name, email, phone, city...`}
              className="input !rounded-2xl !bg-white !pl-10 shadow-sm"
            />
          </div>
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="text-xs font-semibold text-slate-500 transition hover:text-slate-900"
            >
              Clear filter
            </button>
          )}
        </div>
      )}

      {/* DONORS */}
      {tab === "donors" && (
        <DirectoryGrid emptyText="No donors match your search.">
          {filteredDonors.map((u) => {
            const p = u.donor_profile || {};
            return (
              <ProfileCard
                key={u.id}
                role="donor"
                initials={getInitials(p.organization_name || u.full_name)}
                title={p.organization_name || u.full_name}
                subtitle={`${u.full_name} • ${(p.donor_type || "donor").replace("_", " ")}`}
                verified={u.is_verified}
                email={u.email}
                emailVerified={u.is_email_verified}
                phone={u.phone}
                location={[p.city, p.pincode].filter(Boolean).join(" - ") || p.address}
                metrics={[
                  { label: "Donations", value: p.total_donations_count ?? 0, tone: "text-emerald-700" },
                  { label: "Packets", value: p.total_packets_donated ?? 0 },
                ]}
                onView={() => setViewingUser(u)}
                onEdit={() => startEditingUser(u)}
                onToggleVerify={() => toggleVerify(u.id)}
                onDelete={() => {
                  setDeleteError("");
                  setDeletingUser(u);
                }}
              />
            );
          })}
        </DirectoryGrid>
      )}

      {/* NGOS */}
      {tab === "ngos" && (
        <DirectoryGrid emptyText="No NGOs match your search.">
          {filteredNgos.map((u) => {
            const p = u.ngo_profile || {};
            return (
              <ProfileCard
                key={u.id}
                role="ngo"
                initials={getInitials(p.organization_name || u.full_name)}
                title={p.organization_name || u.full_name}
                subtitle={u.full_name}
                badge={
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      p.is_accepting_donations
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {p.is_accepting_donations ? "Accepting" : "Paused"}
                  </span>
                }
                verified={u.is_verified}
                email={u.email}
                emailVerified={u.is_email_verified}
                phone={u.phone}
                location={[p.city, p.pincode].filter(Boolean).join(" - ") || p.address}
                metrics={[
                  { label: "Required", value: p.required_quantity ?? 0, tone: "text-sky-700" },
                  { label: "Capacity", value: p.serving_capacity ?? 0 },
                  { label: "Received", value: p.total_received_packets ?? 0, tone: "text-emerald-700" },
                ]}
                onView={() => setViewingUser(u)}
                onEdit={() => startEditingUser(u)}
                onToggleVerify={() => toggleVerify(u.id)}
                onDelete={() => {
                  setDeleteError("");
                  setDeletingUser(u);
                }}
              />
            );
          })}
        </DirectoryGrid>
      )}

      {/* VOLUNTEERS */}
      {tab === "volunteers" && (
        <DirectoryGrid emptyText="No volunteers match your search.">
          {filteredVolunteers.map((u) => {
            const p = u.volunteer_profile || {};
            return (
              <ProfileCard
                key={u.id}
                role="volunteer"
                initials={getInitials(u.full_name)}
                title={u.full_name}
                subtitle={`${(p.vehicle_type || "bike").replace("_", " ")}${
                  p.vehicle_number ? ` • ${p.vehicle_number}` : ""
                }`}
                badge={<StatusBadge status={p.availability_status || "offline"} />}
                verified={u.is_verified}
                email={u.email}
                emailVerified={u.is_email_verified}
                phone={u.phone}
                location={p.city || "City not set"}
                metrics={[
                  { label: "Deliveries", value: p.completed_deliveries ?? 0, tone: "text-amber-700" },
                  { label: "Rating", value: `${Number(p.rating ?? 5).toFixed(1)} ★` },
                  { label: "GPS", value: p.is_tracking_enabled ? "Live" : "Off" },
                ]}
                onView={() => setViewingUser(u)}
                onEdit={() => startEditingUser(u)}
                onToggleVerify={() => toggleVerify(u.id)}
                onDelete={() => {
                  setDeleteError("");
                  setDeletingUser(u);
                }}
              />
            );
          })}
        </DirectoryGrid>
      )}

      {/* ALL USERS TABLE */}
      {tab === "users" && (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3.5">User</th>
                <th className="px-5 py-3.5">Role</th>
                <th className="px-5 py-3.5">Email</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-sm text-slate-400">
                    No users match your search.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const style = ROLE_STYLES[u.role] || ROLE_STYLES.donor;
                  return (
                    <tr key={u.id} className="transition hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${style.avatar}`}
                          >
                            {getInitials(u.full_name)}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900">{u.full_name}</div>
                            <div className="text-xs text-slate-500">@{u.username}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ring-inset ${style.pill}`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="text-slate-700">{u.email}</div>
                        <div
                          className={`text-[11px] font-medium ${
                            u.is_email_verified ? "text-emerald-600" : "text-amber-600"
                          }`}
                        >
                          {u.is_email_verified ? "Email verified" : "Email unverified"}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <VerifyBadge verified={u.is_verified} />
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex justify-end gap-1.5">
                          <button
                            onClick={() => setViewingUser(u)}
                            className="btn-secondary !px-2.5 !py-1.5 !text-xs"
                          >
                            <Eye className="h-3.5 w-3.5" /> View
                          </button>
                          {u.role !== "admin" && (
                            <>
                              <button
                                onClick={() => startEditingUser(u)}
                                className="btn-secondary !px-2.5 !py-1.5 !text-xs"
                              >
                                <Edit2 className="h-3.5 w-3.5" /> Edit
                              </button>
                              <button
                                onClick={() => toggleVerify(u.id)}
                                className="btn-secondary !px-2.5 !py-1.5 !text-xs"
                              >
                                {u.is_verified ? "Unverify" : "Verify"}
                              </button>
                              <button
                                onClick={() => {
                                  setDeleteError("");
                                  setDeletingUser(u);
                                }}
                                className="inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                                title={`Delete ${u.role}`}
                                aria-label={`Delete ${u.full_name}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* DELIVERIES */}
      {tab === "deliveries" && (
        <div className="space-y-3">
          {deliveries.length === 0 ? (
            <div className="card py-14 text-center text-sm text-slate-400">No deliveries yet.</div>
          ) : (
            deliveries.map((dl) => {
              const accent =
                dl.status === "pending_assignment"
                  ? "border-l-amber-400"
                  : dl.status === "delivered"
                  ? "border-l-emerald-500"
                  : "border-l-sky-500";
              return (
                <div
                  key={dl.id}
                  className={`card flex flex-wrap items-center justify-between gap-4 border-l-4 p-5 ${accent}`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-indigo-50 px-2 py-0.5 font-mono text-xs font-bold text-indigo-700">
                        {dl.tracking_code}
                      </span>
                      <StatusBadge status={dl.status} />
                    </div>
                    <div className="mt-1.5 text-base font-bold text-slate-900">{dl.food_name}</div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      <strong className="text-slate-700">{dl.donor_name}</strong> →{" "}
                      <strong className="text-slate-700">{dl.ngo_name}</strong> • Volunteer:{" "}
                      {dl.volunteer_name || "Unassigned"}
                    </div>
                  </div>
                  {dl.status === "pending_assignment" && (
                    <button onClick={() => retryAssign(dl.id)} className="btn-primary !py-2 !text-xs">
                      <RefreshCw className="h-3.5 w-3.5" /> Retry AI Assignment
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* FEEDBACK */}
      {tab === "feedback" && (
        <div className="space-y-3">
          {feedbacks.length === 0 ? (
            <div className="card py-14 text-center text-sm text-slate-400">No feedback submitted yet.</div>
          ) : (
            feedbacks.map((fb) => (
              <div
                key={fb.id}
                className={`card flex flex-wrap items-center justify-between gap-4 border-l-4 p-5 ${
                  fb.admin_resolved ? "border-l-emerald-500" : "border-l-amber-400"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 uppercase text-slate-700">
                      {fb.feedback_type}
                    </span>
                    <span className="text-amber-600">{"★".repeat(fb.rating || 0)}</span>
                    <span>
                      {fb.user_name} ({fb.user_role})
                    </span>
                  </div>
                  <p className="text-sm text-slate-800">{fb.comment}</p>
                </div>
                <button
                  onClick={() => toggleResolve(fb.id)}
                  className={
                    fb.admin_resolved
                      ? "btn-secondary !py-1.5 !text-xs"
                      : "btn-primary !py-1.5 !text-xs"
                  }
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {fb.admin_resolved ? "Resolved" : "Mark Resolved"}
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* VIEW DETAILS MODAL */}
      {viewingUser && (
        <UserDetailsModal
          user={viewingUser}
          onClose={() => setViewingUser(null)}
          onEdit={() => {
            const target = viewingUser;
            setViewingUser(null);
            startEditingUser(target);
          }}
          onDelete={() => {
            const target = viewingUser;
            setViewingUser(null);
            setDeleteError("");
            setDeletingUser(target);
          }}
        />
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deletingUser && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="card w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Delete {deletingUser.role} account?
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Are you sure you want to permanently delete{" "}
                  <strong className="text-slate-900">
                    {deletingUser.donor_profile?.organization_name ||
                      deletingUser.ngo_profile?.organization_name ||
                      deletingUser.full_name}
                  </strong>{" "}
                  ({deletingUser.email})? This action cannot be undone.
                </p>
                <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {deletingUser.role === "volunteer"
                    ? "Their deliveries will stay recorded and become unassigned."
                    : deletingUser.role === "donor"
                    ? "All food donations posted by this donor will also be deleted."
                    : "All food requests and deliveries linked to this NGO will also be deleted."}
                </p>
              </div>
            </div>

            {deleteError && (
              <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                {deleteError}
              </p>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                className="btn-secondary"
                disabled={deletingInProgress}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteUser}
                className="btn-danger"
                disabled={deletingInProgress}
              >
                <Trash2 className="h-4 w-4" />
                {deletingInProgress ? "Deleting..." : "Delete Account"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {editingUser && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <form
            onSubmit={saveUser}
            className="card max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6 shadow-2xl"
          >
            <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-xl font-bold capitalize text-slate-900">
                  Edit {editingUser.role}
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">{editingUser.full_name}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded-xl p-2 text-slate-500 transition hover:bg-slate-100"
                aria-label="Close edit form"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {[
                { name: "full_name", label: "Full name", type: "text" },
                { name: "email", label: "Email", type: "email" },
                { name: "phone", label: "Phone", type: "tel" },
                ...(profileFields[editingUser.role] || []),
              ].map((field) => (
                <label
                  key={field.name}
                  className={`block ${field.type === "textarea" ? "sm:col-span-2" : ""}`}
                >
                  <span className="label">{field.label}</span>
                  {field.type === "checkbox" ? (
                    <input
                      type="checkbox"
                      checked={Boolean(editForm[field.name])}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          [field.name]: event.target.checked,
                        }))
                      }
                      className="h-5 w-5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                    />
                  ) : field.type === "select" ? (
                    <select
                      className="input"
                      value={editForm[field.name]}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          [field.name]: event.target.value,
                        }))
                      }
                    >
                      {field.options.map((option) => (
                        <option key={option} value={option}>
                          {option.replace("_", " ")}
                        </option>
                      ))}
                    </select>
                  ) : field.type === "textarea" ? (
                    <textarea
                      className="input min-h-24"
                      value={editForm[field.name]}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          [field.name]: event.target.value,
                        }))
                      }
                    />
                  ) : (
                    <input
                      className="input"
                      type={field.type || "text"}
                      min={field.min}
                      value={editForm[field.name]}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          [field.name]:
                            field.type === "number"
                              ? Number(event.target.value)
                              : event.target.value,
                        }))
                      }
                    />
                  )}
                </label>
              ))}
            </div>

            {editError && (
              <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                {editError}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="btn-secondary"
                disabled={savingUser}
              >
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={savingUser}>
                {savingUser ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function getInitials(name = "") {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "?"
  );
}

function formatDate(value, withTime = false) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return withTime ? d.toLocaleString() : d.toLocaleDateString();
}

function HeroPill({ label, value, onClick }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs backdrop-blur ${
        onClick ? "transition hover:bg-white/20" : ""
      }`}
    >
      <span className="text-white/70">{label}</span>
      <span className="font-bold text-white">{value}</span>
    </Tag>
  );
}

function KpiCard({ label, value, sub, icon: Icon, iconStyle }) {
  return (
    <div className="card p-5 transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
          <p className="mt-1.5 text-3xl font-extrabold tracking-tight text-slate-900">{value}</p>
        </div>
        <div className={`rounded-2xl p-2.5 ${iconStyle}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      {sub && <p className="mt-2 truncate text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

function DirectoryGrid({ emptyText, children }) {
  const items = Array.isArray(children) ? children : children ? [children] : [];
  if (items.length === 0) {
    return <div className="card py-14 text-center text-sm text-slate-400">{emptyText}</div>;
  }
  return <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{items}</div>;
}

function ProfileCard({
  role,
  initials,
  title,
  subtitle,
  badge,
  verified,
  email,
  emailVerified,
  phone,
  location,
  metrics,
  onView,
  onEdit,
  onToggleVerify,
  onDelete,
}) {
  const style = ROLE_STYLES[role] || ROLE_STYLES.donor;
  return (
    <div className="card flex flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-sm font-extrabold ${style.avatar}`}
          >
            {initials}
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-slate-900">{title}</h3>
            <p className="truncate text-xs capitalize text-slate-500">{subtitle}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <VerifyBadge verified={verified} />
          {badge}
        </div>
      </div>

      <div className="mt-4 space-y-1.5 text-xs text-slate-600">
        <div className="flex items-center gap-2 truncate">
          <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="truncate">{email}</span>
          <span
            title={emailVerified ? "Email verified" : "Email unverified"}
            className={`h-2 w-2 shrink-0 rounded-full ${
              emailVerified ? "bg-emerald-500" : "bg-amber-400"
            }`}
          />
        </div>
        <div className="flex items-center gap-2">
          <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span>{phone || "Not provided"}</span>
        </div>
        <div className="flex items-center gap-2 truncate">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="truncate">{location || "Not provided"}</span>
        </div>
      </div>

      <div
        className={`mt-4 grid gap-2 rounded-xl bg-slate-50 p-3 text-center ${
          metrics.length === 2 ? "grid-cols-2" : "grid-cols-3"
        }`}
      >
        {metrics.map((m) => (
          <div key={m.label}>
            <div className={`text-base font-extrabold ${m.tone || "text-slate-900"}`}>
              {m.value}
            </div>
            <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
              {m.label}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
        <button onClick={onView} className="btn-secondary flex-1 !px-2.5 !py-2 !text-xs">
          <Eye className="h-3.5 w-3.5" /> Details
        </button>
        <button onClick={onEdit} className="btn-secondary !px-2.5 !py-2 !text-xs" title="Edit">
          <Edit2 className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={onToggleVerify}
          className="btn-secondary !px-3 !py-2 !text-xs"
        >
          {verified ? "Unverify" : "Verify"}
        </button>
        <button
          onClick={onDelete}
          className="inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
          title={`Delete ${role}`}
          aria-label={`Delete ${title}`}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function VerifyBadge({ verified }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
        verified ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
      }`}
    >
      <ShieldCheck className="h-3 w-3" />
      {verified ? "Verified" : "Pending"}
    </span>
  );
}

function DetailItem({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </div>
      <div className="mt-0.5 break-words text-sm font-medium text-slate-800">{value || "—"}</div>
    </div>
  );
}

function UserDetailsModal({ user, onClose, onEdit, onDelete }) {
  const donor = user.donor_profile;
  const ngo = user.ngo_profile;
  const vol = user.volunteer_profile;
  const style = ROLE_STYLES[user.role] || ROLE_STYLES.donor;
  const coords =
    donor?.latitude != null && donor?.longitude != null
      ? { lat: donor.latitude, lng: donor.longitude }
      : ngo?.latitude != null && ngo?.longitude != null
      ? { lat: ngo.latitude, lng: ngo.longitude }
      : vol?.current_latitude != null && vol?.current_longitude != null
      ? { lat: vol.current_latitude, lng: vol.current_longitude }
      : null;

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
      <div className="card max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6 shadow-2xl">
        <div className="mb-5 flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3.5">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-base font-extrabold ${style.avatar}`}
            >
              {getInitials(donor?.organization_name || ngo?.organization_name || user.full_name)}
            </div>
            <div>
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ring-1 ring-inset ${style.pill}`}
              >
                {user.role}
              </span>
              <h2 className="mt-1 text-xl font-bold text-slate-900">
                {donor?.organization_name || ngo?.organization_name || user.full_name}
              </h2>
              <p className="text-xs text-slate-500">
                @{user.username} • Joined {formatDate(user.date_joined, true)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-500 transition hover:bg-slate-100"
            aria-label="Close details"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <DetailItem label="Full Name" value={user.full_name} />
          <DetailItem label="Phone" value={user.phone || "Not provided"} />
          <DetailItem
            label="Email"
            value={`${user.email} (${user.is_email_verified ? "Verified" : "Unverified"})`}
          />
          <DetailItem
            label="Admin Verification"
            value={user.is_verified ? "Verified" : "Pending"}
          />

          {donor && (
            <>
              <DetailItem label="Organization" value={donor.organization_name} />
              <DetailItem label="Donor Type" value={(donor.donor_type || "").replace("_", " ")} />
              <DetailItem label="FSSAI License" value={donor.fssai_license || "Not provided"} />
              <DetailItem
                label="City / Pincode"
                value={[donor.city, donor.pincode].filter(Boolean).join(" - ")}
              />
              <DetailItem label="Address" value={donor.address} />
              <DetailItem
                label="Total Impact"
                value={`${donor.total_donations_count ?? 0} donations • ${donor.total_packets_donated ?? 0} packets`}
              />
            </>
          )}

          {ngo && (
            <>
              <DetailItem label="Organization" value={ngo.organization_name} />
              <DetailItem
                label="Registration Number"
                value={ngo.registration_number || "Not provided"}
              />
              <DetailItem label="Required Quantity" value={`${ngo.required_quantity ?? 0} packets`} />
              <DetailItem label="Serving Capacity" value={`${ngo.serving_capacity ?? 0} people`} />
              <DetailItem
                label="Accepting Donations"
                value={ngo.is_accepting_donations ? "Yes" : "No"}
              />
              <DetailItem label="Total Received" value={`${ngo.total_received_packets ?? 0} packets`} />
              <DetailItem
                label="City / Pincode"
                value={[ngo.city, ngo.pincode].filter(Boolean).join(" - ")}
              />
              <DetailItem
                label="Preferred Categories"
                value={(ngo.preferred_categories || []).join(", ") || "All"}
              />
              <div className="sm:col-span-2">
                <DetailItem label="Address" value={ngo.address} />
              </div>
              {ngo.description && (
                <div className="sm:col-span-2">
                  <DetailItem label="Description" value={ngo.description} />
                </div>
              )}
            </>
          )}

          {vol && (
            <>
              <DetailItem
                label="Vehicle Type"
                value={(vol.vehicle_type || "").replace("_", " ")}
              />
              <DetailItem label="Vehicle Number" value={vol.vehicle_number || "Not provided"} />
              <DetailItem label="City" value={vol.city} />
              <DetailItem label="Availability" value={vol.availability_status} />
              <DetailItem
                label="Completed Deliveries"
                value={String(vol.completed_deliveries ?? 0)}
              />
              <DetailItem label="Rating" value={`${Number(vol.rating ?? 5).toFixed(1)} / 5`} />
              <DetailItem
                label="Live GPS Tracking"
                value={vol.is_tracking_enabled ? "Enabled" : "Disabled"}
              />
              <DetailItem
                label="Last Location Update"
                value={
                  vol.last_location_update
                    ? formatDate(vol.last_location_update, true)
                    : "No updates yet"
                }
              />
            </>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
          {coords && (
            <a
              href={googleMapsNavUrl(coords.lat, coords.lng)}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary mr-auto"
            >
              <MapPin className="h-4 w-4 text-sky-600" /> Open in Google Maps
            </a>
          )}
          <button type="button" onClick={onClose} className="btn-secondary">
            Close
          </button>
          {user.role !== "admin" && (
            <>
              <button type="button" onClick={onDelete} className="btn-danger">
                <Trash2 className="h-4 w-4" /> Delete
              </button>
              <button type="button" onClick={onEdit} className="btn-primary">
                <Edit2 className="h-4 w-4" /> Edit Details
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
