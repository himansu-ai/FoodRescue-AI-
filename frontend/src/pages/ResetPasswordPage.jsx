import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, Lock } from "lucide-react";
import api from "../api/client";

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const uid = searchParams.get("uid") || "";
  const token = searchParams.get("token") || "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const hasParams = Boolean(uid && token);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (newPassword.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post("/auth/reset-password/", {
        uid,
        token,
        new_password: newPassword,
      });
      setSuccessMessage(
        res.data?.detail || "Password has been reset successfully. You can now sign in."
      );
    } catch (err) {
      const data = err.response?.data;
      const msg =
        data?.detail ||
        (Array.isArray(data?.new_password) ? data.new_password.join(" ") : null) ||
        "This password reset link is invalid or has expired.";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-md items-center px-4 py-12">
      <div className="card w-full p-8">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 text-white">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-slate-900">Set New Password</h1>
          <p className="mt-1 text-sm text-slate-500">Choose a strong new password for your account</p>
        </div>

        {!hasParams ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <p>This password reset link is missing required details or is invalid.</p>
              </div>
            </div>
            <Link to="/forgot-password" className="btn-primary w-full !py-3">
              Request a New Reset Link
            </Link>
          </div>
        ) : successMessage ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <p className="font-medium">{successMessage}</p>
              </div>
            </div>
            <Link to="/login" className="btn-primary w-full !py-3">
              Go to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                {error}
              </div>
            )}
            <div>
              <label className="label">New Password</label>
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="input"
                placeholder="At least 6 characters"
              />
            </div>
            <div>
              <label className="label">Confirm New Password</label>
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="input"
                placeholder="Re-enter new password"
              />
            </div>
            <button type="submit" disabled={submitting} className="btn-primary w-full !py-3">
              <Lock className="h-4 w-4" />
              {submitting ? "Resetting Password..." : "Reset Password"}
            </button>
            <p className="text-center text-xs text-slate-500">
              Link expired?{" "}
              <Link to="/forgot-password" className="font-semibold text-brand-600 hover:underline">
                Request a new one
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
