"use client";

import { useQuery, useAction } from "convex/react";
import { api } from "@convex/_generated/api";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { GlassCard, GlassButton, GlassBadge } from "@/components/ui/glass";
import { CreditCard, ExternalLink, CheckCircle, AlertTriangle, Calendar, Zap } from "lucide-react";
import { AppSideNav } from "@/components/app-side-nav";
import Link from "next/link";
import { Suspense } from "react";

function BillingContent() {
  const a = api as any;
  const sub = useQuery(a.subscriptions.mySubscription);
  const createPortal = useAction(a.subscriptions.createBillingPortalSession);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const justSucceeded = searchParams.get("success") === "1";

  async function openPortal() {
    setLoading(true);
    try {
      const origin = window.location.origin;
      const result = await createPortal({ returnUrl: `${origin}/profile/billing` });
      if (result.url) window.location.href = result.url;
    } catch (err: any) {
      alert(err.message ?? "Could not open billing portal.");
    } finally {
      setLoading(false);
    }
  }

  if (sub === undefined) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="w-8 h-8 border-2 border-captain-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Success banner */}
      {justSucceeded && (
        <div className="flex items-center gap-3 bg-green-500/10 border border-green-500/20 rounded-xl px-4 py-3">
          <CheckCircle className="w-5 h-5 text-green-400 shrink-0" />
          <p className="text-green-300 text-sm font-medium">
            Subscription activated! Welcome aboard.
          </p>
        </div>
      )}

      {/* No subscription */}
      {!sub && (
        <GlassCard className="p-8 text-center">
          <Zap className="w-10 h-10 text-captain-400 mx-auto mb-4" />
          <h2 className="font-heading text-xl font-bold text-white mb-2">No Active Plan</h2>
          <p className="text-gray-400 text-sm mb-6">
            Subscribe to unlock vessel management, maintenance tracking, and more.
          </p>
          <Link href="/pricing">
            <GlassButton variant="primary">View Plans</GlassButton>
          </Link>
        </GlassCard>
      )}

      {/* Active subscription */}
      {sub && (
        <>
          <GlassCard className="p-6">
            <div className="flex items-start justify-between mb-5">
              <div>
                <h2 className="font-heading text-lg font-bold text-white mb-0.5">
                  {sub.plan?.name ?? "Unknown Plan"}
                </h2>
                <p className="text-gray-400 text-sm">{sub.plan?.description}</p>
              </div>
              <StatusBadge status={sub.status} />
            </div>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="bg-white/5 rounded-xl p-3">
                <p className="text-xs text-gray-500 mb-1">Billing interval</p>
                <p className="text-sm font-medium text-white capitalize">{sub.interval}</p>
              </div>
              <div className="bg-white/5 rounded-xl p-3">
                <p className="text-xs text-gray-500 mb-1">Next renewal</p>
                <p className="text-sm font-medium text-white">
                  {new Date(sub.currentPeriodEnd).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </p>
              </div>
            </div>

            {sub.cancelAtPeriodEnd && (
              <div className="flex items-center gap-2 bg-yellow-500/10 border border-yellow-500/20 rounded-lg px-3 py-2 mb-4">
                <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0" />
                <p className="text-xs text-yellow-300">
                  Your subscription will cancel on{" "}
                  {new Date(sub.currentPeriodEnd).toLocaleDateString()}.
                </p>
              </div>
            )}

            <GlassButton
              variant="secondary"
              className="w-full flex items-center justify-center gap-2"
              onClick={openPortal}
              disabled={loading}
            >
              {loading ? (
                <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
              ) : (
                <ExternalLink className="w-4 h-4" />
              )}
              {loading ? "Opening portal…" : "Manage Billing"}
            </GlassButton>
          </GlassCard>

          {/* Plan features */}
          {sub.plan?.features && sub.plan.features.length > 0 && (
            <GlassCard className="p-6">
              <h3 className="font-heading text-sm font-semibold text-gray-300 uppercase tracking-wide mb-4">
                Your Plan Includes
              </h3>
              <ul className="space-y-2">
                {sub.plan.features.map((f: string, i: number) => (
                  <li key={i} className="flex items-center gap-2 text-sm text-gray-300">
                    <CheckCircle className="w-4 h-4 text-captain-400 shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>
            </GlassCard>
          )}

          <p className="text-center text-xs text-gray-600">
            Need a different plan?{" "}
            <Link href="/pricing" className="text-captain-400 hover:text-captain-300 transition-colors">
              View all plans
            </Link>
          </p>
        </>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { color: "blue" | "green" | "yellow" | "red"; label: string }> = {
    active: { color: "green", label: "Active" },
    trialing: { color: "blue", label: "Trial" },
    past_due: { color: "yellow", label: "Past Due" },
    cancelled: { color: "red", label: "Cancelled" },
    incomplete: { color: "yellow", label: "Incomplete" },
  };
  const cfg = map[status] ?? { color: "yellow", label: status };
  return <GlassBadge color={cfg.color}>{cfg.label}</GlassBadge>;
}

export default function BillingPage() {
  return (
    <div className="flex min-h-screen bg-[#0f1929]">
    <AppSideNav />
    <main className="flex-1 min-w-0 overflow-x-hidden">
    <div className="p-6">
      <div className="mb-8">
        <h1 className="font-heading text-2xl font-bold text-white mb-1">Billing & Subscription</h1>
        <p className="text-gray-400 text-sm">Manage your plan and payment details.</p>
      </div>
      <Suspense
        fallback={
          <div className="flex items-center justify-center py-16">
            <div className="w-8 h-8 border-2 border-captain-500 border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <BillingContent />
      </Suspense>
    </div>
    </main>
    </div>
  );
}
