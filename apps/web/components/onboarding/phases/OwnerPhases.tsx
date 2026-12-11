"use client";

/**
 * Owner contextual onboarding phases 2–7.
 * Each component wraps a page and shows a PhaseTooltip banner on first visit.
 * Dismissed state is tracked in Convex via completeOnboardingPhase.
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

// Phase 2 — Vessel Setup (shown on /vessel/[vesselId])
export function OwnerPhase2Tooltip({ children }: { children?: ReactNode }) {
  const { phasesCompleted, dismiss } = usePhases();
  return (
    <PhaseTooltip
      phase={2}
      title="Set up your vessel completely"
      body="Add a photo, equipment manifest, and key documents (registration, insurance) so mechanics can prepare the right tools and parts before quoting."
      cta="Open vessel setup wizard"
      onCta={() => {}}
      learnMoreHref="/help?book=owner&category=vessels&article=Adding+a+New+Vessel"
      phasesCompleted={phasesCompleted}
      onDismiss={() => dismiss(2)}
    >
      {children}
    </PhaseTooltip>
  );
}

// Phase 3 — Requesting Service (shown on /my-work-orders)
export function OwnerPhase3Tooltip({ children }: { children?: ReactNode }) {
  const { phasesCompleted, dismiss } = usePhases();
  const router = useRouter();
  return (
    <PhaseTooltip
      phase={3}
      title="How to request service"
      body={`Browse the mechanics directory to find someone in your area, then hit "Request Service" on a vessel or from the work orders page. The mechanic reviews your vessel details and sends back a quote.`}
      cta="Browse mechanics"
      onCta={() => router.push("/mechanics")}
      learnMoreHref="/help?book=owner&category=work_orders&article=Requesting+Service"
      phasesCompleted={phasesCompleted}
      onDismiss={() => dismiss(3)}
    >
      {children}
    </PhaseTooltip>
  );
}

// Phase 4 — Reading Quotes (shown on /my-work-orders when status = "quoted")
export function OwnerPhase4Tooltip({ children }: { children?: ReactNode }) {
  const { phasesCompleted, dismiss } = usePhases();
  return (
    <PhaseTooltip
      phase={4}
      title="You have a quote!"
      body="Review the mechanic's labor rate, estimated hours, and materials breakdown. Accepting locks in the mechanic and starts the job. Declining lets you request a new quote from a different mechanic."
      learnMoreHref="/help?book=owner&category=work_orders&article=Reviewing+Quotes"
      phasesCompleted={phasesCompleted}
      onDismiss={() => dismiss(4)}
    >
      {children}
    </PhaseTooltip>
  );
}

// Phase 5 — Tracking Active Jobs (shown on /my-work-orders when status = "in_progress")
export function OwnerPhase5Tooltip({ children }: { children?: ReactNode }) {
  const { phasesCompleted, dismiss } = usePhases();
  return (
    <PhaseTooltip
      phase={5}
      title="Track your job in real time"
      body="Open any work order and use the Chat tab to message your mechanic directly, the Photos tab to see before/during/after progress photos, and the Parts tab to see what's been installed."
      learnMoreHref="/help?book=owner&category=work_orders&article=Tracking+Work+in+Progress"
      phasesCompleted={phasesCompleted}
      onDismiss={() => dismiss(5)}
    >
      {children}
    </PhaseTooltip>
  );
}

// Phase 6 — Maintenance (shown on /maintenance)
export function OwnerPhase6Tooltip({ children }: { children?: ReactNode }) {
  const { phasesCompleted, dismiss } = usePhases();
  return (
    <PhaseTooltip
      phase={6}
      title="Stay ahead of service"
      body="The maintenance tracker predicts when each system is due for service based on your equipment manifest and completed jobs. Add equipment in your vessel profile to improve predictions."
      learnMoreHref="/help?book=owner&category=equipment&article=Service+Intervals+%26+Reminders"
      phasesCompleted={phasesCompleted}
      onDismiss={() => dismiss(6)}
    >
      {children}
    </PhaseTooltip>
  );
}

// Phase 7 — Invoices (shown on /invoices)
export function OwnerPhase7Tooltip({ children }: { children?: ReactNode }) {
  const { phasesCompleted, dismiss } = usePhases();
  return (
    <PhaseTooltip
      phase={7}
      title="Receiving invoices"
      body="When a mechanic completes a job, they send an invoice via Stripe. You'll see it here with a link to pay online or download the PDF. All invoice history is kept here permanently."
      learnMoreHref="/help?book=owner&category=billing&article=Rating+a+Mechanic"
      phasesCompleted={phasesCompleted}
      onDismiss={() => dismiss(7)}
    >
      {children}
    </PhaseTooltip>
  );
}
