"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { Phone, ShieldCheck, X, Loader2 } from "lucide-react";

const PHONE_REGEX = /^[6-9]\d{9}$/;

export default function PhoneModal({ isOpen, onClose, onSuccess }) {
  const { data: session, update } = useSession();
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const cleaned = phone.trim();
    if (!PHONE_REGEX.test(cleaned)) {
      setError("Enter a valid 10-digit Indian mobile number.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: cleaned }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Failed to save mobile number.");
        return;
      }

      await update();
      if (typeof onSuccess === "function") {
        onSuccess(cleaned);
      }
      if (typeof onClose === "function") {
        onClose();
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="phone-modal-title"
    >
      <div className="relative w-full max-w-md rounded-2xl border border-white/10 bg-slate-900/95 p-6 text-slate-100 shadow-2xl">
        {typeof onClose === "function" && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        )}

        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-400">
          <Phone className="h-5 w-5" />
        </div>

        <h2
          id="phone-modal-title"
          className="text-xl font-semibold tracking-tight text-white"
        >
          Verify Mobile Number
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
          Required for Razorpay payment receipts and anti-piracy license
          stamping on your downloaded PDFs.
        </p>

        {session?.user?.email && (
          <div className="mt-4 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs text-slate-300">
            <span className="text-slate-400">Verified Gmail: </span>
            <span className="font-medium text-white">{session.user.email}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="buyer-phone-input"
              className="block text-xs font-medium uppercase tracking-wider text-slate-400"
            >
              10-Digit Mobile Number
            </label>
            <div className="mt-1.5 flex items-center overflow-hidden rounded-xl border border-white/15 bg-slate-950/80 focus-within:border-indigo-500">
              <span className="border-r border-white/10 px-3.5 py-3 text-sm font-medium text-slate-400">
                +91
              </span>
              <input
                id="buyer-phone-input"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={10}
                value={phone}
                onChange={(e) =>
                  setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                }
                placeholder="9876543210"
                className="w-full bg-transparent px-3.5 py-3 text-sm text-white placeholder-slate-500 outline-none"
                required
              />
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || phone.length !== 10}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              "Save & Continue"
            )}
          </button>
        </form>

        <div className="mt-4 flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>Your number is never shared publicly or sold.</span>
        </div>
      </div>
    </div>
  );
}