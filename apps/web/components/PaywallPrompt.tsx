"use client";

import { GlassCard, GlassButton } from "@/components/ui/glass";
import { Lock, Zap } from "lucide-react";
import Link from "next/link";

interface PaywallPromptProps {
  feature?: string;
  description?: string;
  compact?: boolean;
}

/**
 * Drop-in paywall overlay for features that require an active subscription.
 * Usage: wrap feature content in a relative container, then render PaywallPrompt on top.
 *
 * <div className="relative">
 *   <FeatureContent />
 *   {!hasAccess && <PaywallPrompt feature="Advanced Reports" />}
 * </div>
 */
export function PaywallPrompt({
  feature,
  description,
  compact = false,
}: PaywallPromptProps) {
  if (compact) {
    return (
      <div className="flex items-center gap-3 bg-captain-500/10 border border-captain-500/20 rounded-xl px-4 py-3">
        <Lock className="w-4 h-4 text-captain-400 shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-sm text-white font-medium truncate">
            {feature ?? "Premium Feature"}
          </p>
          <p className="text-xs text-gray-400 truncate">
            {description ?? "Upgrade your plan to access this feature."}
          </p>
        </div>
        <Link href="/pricing">
          <GlassButton variant="primary" className="text-xs px-3 py-1.5 shrink-0">
            Upgrade
          </GlassButton>
        </Link>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center backdrop-blur-sm bg-gray-950/60 rounded-2xl">
      <GlassCard className="p-8 text-center max-w-xs mx-4">
        <div className="w-12 h-12 rounded-2xl bg-captain-500/15 border border-captain-500/20 flex items-center justify-center mx-auto mb-4">
          <Zap className="w-6 h-6 text-captain-400" />
        </div>
        <h3 className="font-heading text-lg font-bold text-white mb-2">
          {feature ? `Unlock ${feature}` : "Upgrade Required"}
        </h3>
        <p className="text-gray-400 text-sm leading-relaxed mb-6">
          {description ??
            "This feature requires an active subscription. Upgrade to continue."}
        </p>
        <Link href="/pricing">
          <GlassButton variant="primary" className="w-full">
            View Plans
          </GlassButton>
        </Link>
        <Link href="/profile/billing">
          <GlassButton variant="secondary" className="w-full mt-2 text-sm">
            Manage Billing
          </GlassButton>
        </Link>
      </GlassCard>
    </div>
  );
}
