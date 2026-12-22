const STYLES = {
  available: "bg-emerald-100 text-emerald-800 border-emerald-200",
  matched: "bg-sky-100 text-sky-800 border-sky-200",
  assigned: "bg-indigo-100 text-indigo-800 border-indigo-200",
  heading_to_pickup: "bg-amber-100 text-amber-800 border-amber-200",
  picked_up: "bg-orange-100 text-orange-800 border-orange-200",
  in_transit: "bg-purple-100 text-purple-800 border-purple-200",
  delivered: "bg-emerald-100 text-emerald-900 border-emerald-300",
  completed: "bg-emerald-100 text-emerald-900 border-emerald-300",
  accepted: "bg-emerald-100 text-emerald-800 border-emerald-200",
  pending: "bg-amber-100 text-amber-800 border-amber-200",
  pending_assignment: "bg-amber-100 text-amber-800 border-amber-200",
  busy: "bg-rose-100 text-rose-800 border-rose-200",
  offline: "bg-slate-100 text-slate-600 border-slate-200",
  expired: "bg-rose-100 text-rose-800 border-rose-200",
  rejected: "bg-rose-100 text-rose-800 border-rose-200",
  cancelled: "bg-slate-100 text-slate-600 border-slate-200",
};

export default function StatusBadge({ status }) {
  const key = (status || "").toLowerCase();
  const label = key.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
  const style = STYLES[key] || "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style}`}>
      {label}
    </span>
  );
}
