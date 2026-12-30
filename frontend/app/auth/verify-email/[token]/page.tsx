"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import MainLayout from "@/components/layout/MainLayout";
import { verifyEmail } from "@/services/user";
import { ShieldCheck } from "lucide-react";

type VerificationStatus = "ready" | "verifying" | "success" | "error";

export default function VerifyEmailPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [status, setStatus] = useState<VerificationStatus>("ready");
  const [message, setMessage] = useState(
    "Click the button below when you are ready to verify your email address."
  );

  const onVerifyEmail = async () => {
    if (!token || status === "verifying" || status === "success") return;

    setStatus("verifying");
    setMessage("Please wait while we verify your email address.");

    try {
      const result = await verifyEmail(token);
      setStatus("success");
      setMessage(
        result.message || "Your email address has been verified successfully."
      );
    } catch (error: any) {
      setStatus("error");
      setMessage(
        error?.response?.data?.message ||
          "This verification link is invalid or has expired. Please request a new one."
      );
    }
  };

  return (
    <MainLayout>
      <div className="min-h-[calc(100vh-160px)] bg-slate-50 px-4 py-12 sm:py-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 shadow-lg shadow-emerald-600/20">
              <ShieldCheck className="h-7 w-7 text-white" />
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              AbuPay Email Verification
            </h1>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              Confirm your email address to complete your account setup.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xl shadow-slate-200/50 sm:p-8">
            {status === "verifying" && (
              <div className="mb-5 flex justify-center">
                <div className="h-9 w-9 animate-spin rounded-full border-4 border-emerald-100 border-t-emerald-600" />
              </div>
            )}

            {status === "success" && (
              <div className="mb-5 text-emerald-600">
                <ShieldCheck className="mx-auto h-12 w-12" />
              </div>
            )}

            {status === "error" && (
              <div className="mb-5 text-amber-600">
                <ShieldCheck className="mx-auto h-12 w-12" />
              </div>
            )}

            <h2 className="text-lg font-semibold text-slate-900">
              {status === "verifying"
                ? "Verifying your email..."
                : status === "success"
                  ? "Email verified"
                  : "Verification unsuccessful"}
            </h2>

            <p className="mt-3 text-sm leading-6 text-slate-600">
              {message}
            </p>

            {status !== "verifying" && status !== "success" && (
              <button
                type="button"
                onClick={onVerifyEmail}
                disabled={!token}
                className="mt-6 inline-flex items-center justify-center rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {status === "error" ? "Try Again" : "Verify Email Address"}
              </button>
            )}

            {status === "success" && (
              <Link
                href="/auth/login"
                className="mt-6 inline-flex items-center justify-center rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
              >
                Continue to Login
              </Link>
            )}
          </div>
        </div>
      </div>
    </MainLayout>
  );
}