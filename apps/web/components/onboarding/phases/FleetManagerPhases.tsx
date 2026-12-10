"use client";

/**
 * Fleet Manager contextual onboarding phases 2–6.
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

// Phase 2 — Adding Vessels (shown on /vessels when empty)
export function FleetPhase2Tooltip({ children }: { children?: ReactNode }) {
  const { phasesCompleted, dismiss } = usePhases();
  const router = useRouter();
  return (
    <PhaseTooltip
      phase={2}
      title="Add your first vessel"
      body="Each vessel gets its own QR code that mechanics scan on-site. Add vessel details (make, model, year) so mechanics can prepare quotes accurately. You can add as many vessels as your plan allows."
      cta="Add a vessel"
      onCta={() => router.push("/vessels")}
      learnMoreHref="/help?book=fleet_manager&category=vessels&article=Adding+Vessels+to+a+Fleet"
      phasesCompleted={phasesCompleted}
      onDismiss={() => dismiss(2)}
    >
      {children}
    </PhaseTooltip>
  );
}

// Phase 3 — Authorizing Mechanics (shown on /fleet → Fleet Settings → Mechanics tab)
export function FleetPhase3Tooltip({ children }: { children?: ReactNode }) {
  const { phasesCompleted, dismiss } = usePhases();
  return (
    <PhaseTooltip
      phase={3}
      title="Authorize mechanics for your fleet"
      body="Mechanics don't automatically get access to your fleet's vessels — you authorize them per fleet. Open Fleet Settings → Mechanics tab to add your preferred mechanics. You can assign a primary mechanic who appears on the fleet dashboard."
      learnMoreHref="/help?book=fleet_manager&category=mechanics&article=Authorizing+Mechanics+for+Your+Fleet"
      phasesCompleted={phasesCompleted}
      onDismiss={() => dismiss(3)}
    >
      {children}
    </PhaseTooltip>
  );
}

// Phase 4 — Fleet Dashboard tour (shown on first visit to /fleet with ≥1 vessel)
export function FleetPhase4Tooltip({ children }: { children?: ReactNode }) {
  const { phasesCompleted, dismiss } = usePhases();
  return (
    <PhaseTooltip
      phase={4}
      title="Your Fleet Health Score"
      body="The donut score reflects the service status of all vessels — green means current, yellow means due soon, red means overdue. The KPI tiles show open work orders, overdue services, and assigned mechanics at a glance."
      learnMoreHref="/help?book=fleet_manager&category=vessels&article=Understanding+the+Fleet+Health+Score"
      phasesCompleted={phasesCompleted}
      onDismiss={() => dismiss(4)}
    >
      {children}
    </PhaseTooltip>
  );
}

// Phase 5 — Work Orders (shown on first visit to /work-orders)
export function FleetPhase5Tooltip({ children }: { children?: ReactNode }) {
  const { phasesCompleted, dismiss } = usePhases();
  return (
    <PhaseTooltip
      phase={5}
      title="Managing service requests"
      body="You can request service for any fleet vessel directly from the Command Center or from the work orders page. Mechanics submit quotes you review and accept. You can message mechanics directly from the fleet dashboard."
      learnMoreHref="/help?book=fleet_manager&category=work_orders&article=Requesting+Service+for+a+Fleet+Vessel"
      phasesCompleted={phasesCompleted}
      onDismiss={() => dismiss(5)}
    >
      {children}
    </PhaseTooltip>
  );
}

// Phase 6 — Reports (shown on first visit to /reports)
export function FleetPhase6Tooltip({ children }: { children?: ReactNode }) {
  const { phasesCompleted, dismiss } = usePhases();
  return (
    <PhaseTooltip
      phase={6}
      title="Reports & distress notices"
      body="Captains and vessel operators file trip reports and distress notices here. As fleet manager you can resolve and close notices. The maintenance calendar shows predicted service dates across all vessels."
      learnMoreHref="/help?book=fleet_manager&category=work_orders&article=Reviewing+and+Accepting+Mechanic+Quotes"
      phasesCompleted={phasesCompleted}
      onDismiss={() => dismiss(6)}
    >
      {children}
    </PhaseTooltip>
  );
}
