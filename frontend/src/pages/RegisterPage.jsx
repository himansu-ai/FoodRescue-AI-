import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2, Crosshair, Mail, UserPlus } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api from "../api/client";

const DASHBOARD_PATH = {
  donor: "/donor",
  ngo: "/ngo",
  volunteer: "/volunteer",
  admin: "/admin",
};

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    username: "",
    email: "",
    password: "",
    full_name: "",
    phone: "",
    role: "donor",
    organization_name: "",
    donor_type: "restaurant",
    address: "Saheed Nagar, Bhubaneswar",
    city: "Bhubaneswar",
    pincode: "751007",
    latitude: "20.296100",
    longitude: "85.824500",
    required_quantity: 40,
    serving_capacity: 100,
    vehicle_type: "bike",
    vehicle_number: "",
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState("");
  const [resendMessage, setResendMessage] = useState("");
  const [resending, setResending] = useState(false);

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const useCurrentGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setField("latitude", pos.coords.latitude.toFixed(6));
      setField("longitude", pos.coords.longitude.toFixed(6));
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const result = await register({
        ...form,
        preferred_categories: ["all"],
      });
      if (result?.requires_email_verification) {
        setVerificationEmail(result.email || form.email);
      } else {
        navigate(DASHBOARD_PATH[result.role] || "/");
      }
    } catch (err) {
      const data = err.response?.data;
      const firstErr =
        typeof data === "object" ? Object.values(data).flat().join(" ") : "Registration failed.";
      setError(firstErr);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    setResendMessage("");
    try {
      const res = await api.post("/auth/resend-verification/", { email: verificationEmail });
      setResendMessage(
        res.data?.detail || "A new verification link has been sent to your email."
      );
    } catch {
      setResendMessage("Could not resend right now. Please try again.");
    } finally {
      setResending(false);
    }
  };

  if (verificationEmail) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-md items-center px-4 py-12">
        <div className="card w-full p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-slate-900">Verify Your Email</h1>
          <p className="mt-2 text-sm text-slate-600">
            We sent a verification link to{" "}
            <span className="font-semibold text-slate-900">{verificationEmail}</span>. Click the
            link within 1 hour to activate your account before signing in.
          </p>
          <div className="mt-6 space-y-3">
            <button
              type="button"
              onClick={handleResend}
              disabled={resending}
              className="btn-secondary w-full !py-2.5"
            >
              <Mail className="h-4 w-4" />
              {resending ? "Sending..." : "Resend Verification Email"}
            </button>
            {resendMessage && (
              <p className="text-xs font-medium text-emerald-700">{resendMessage}</p>
            )}
            <Link to="/login" className="btn-primary w-full !py-3">
              Go to Sign In
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <div className="card p-8">
        <h1 className="text-2xl font-extrabold text-slate-900">Join FoodRescue</h1>
        <p className="mt-1 text-sm text-slate-500">
          One unified registration — choose your role to get started.
        </p>

        {/* Role Selector */}
        <div className="mt-6 grid grid-cols-3 gap-3">
          {[
            { id: "donor", title: "Donor", desc: "Share surplus food" },
            { id: "ngo", title: "NGO", desc: "Receive & distribute" },
            { id: "volunteer", title: "Volunteer", desc: "Deliver with live GPS" },
          ].map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setField("role", r.id)}
              className={`rounded-2xl border p-3.5 text-left transition ${
                form.role === r.id
                  ? "border-brand-600 bg-brand-50 ring-2 ring-brand-100"
                  : "border-slate-200 hover:bg-slate-50"
              }`}
            >
              <div className="text-sm font-bold text-slate-900">{r.title}</div>
              <div className="text-xs text-slate-500">{r.desc}</div>
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Full Name</label>
              <input className="input" required value={form.full_name} onChange={(e) => setField("full_name", e.target.value)} />
            </div>
            <div>
              <label className="label">Username</label>
              <input className="input" required value={form.username} onChange={(e) => setField("username", e.target.value)} />
            </div>
            <div>
              <label className="label">Email</label>
              <input type="email" className="input" required value={form.email} onChange={(e) => setField("email", e.target.value)} />
            </div>
            <div>
              <label className="label">Phone</label>
              <input className="input" value={form.phone} onChange={(e) => setField("phone", e.target.value)} placeholder="+91 ..." />
            </div>
            <div>
              <label className="label">Password</label>
              <input type="password" className="input" required minLength={6} value={form.password} onChange={(e) => setField("password", e.target.value)} />
            </div>
            <div>
              <label className="label">City</label>
              <input className="input" value={form.city} onChange={(e) => setField("city", e.target.value)} />
            </div>
          </div>

          {form.role === "donor" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Restaurant / Org Name</label>
                <input className="input" required value={form.organization_name} onChange={(e) => setField("organization_name", e.target.value)} />
              </div>
              <div>
                <label className="label">Donor Type</label>
                <select className="input" value={form.donor_type} onChange={(e) => setField("donor_type", e.target.value)}>
                  <option value="restaurant">Restaurant</option>
                  <option value="hotel">Hotel</option>
                  <option value="event_hall">Marriage / Event Hall</option>
                  <option value="caterer">Caterer</option>
                  <option value="individual">Individual</option>
                </select>
              </div>
            </div>
          )}

          {form.role === "ngo" && (
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-3">
                <label className="label">NGO / Organisation Name</label>
                <input className="input" required value={form.organization_name} onChange={(e) => setField("organization_name", e.target.value)} />
              </div>
              <div>
                <label className="label">Needed Packets</label>
                <input type="number" min={1} className="input" value={form.required_quantity} onChange={(e) => setField("required_quantity", Number(e.target.value))} />
              </div>
              <div>
                <label className="label">Serving Capacity</label>
                <input type="number" min={1} className="input" value={form.serving_capacity} onChange={(e) => setField("serving_capacity", Number(e.target.value))} />
              </div>
              <div>
                <label className="label">PIN Code</label>
                <input className="input" value={form.pincode} onChange={(e) => setField("pincode", e.target.value)} />
              </div>
            </div>
          )}

          {form.role === "volunteer" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Vehicle Type</label>
                <select className="input" value={form.vehicle_type} onChange={(e) => setField("vehicle_type", e.target.value)}>
                  <option value="bike">Motorbike</option>
                  <option value="scooter">Scooter</option>
                  <option value="bicycle">Bicycle</option>
                  <option value="car">Car</option>
                  <option value="van">Van</option>
                </select>
              </div>
              <div>
                <label className="label">Vehicle Number</label>
                <input className="input" value={form.vehicle_number} onChange={(e) => setField("vehicle_number", e.target.value)} placeholder="OD-02-XX-1234" />
              </div>
            </div>
          )}

          <div>
            <label className="label">Address</label>
            <input className="input" value={form.address} onChange={(e) => setField("address", e.target.value)} />
          </div>

          <div className="grid items-end gap-3 sm:grid-cols-3">
            <div>
              <label className="label">Latitude</label>
              <input className="input" value={form.latitude} onChange={(e) => setField("latitude", e.target.value)} />
            </div>
            <div>
              <label className="label">Longitude</label>
              <input className="input" value={form.longitude} onChange={(e) => setField("longitude", e.target.value)} />
            </div>
            <button type="button" onClick={useCurrentGps} className="btn-secondary">
              <Crosshair className="h-4 w-4" /> Use My GPS
            </button>
          </div>

          <button type="submit" disabled={submitting} className="btn-primary w-full !py-3">
            <UserPlus className="h-4 w-4" />
            {submitting ? "Creating Account..." : "Create Account"}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-slate-600">
          Already registered?{" "}
          <Link to="/login" className="font-semibold text-brand-600 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
