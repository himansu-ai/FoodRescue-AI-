import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, Loader2, MailCheck } from "lucide-react";
import api from "../api/client";

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const uid = searchParams.get("uid") || "";
  const token = searchParams.get("token") || "";

  const [status, setStatus] = useState(uid && token ? "loading" : "error");
  const [message, setMessage] = useState(
    uid && token
      ? "Verifying your email address..."
      : "This verification link is missing required details or is invalid."
  );
  const calledRef = useRef(false);

  useEffect(() => {
    if (!uid || !token || calledRef.current) return;
    calledRef.current = true;

    api
      .post("/auth/verify-email/", { uid, token })
      .then((res) => {
        setStatus("success");
        setMessage(res.data?.detail || "Email verified successfully! You can now sign in.");
      })
      .catch((err) => {
        setStatus("error");
        setMessage(
          err.response?.data?.detail || "This verification link is invalid or has expired."
        );
      });
  }, [uid, token]);

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-md items-center px-4 py-12">
      <div className="card w-full p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 text-white">
          <MailCheck className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-2xl font-extrabold text-slate-900">Email Verification</h1>

        {status === "loading" && (
          <div className="mt-6 flex flex-col items-center gap-3 text-sm text-slate-600">
            <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
            <p>{message}</p>
          </div>
        )}

        {status === "success" && (
          <div className="mt-6 space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-left text-sm text-emerald-800">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <p className="font-medium">{message}</p>
              </div>
            </div>
            <Link to="/login" className="btn-primary w-full !py-3">
              Go to Sign In
            </Link>
          </div>
        )}

        {status === "error" && (
          <div className="mt-6 space-y-4">
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-left text-sm text-rose-700">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <p>{message}</p>
              </div>
            </div>
            <Link to="/login" className="btn-secondary w-full !py-3">
              Back to Sign In
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
