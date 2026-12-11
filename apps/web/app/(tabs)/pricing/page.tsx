"use client";

import { useQuery, useAction } from "convex/react";
import { api } from "@convex/_generated/api";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { GlassCard, GlassButton, GlassBadge } from "@/components/ui/glass";
import { Check, Infinity, Zap } from "lucide-react";
import { AppSideNav } from "@/components/app-side-nav";

export default function PricingPage() {
  const a = api as any;
  const plans = useQuery(a.plans.listPlans, { includeInactive: false }) ?? [];
  const mySubscription = useQuery(a.subscriptions.mySubscription);
  const createCheckout = useAction(a.subscriptions.createCheckoutSession);
  const [interval, setInterval] = useState<"monthly" | "annual">("monthly");
  const [loading, setLoading] = useState<string | null>(null);
  const router = useRouter();

  async function handleSubscribe(planId: string) {
    setLoading(planId);
    try {
      const origin = window.location.origin;
      const result = await createCheckout({
        planId,
        interval,
        successUrl: `${origin}/profile/billing?success=1`,
        cancelUrl: `${origin}/pricing`,
      });
      if (result.url) window.location.href = result.url;
    } catch (err: any) {
      alert(err.message ?? "Could not start checkout.");
    } finally {
      setLoading(null);
    }
  }

  const activePlanId = mySubscription?.planId;
  const annualSavingsPct = 17; // ~2 months free

  return (
    <div className="flex min-h-screen bg-[#0f1929]">
    <AppSideNav />
    <main className="flex-1 min-w-0 overflow-x-hidden">
    <div className="min-h-screen bg-gradient-to-br from-gray-950 via-captain-950/30 to-gray-950 py-16 px-4">
      {/* Header */}
      <div className="max-w-5xl mx-auto text-center mb-12">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-captain-500/10 border border-captain-500/20 mb-4">
          <Zap className="w-3.5 h-3.5 text-captain-400" />
          <span className="text-xs font-medium text-captain-300 tracking-wide uppercase">
            Simple Pricing
          </span>
        </div>
        <h1 className="font-heading text-4xl font-bold text-white mb-4 tracking-tight">
          Choose Your Plan
        </h1>
        <p className="text-gray-400 text-lg max-w-xl mx-auto leading-relaxed">
          Everything you need to manage your fleet&apos;s maintenance history. Cancel anytime.
        </p>

        {/* Interval toggle */}
        <div className="inline-flex items-center mt-8 bg-white/5 border border-white/10 rounded-xl p-1 gap-1">
          <button
            onClick={() => setInterval("monthly")}
            className={`px-5 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
              interval === "monthly"
                ? "bg-captain-600 text-white shadow-[0_2px_8px_rgba(14,165,233,0.3)]"
                : "text-gray-400 hover:text-white"
            }`}
          >
            Monthly
          </button>
          <button
            onClick={() => setInterval("annual")}
            className={`px-5 py-2 rounded-lg text-sm font-medium transition-all duration-200 flex items-center gap-2 ${
              interval === "annual"
                ? "bg-captain-600 text-white shadow-[0_2px_8px_rgba(14,165,233,0.3)]"
                : "text-gray-400 hover:text-white"
            }`}
          >
            Annual
            <span className="text-[10px] font-semibold bg-green-500/20 text-green-400 border border-green-500/20 px-1.5 py-0.5 rounded-full">
              Save {annualSavingsPct}%
            </span>
          </button>
        </div>
      </div>

      {/* Plan cards */}
      {plans.length === 0 ? (
        <div className="max-w-5xl mx-auto text-center py-16 text-gray-500">
          Plans are being configured — check back soon.
        </div>
      ) : (
        <div className="max-w-5xl mx-auto grid gap-6 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan: any) => {
            const price =
              interval === "annual"
                ? plan.pricing.annual / 100
                : plan.pricing.monthly / 100;
            const monthlyEquiv =
              interval === "annual" ? Math.round(plan.pricing.annual / 100 / 12 * 100) / 100 : null;
            const isCurrent = activePlanId === plan._id;

            return (
              <GlassCard
                key={plan._id}
                className={`flex flex-col p-6 relative ${
                  plan.isDefault ? "ring-1 ring-captain-500/40" : ""
                }`}
              >
                {plan.isDefault && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="bg-captain-600 text-white text-xs font-semibold px-3 py-1 rounded-full shadow-[0_2px_8px_rgba(14,165,233,0.4)]">
                      Most Popular
                    </span>
                  </div>
                )}

                <div className="mb-6">
                  <h2 className="font-heading text-xl font-bold text-white mb-1">{plan.name}</h2>
                  <p className="text-gray-400 text-sm leading-relaxed">{plan.description}</p>
                </div>

                {/* Price */}
                <div className="mb-6">
                  <div className="flex items-end gap-1">
                    <span className="font-heading text-4xl font-bold text-white">
                      ${price % 1 === 0 ? price : price.toFixed(2)}
                    </span>
                    <span className="text-gray-400 text-sm mb-1.5">
                      /{interval === "annual" ? "year" : "month"}
                    </span>
                  </div>
                  {monthlyEquiv && (
                    <p className="text-xs text-captain-400 mt-0.5">
                      ${monthlyEquiv}/mo billed annually
                    </p>
                  )}
                </div>

                {/* Features */}
                <ul className="flex-1 space-y-2.5 mb-8">
                  {plan.features.map((f: string, i: number) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-gray-300">
                      <Check className="w-4 h-4 text-captain-400 mt-0.5 shrink-0" />
                      {f}
                    </li>
                  ))}
                  {/* Limits */}
                  {plan.limits.maxVessels !== null && (
                    <li className="flex items-start gap-2 text-sm text-gray-300">
                      <Check className="w-4 h-4 text-captain-400 mt-0.5 shrink-0" />
                      Up to {plan.limits.maxVessels} vessels
                    </li>
                  )}
                  {plan.limits.maxVessels === null && (
                    <li className="flex items-center gap-2 text-sm text-gray-300">
                      <Infinity className="w-4 h-4 text-captain-400 shrink-0" />
                      Unlimited vessels
                    </li>
                  )}
                </ul>

                {/* CTA */}
                {isCurrent ? (
                  <GlassButton
                    variant="secondary"
                    className="w-full cursor-default opacity-60"
                    disabled
                  >
                    Current Plan
                  </GlassButton>
                ) : (
                  <GlassButton
                    variant={plan.isDefault ? "primary" : "secondary"}
                    className="w-full"
                    onClick={() => handleSubscribe(plan._id)}
                    disabled={loading === plan._id}
                  >
                    {loading === plan._id ? (
                      <span className="flex items-center justify-center gap-2">
                        <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                        Redirecting…
                      </span>
                    ) : (
                      "Get Started"
                    )}
                  </GlassButton>
                )}
              </GlassCard>
            );
          })}
        </div>
      )}

      {/* Footer note */}
      <p className="text-center text-xs text-gray-600 mt-12">
        Secure payment via Stripe. Cancel or change plans anytime from your billing settings.
      </p>
    </div>
    </main>
    </div>
  );
}
