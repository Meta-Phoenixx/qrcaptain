"use client";

import { useQuery, useAction } from "convex/react";
import { api } from "@convex/_generated/api";
import { useState } from "react";
import { GlassCard, GlassButton, GlassBadge } from "@/components/ui/glass";
import {
  CheckCircle,
  AlertTriangle,
  ExternalLink,
  CreditCard,
  ArrowRight,
  Clock,
} from "lucide-react";

/**
 * Embeddable component used in the mechanic onboarding wizard and the
 * mechanic profile/settings area. Handles all three Connect states:
 *   1. Not connected — show "Set up Stripe" CTA
 *   2. Pending — verification incomplete
 *   3. Active — show "Open Stripe Dashboard" link
 */
export function MechanicConnectOnboarding() {
  const a = api as any;
  const connectStatus = useQuery(a.stripeConnect.myConnectStatus);
  const createAccount = useAction(a.stripeConnect.createConnectAccount);
  const getDashboardLink = useAction(a.stripeConnect.getConnectDashboardLink);
  const [loading, setLoading] = useState(false);

  async function handleSetup() {
    setLoading(true);
    try {
      const origin = window.location.origin;
      const result = await createAccount({
        returnUrl: `${origin}/profile?connect=success`,
        refreshUrl: `${origin}/profile?connect=refresh`,
      });
      if (result.url) window.location.href = result.url;
    } catch (err: any) {
      alert(err.message ?? "Could not start Stripe Connect setup.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDashboard() {
    setLoading(true);
    try {
      const result = await getDashboardLink();
      if (result.url) window.location.href = result.url;
    } catch (err: any) {
      alert(err.message ?? "Could not open Stripe dashboard.");
    } finally {
      setLoading(false);
    }
  }

  if (connectStatus === undefined) {
    return (
      <GlassCard className="p-6">
        <div className="flex items-center gap-3">
          <div className="w-5 h-5 border-2 border-captain-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-gray-400">Loading payment setup…</p>
        </div>
      </GlassCard>
    );
  }

  // Not connected yet
  if (!connectStatus) {
    return (
      <GlassCard className="p-6">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-captain-500/15 border border-captain-500/20 flex items-center justify-center shrink-0">
            <CreditCard className="w-5 h-5 text-captain-400" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-heading text-base font-semibold text-white mb-1">
              Set Up Stripe Payments
            </h3>
            <p className="text-sm text-gray-400 leading-relaxed mb-4">
              Connect your Stripe account to send invoices to clients and receive
              payouts directly to your bank account. Stripe handles all payment
              processing and 1099 tax reporting.
            </p>
            <ul className="space-y-1.5 mb-5">
              {[
                "Send professional invoices from within QR Captain",
                "Clients pay online via card or bank transfer",
                "Funds deposited directly to your bank account",
                "Stripe handles 1099-K tax forms automatically",
              ].map((item) => (
                <li key={item} className="flex items-center gap-2 text-xs text-gray-300">
                  <CheckCircle className="w-3.5 h-3.5 text-captain-400 shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
            <GlassButton
              variant="primary"
              onClick={handleSetup}
              disabled={loading}
              className="flex items-center gap-2"
            >
              {loading ? (
                <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
              ) : (
                <ArrowRight className="w-4 h-4" />
              )}
              {loading ? "Redirecting to Stripe…" : "Connect Stripe Account"}
            </GlassButton>
          </div>
        </div>
      </GlassCard>
    );
  }

  // Active
  if (connectStatus.status === "active" && connectStatus.chargesEnabled) {
    return (
      <GlassCard className="p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-green-500/15 border border-green-500/20 flex items-center justify-center">
              <CheckCircle className="w-5 h-5 text-green-400" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Stripe Connected</p>
              <p className="text-xs text-gray-400">Payments and payouts enabled</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <GlassBadge color="green">Active</GlassBadge>
            <GlassButton
              variant="secondary"
              onClick={handleDashboard}
              disabled={loading}
              className="text-xs flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Dashboard
            </GlassButton>
          </div>
        </div>
      </GlassCard>
    );
  }

  // Pending / restricted
  return (
    <GlassCard className="p-6">
      <div className="flex items-start gap-4">
        <div className="w-10 h-10 rounded-xl bg-yellow-500/15 border border-yellow-500/20 flex items-center justify-center shrink-0">
          <Clock className="w-5 h-5 text-yellow-400" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-heading text-base font-semibold text-white">
              Stripe Verification Incomplete
            </h3>
            <GlassBadge color="yellow">Pending</GlassBadge>
          </div>
          <p className="text-sm text-gray-400 leading-relaxed mb-4">
            Your Stripe account needs additional verification before you can
            accept payments. Click below to complete the process.
          </p>
          {connectStatus.status === "restricted" && (
            <div className="flex items-center gap-2 bg-yellow-500/10 border border-yellow-500/20 rounded-lg px-3 py-2 mb-4">
              <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0" />
              <p className="text-xs text-yellow-300">
                Your account has restrictions. Complete verification to restore full access.
              </p>
            </div>
          )}
          <GlassButton
            variant="secondary"
            onClick={handleSetup}
            disabled={loading}
            className="flex items-center gap-2"
          >
            {loading ? (
              <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
            ) : (
              <ExternalLink className="w-4 h-4" />
            )}
            {loading ? "Redirecting…" : "Complete Verification"}
          </GlassButton>
        </div>
      </div>
    </GlassCard>
  );
}
