import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Leaf, LogIn, Mail } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api from "../api/client";

const DASHBOARD_PATH = {
  donor: "/donor",
  ngo: "/ngo",
  volunteer: "/volunteer",
  admin: "/admin",
};

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [unverifiedEmail, setUnverifiedEmail] = useState("");
  const [resendStatus, setResendStatus] = useState("");
  const [resending, setResending] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setUnverifiedEmail("");
    setResendStatus("");
    setSubmitting(true);
    try {
      const user = await login(username.trim(), password);
      navigate(DASHBOARD_PATH[user.role] || "/");
    } catch (err) {
      const data = err.response?.data;
      if (data?.code === "email_not_verified") {
        setUnverifiedEmail(data.email || username.trim());
      }
      setError(data?.detail || "Invalid username/email or password.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedEmail) return;
    setResending(true);
    setResendStatus("");
    try {
      const res = await api.post("/auth/resend-verification/", { email: unverifiedEmail });
      setResendStatus(
        res.data?.detail || "Verification email sent. Please check your inbox."
      );
    } catch {
      setResendStatus("Could not send verification email right now. Please try again.");
    } finally {
      setResending(false);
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
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-sm ${
                unverifiedEmail
                  ? "border-amber-200 bg-amber-50 text-amber-800"
                  : "border-rose-200 bg-rose-50 text-rose-700"
              }`}
            >
              <p>{error}</p>
              {unverifiedEmail && (
                <div className="mt-2.5 space-y-1.5">
                  <button
                    type="button"
                    disabled={resending}
                    onClick={handleResendVerification}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:opacity-60"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    {resending ? "Sending..." : "Resend Verification Email"}
                  </button>
                  {resendStatus && <p className="text-xs text-amber-900">{resendStatus}</p>}
                </div>
              )}
            </div>
          )}
          <div>
            <label className="label">Username or Email</label>
            <input
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="input"
              placeholder="Enter username or email"
            />
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="label !mb-0">Password</label>
              <Link to="/forgot-password" className="text-xs font-semibold text-brand-600 hover:underline">
                Forgot password?
              </Link>
            </div>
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

        <p className="mt-6 text-center text-sm text-slate-600">
          Don't have an account?{" "}
          <Link to="/register" className="font-semibold text-brand-600 hover:underline">
            Register here
          </Link>
        </p>
      </div>
    </div>
  );
}
