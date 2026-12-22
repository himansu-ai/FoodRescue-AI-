import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Leaf, LogIn } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const DASHBOARD_PATH = {
  donor: "/donor",
  ngo: "/ngo",
  volunteer: "/volunteer",
  admin: "/admin",
};

const DEMO_ACCOUNTS = [
  { label: "Donor", u: "donor1", p: "donor123", color: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  { label: "NGO", u: "ngo1", p: "ngo123", color: "bg-sky-50 text-sky-800 border-sky-200" },
  { label: "Volunteer", u: "volunteer1", p: "vol123", color: "bg-amber-50 text-amber-800 border-amber-200" },
  { label: "Admin", u: "admin", p: "admin123", color: "bg-purple-50 text-purple-800 border-purple-200" },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const user = await login(username, password);
      navigate(DASHBOARD_PATH[user.role] || "/");
    } catch (err) {
      setError(err.response?.data?.detail || "Invalid username or password.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-md items-center px-4 py-12">
      <div className="card w-full p-8">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 text-white">
            <Leaf className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-slate-900">Sign In to FoodRescue</h1>
          <p className="mt-1 text-sm text-slate-500">Access your role dashboard</p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}
          <div>
            <label className="label">Username</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="input"
              placeholder="Enter username"
            />
          </div>
          <div>
            <label className="label">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input"
              placeholder="Enter password"
            />
          </div>
          <button type="submit" disabled={submitting} className="btn-primary w-full !py-3">
            <LogIn className="h-4 w-4" />
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-100 pt-5">
          <div className="mb-2 text-center text-xs font-semibold uppercase tracking-wide text-slate-400">
            Quick Demo Fill (After Seeding)
          </div>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((d) => (
              <button
                key={d.label}
                type="button"
                onClick={() => {
                  setUsername(d.u);
                  setPassword(d.p);
                }}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold transition hover:opacity-80 ${d.color}`}
              >
                {d.label}: {d.u}
              </button>
            ))}
          </div>
        </div>

        <p className="mt-5 text-center text-sm text-slate-600">
          Don't have an account?{" "}
          <Link to="/register" className="font-semibold text-brand-600 hover:underline">
            Register here
          </Link>
        </p>
      </div>
    </div>
  );
}
