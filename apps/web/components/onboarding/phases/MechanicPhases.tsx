"use client";

/**
 * Mechanic contextual onboarding phases 2–6.
 */

import { useMutation, useQuery } from "convex/react";
import { useRouter } from "next/navigation";
import { ReactNode } from "react";
import { PhaseTooltip } from "../PhaseTooltip";

const a: any = {};
try {
  const { api } = require("../../../../../convex/_generated/api");
  Object.assign(a, api);
} catch {}

function usePhases() {
  const status = useQuery((a as any).users?.getOnboardingStatus);
  const complete = useMutation((a as any).users?.completeOnboardingPhase);
  const phasesCompleted: number[] = status?.phasesCompleted ?? [];
  const dismiss = (phase: number) => complete?.({ phase });
  return { phasesCompleted, dismiss };
}

// Phase 2 — Stripe Connect (shown on /invoices or /profile when no Connect account)
export function MechanicPhase2Tooltip({ children }: { children?: ReactNode }) {
  const { phasesCompleted, dismiss } = usePhases();
  const router = useRouter();
  return (
    <PhaseTooltip
      phase={2}
      title="Set up Stripe to get paid"
      body="Connect your Stripe account to send professional invoices and receive direct bank deposits. It takes about 5 minutes and you'll need a government ID and bank account."
      cta="Set up Stripe Connect"
      onCta={() => router.push("/profile")}
      learnMoreHref="/help?book=mechanic&category=billing&article=Work+Order+Messaging"
      phasesCompleted={phasesCompleted}
      onDismiss={() => dismiss(2)}
    >
      {children}
    </PhaseTooltip>
  );
}

// Phase 3 — Getting first job (shown on /work-orders when empty)
export function MechanicPhase3Tooltip({ children }: { children?: ReactNode }) {
  const { phasesCompleted, dismiss } = usePhases();
  return (
    <PhaseTooltip
      phase={3}
      title="How jobs come in"
      body="Vessel owners find you in the mechanics directory and send service requests. Make sure your profile shows all your service types and areas — that's how owners filter results."
      learnMoreHref="/help?book=mechanic&category=mechanics&article=Your+Public+Profile+%28Mechanic+Spotlight%29"
      phasesCompleted={phasesCompleted}
      onDismiss={() => dismiss(3)}
    >
      {children}
    </PhaseTooltip>
  );
}

// Phase 4 — Quoting jobs (shown on first quote request)
export function MechanicPhase4Tooltip({ children }: { children?: ReactNode }) {
  const { phasesCompleted, dismiss } = usePhases();
  return (
    <PhaseTooltip
      phase={4}
      title="Submitting your first quote"
      body="Enter your labor rate, estimated hours, and materials cost. Be specific — owners who understand the quote are much more likely to accept. You can also add notes about parts availability or scheduling."
      learnMoreHref="/help?book=mechanic&category=work_orders&article=Submitting+a+Quote"
      phasesCompleted={phasesCompleted}
      onDismiss={() => dismiss(4)}
    >
      {children}
    </PhaseTooltip>
  );
}

// Phase 5 — Completing work orders (shown when first job goes in_progress)
export function MechanicPhase5Tooltip({ children }: { children?: ReactNode }) {
  const { phasesCompleted, dismiss } = usePhases();
  return (
    <PhaseTooltip
      phase={5}
      title="Document your work as you go"
      body="Use the Photos tab to upload before/during/after photos — this protects both you and the owner. Log parts in the Parts tab as you install them; they'll auto-populate your invoice line items."
      learnMoreHref="/help?book=mechanic&category=work_orders&article=Adding+Work+Photos"
      phasesCompleted={phasesCompleted}
      onDismiss={() => dismiss(5)}
    >
      {children}
    </PhaseTooltip>
  );
}

// Phase 6 — Invoicing (shown on first visit to invoice builder)
export function MechanicPhase6Tooltip({ children }: { children?: ReactNode }) {
  const { phasesCompleted, dismiss } = usePhases();
  return (
    <PhaseTooltip
      phase={6}
      title="Sending your first invoice"
      body="Parts you logged during the job are pre-filled as line items. Add labor hours, review the total, then hit Finalize & Send. The owner receives a Stripe-hosted invoice they can pay online."
      learnMoreHref="/help?book=mechanic&category=billing&article=Rating+an+Owner"
      phasesCompleted={phasesCompleted}
      onDismiss={() => dismiss(6)}
    >
      {children}
    </PhaseTooltip>
  );
}
