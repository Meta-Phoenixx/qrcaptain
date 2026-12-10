"use client";

import { OnboardingComplete } from "../../../../components/onboarding/OnboardingComplete";
import { useTheme } from "../../../../components/providers/theme-provider";

export default function FleetManagerOnboardingComplete() {
  const { mode } = useTheme();
  const isDark = mode === "dark";
  return (
    <div className={`min-h-screen flex items-center justify-center px-6 ${isDark ? "bg-gray-950" : "bg-captain-50"}`}>
      <OnboardingComplete role="fleet_manager" />
    </div>
  );
}
