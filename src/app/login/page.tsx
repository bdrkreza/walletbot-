"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/client";

function LoginCard() {
  const params = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(params.get("error") === "auth");
  const denied = params.get("error") === "denied" && !failed;

  async function signInWithGoogle() {
    setLoading(true);
    setFailed(false);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setFailed(true);
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-sm rounded-3xl border border-line bg-card p-8 shadow-sm">
      <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand">
        <svg
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#fff"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 7h14a2 2 0 012 2v9a2 2 0 01-2 2H6a2 2 0 01-2-2z" />
          <path d="M4 7l11-3v3M16 14h2" />
        </svg>
      </div>

      <h1 className="text-3xl font-bold">WalletBot</h1>
      <p className="mt-2 text-muted">
        কথা বলুন বা লিখুন, হিসাব নিজে নিজে ক্যাটাগরি অনুযায়ী লেখা হবে।
      </p>

      <button
        onClick={signInWithGoogle}
        disabled={loading}
        className="mt-8 flex min-h-12 w-full items-center justify-center gap-3 rounded-full border border-line bg-white px-5 font-semibold transition hover:bg-background disabled:opacity-60"
      >
        <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" />
          <path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 019.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 000 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z" />
          <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
        </svg>
        {loading ? "অপেক্ষা করুন…" : "Google দিয়ে লগইন করুন"}
      </button>

      {denied ? (
        <p role="alert" className="mt-4 text-sm text-[#c2432b]">
          এই Google অ্যাকাউন্টের অনুমতি নেই। অন্য অ্যাকাউন্ট দিয়ে চেষ্টা করুন।
        </p>
      ) : (
        failed && (
          <p role="alert" className="mt-4 text-sm text-[#c2432b]">
            লগইন হয়নি। আবার চেষ্টা করুন।
          </p>
        )
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Suspense>
        <LoginCard />
      </Suspense>
    </main>
  );
}
