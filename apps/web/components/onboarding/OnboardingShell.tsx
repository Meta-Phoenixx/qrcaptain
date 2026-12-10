"use client";

import { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, X, Anchor } from "lucide-react";
import { useTheme } from "../providers/theme-provider";

export interface OnboardingStep {
  id: string;
  title: string;
  description?: string;
}

interface OnboardingShellProps {
  steps: OnboardingStep[];
  currentStep: number; // 0-based index
  children: ReactNode;
  onBack?: () => void;
  onNext?: () => void;
  onSkip?: () => void;
  onClose?: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  isSubmitting?: boolean;
  hideProgress?: boolean;
  role: "owner" | "mechanic" | "fleet_manager";
}

const ROLE_LABELS: Record<string, string> = {
  owner: "Vessel Owner",
  mechanic: "Marine Mechanic",
  fleet_manager: "Fleet Manager",
};

const ROLE_COLORS: Record<string, string> = {
  owner: "from-captain-500 to-captain-700",
  mechanic: "from-emerald-500 to-emerald-700",
  fleet_manager: "from-violet-500 to-violet-700",
};

export function OnboardingShell({
  steps,
  currentStep,
  children,
  onBack,
  onNext,
  onSkip,
  onClose,
  nextLabel = "Continue",
  nextDisabled = false,
  isSubmitting = false,
  hideProgress = false,
  role,
}: OnboardingShellProps) {
  const { mode } = useTheme();
  const isDark = mode === "dark";
  const progress = steps.length > 1 ? (currentStep / (steps.length - 1)) * 100 : 100;
  const isLastStep = currentStep === steps.length - 1;

  return (
    <div
      className={`min-h-screen flex flex-col ${
        isDark
          ? "bg-gradient-to-br from-gray-950 via-captain-950 to-gray-950"
          : "bg-gradient-to-br from-captain-50 via-white to-captain-100"
      }`}
    >
      {/* Header */}
      <header
        className={`flex items-center justify-between px-6 py-4 border-b ${
          isDark ? "border-white/10" : "border-captain-200/60"
        }`}
      >
        <div className="flex items-center gap-3">
          <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${ROLE_COLORS[role]} flex items-center justify-center`}>
            <Anchor size={16} className="text-white" />
          </div>
          <div>
            <div className={`text-xs font-medium uppercase tracking-widest ${isDark ? "text-captain-400" : "text-captain-600"}`}>
              QR Captain
            </div>
            <div className={`text-xs ${isDark ? "text-gray-400" : "text-gray-500"}`}>
              {ROLE_LABELS[role]} Setup
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {onSkip && !isLastStep && (
            <button
              onClick={onSkip}
              className={`text-sm font-medium transition-colors ${
                isDark ? "text-gray-400 hover:text-gray-200" : "text-gray-500 hover:text-gray-700"
              }`}
            >
              Skip for now
            </button>
          )}
          {onClose && (
            <button
              onClick={onClose}
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                isDark ? "hover:bg-white/10 text-gray-400" : "hover:bg-black/5 text-gray-500"
              }`}
            >
              <X size={16} />
            </button>
          )}
        </div>
      </header>

      {/* Progress bar */}
      {!hideProgress && steps.length > 1 && (
        <div className={`px-6 pt-6`}>
          {/* Step pills */}
          <div className="flex items-center gap-2 mb-3">
            {steps.map((step, i) => {
              const isDone = i < currentStep;
              const isActive = i === currentStep;
              return (
                <div key={step.id} className="flex items-center gap-2 flex-1">
                  <div className="flex flex-col items-center gap-1 flex-1">
                    <div
                      className={`w-full h-1.5 rounded-full transition-all duration-500 ${
                        isDone
                          ? `bg-gradient-to-r ${ROLE_COLORS[role]}`
                          : isActive
                          ? isDark ? "bg-captain-500/60" : "bg-captain-400/60"
                          : isDark ? "bg-white/10" : "bg-black/10"
                      }`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className={`text-xs font-medium ${isDark ? "text-gray-400" : "text-gray-500"}`}>
            Step {currentStep + 1} of {steps.length} — {steps[currentStep]?.title}
          </div>
        </div>
      )}

      {/* Content */}
      <main className="flex-1 overflow-y-auto px-6 py-8 max-w-2xl mx-auto w-full">
        {children}
      </main>

      {/* Footer nav */}
      <footer
        className={`px-6 py-5 border-t flex items-center justify-between gap-4 ${
          isDark ? "border-white/10 bg-gray-950/80" : "border-captain-200/60 bg-white/80"
        } backdrop-blur-sm`}
      >
        <button
          onClick={onBack}
          disabled={!onBack || currentStep === 0}
          className={`flex items-center gap-2 text-sm font-medium transition-all ${
            !onBack || currentStep === 0
              ? "opacity-0 pointer-events-none"
              : isDark
              ? "text-gray-300 hover:text-white"
              : "text-gray-600 hover:text-gray-900"
          }`}
        >
          <ChevronLeft size={16} />
          Back
        </button>

        <button
          onClick={onNext}
          disabled={nextDisabled || isSubmitting}
          className={`px-8 py-2.5 rounded-xl text-sm font-semibold text-white transition-all
            bg-gradient-to-r ${ROLE_COLORS[role]}
            hover:opacity-90 active:scale-[0.98]
            disabled:opacity-50 disabled:cursor-not-allowed
            shadow-lg shadow-captain-500/30`}
        >
          {isSubmitting ? "Saving…" : isLastStep ? "Let's go!" : nextLabel}
        </button>
      </footer>
    </div>
  );
}
