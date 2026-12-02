"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession, signIn } from "next-auth/react";
import {
  Download,
  Lock,
  Loader2,
  CheckCircle2,
  ShieldCheck,
} from "lucide-react";
import PhoneModal from "@/components/PhoneModal";

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(false);
      return;
    }
    if (window.Razorpay) {
      resolve(true);
      return;
    }

    const existingScript = document.querySelector(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existingScript) {
      existingScript.addEventListener("load", () => resolve(true));
      existingScript.addEventListener("error", () => resolve(false));
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function BuyNoteButton({
  noteId,
  noteTitle,
  price,
  initialOwned = false,
}) {
  const router = useRouter();
  const { data: session, status, update } = useSession();

  const [isOwned, setIsOwned] = useState(Boolean(initialOwned));
  const [hasPhone, setHasPhone] = useState(false);
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [justPurchased, setJustPurchased] = useState(false);
  const [error, setError] = useState("");

  const isAdmin = session?.user?.role === "admin";
  const isAuthenticated = status === "authenticated" && Boolean(session?.user);

  useEffect(() => {
    if (initialOwned || isAdmin) {
      setIsOwned(true);
    }
    if (
      Array.isArray(session?.user?.purchasedNotes) &&
      session.user.purchasedNotes.includes(noteId)
    ) {
      setIsOwned(true);
    }
    if (session?.user?.phone) {
      setHasPhone(true);
    }
  }, [initialOwned, isAdmin, session, noteId]);

  async function startRazorpayCheckout() {
    setError("");
    setLoading(true);

    try {
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded) {
        setError("Failed to load Razorpay payment gateway. Check your connection.");
        setLoading(false);
        return;
      }

      const orderRes = await fetch("/api/razorpay/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ noteId }),
      });

      const orderData = await orderRes.json();

      if (!orderRes.ok) {
        if (orderData?.code === "PHONE_REQUIRED") {
          setHasPhone(false);
          setShowPhoneModal(true);
          setLoading(false);
          return;
        }
        if (orderData?.code === "ALREADY_PURCHASED") {
          setIsOwned(true);
          await update();
          setLoading(false);
          return;
        }
        setError(orderData?.error || "Could not initiate checkout.");
        setLoading(false);
        return;
      }

      const options = {
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency || "INR",
        name: "CodeDazzles Academy",
        description: orderData.noteTitle || noteTitle,
        order_id: orderData.orderId,
        prefill: {
          name: orderData.prefill?.name || "",
          email: orderData.prefill?.email || "",
          contact: orderData.prefill?.contact || "",
        },
        theme: {
          color: "#4f46e5",
        },
        modal: {
          ondismiss: () => {
            setLoading(false);
          },
        },
        handler: async function (response) {
          setVerifying(true);
          setError("");
          try {
            const verifyRes = await fetch("/api/razorpay/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });

            const verifyData = await verifyRes.json();
            if (!verifyRes.ok) {
              setError(
                verifyData?.error ||
                  "Payment verification failed. If deducted, it will auto-unlock shortly."
              );
              setVerifying(false);
              setLoading(false);
              return;
            }

            setIsOwned(true);
            setJustPurchased(true);
            await update();
            router.refresh();
          } catch {
            setError(
              "Network error during verification. Refresh in a moment to access your note."
            );
          } finally {
            setVerifying(false);
            setLoading(false);
          }
        },
      };

      const razorpayInstance = new window.Razorpay(options);
      razorpayInstance.on("payment.failed", function (resp) {
        setError(
          resp?.error?.description || "Payment was declined or cancelled."
        );
        setLoading(false);
      });
      razorpayInstance.open();
    } catch {
      setError("Unexpected error starting checkout. Please try again.");
      setLoading(false);
    }
  }

  function handleBuyClick() {
    setError("");

    if (!isAuthenticated) {
      signIn("google");
      return;
    }

    if (!hasPhone) {
      setShowPhoneModal(true);
      return;
    }

    startRazorpayCheckout();
  }

  if (status === "loading") {
    return (
      <div className="h-12 w-full animate-pulse rounded-xl bg-white/10" />
    );
  }

  if (isOwned) {
    return (
      <div className="space-y-3">
        {justPurchased && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>Payment verified! Your licensed PDF is unlocked.</span>
          </div>
        )}

        <a
          href={`/api/notes/${noteId}/download`}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-500"
        >
          <Download className="h-4 w-4" />
          Download Watermarked PDF
        </a>

        <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          Licensed to {session?.user?.email}
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-3">
        <button
          type="button"
          onClick={handleBuyClick}
          disabled={loading || verifying}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/30 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {verifying ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Verifying Payment...
            </>
          ) : loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Opening Checkout...
            </>
          ) : !isAuthenticated ? (
            <>
              <Lock className="h-4 w-4" />
              Sign in with Google to Buy • ₹{price}
            </>
          ) : (
            <>
              <Lock className="h-4 w-4" />
              Unlock Full PDF Now • ₹{price}
            </>
          )}
        </button>

        {error && (
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
            {error}
          </p>
        )}

        <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-indigo-400" />
          Instant access after Razorpay UPI / Card / NetBanking payment
        </p>
      </div>

      <PhoneModal
        isOpen={showPhoneModal}
        onClose={() => setShowPhoneModal(false)}
        onSuccess={() => {
          setHasPhone(true);
          startRazorpayCheckout();
        }}
      />
    </>
  );
}