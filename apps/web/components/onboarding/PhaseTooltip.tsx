"use client";

import { useState, useEffect, ReactNode } from "react";
import { useMutation } from "convex/react";
import { X, Lightbulb } from "lucide-react";
import { useTheme } from "../providers/theme-provider";

interface PhaseTooltipProps {
  phase: number;
  title: string;
  body: string | ReactNode;
  cta?: string;
  onCta?: () => void;
  learnMoreHref?: string;
  phasesCompleted: number[];
  onDismiss?: () => void;
  position?: "top" | "bottom" | "left" | "right";
  children?: ReactNode;
}

export function PhaseTooltip({
  phase,
  title,
  body,
  cta,
  onCta,
  learnMoreHref,
  phasesCompleted,
  onDismiss,
  children,
}: PhaseTooltipProps) {
  const { mode } = useTheme();
  const isDark = mode === "dark";
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!phasesCompleted.includes(phase)) {
      const t = setTimeout(() => setVisible(true), 600);
      return () => clearTimeout(t);
    }
  }, [phase, phasesCompleted]);

  const dismiss = () => {
    setVisible(false);
    onDismiss?.();
  };

  if (!visible) return <>{children}</>;

  return (
    <div className="relative">
      {children}
      {/* Overlay banner */}
      <div
        className={`fixed inset-x-0 bottom-0 z-50 p-4 ${
          isDark ? "bg-captain-950/95" : "bg-white/95"
        } backdrop-blur-md border-t ${isDark ? "border-white/10" : "border-captain-200"} shadow-2xl`}
      >
        <div className="max-w-2xl mx-auto flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-captain-500 to-captain-700 flex items-center justify-center flex-shrink-0 mt-0.5">
            <Lightbulb size={18} className="text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <div className={`font-semibold text-sm mb-1 ${isDark ? "text-white" : "text-gray-900"}`}>
              {title}
            </div>
            <div className={`text-sm leading-relaxed ${isDark ? "text-gray-300" : "text-gray-600"}`}>
              {body}
            </div>
            <div className="mt-3 flex items-center gap-3 flex-wrap">
              {cta && onCta && (
                <button
                  onClick={() => { onCta(); dismiss(); }}
                  className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-captain-500 to-captain-700 text-white text-sm font-semibold hover:opacity-90 transition-opacity"
                >
                  {cta}
                </button>
              )}
              {learnMoreHref && (
                <a
                  href={learnMoreHref}
                  onClick={dismiss}
                  className={`text-sm font-medium underline-offset-2 hover:underline ${isDark ? "text-captain-400" : "text-captain-600"}`}
                >
                  Learn more →
                </a>
              )}
            </div>
          </div>
          <button
            onClick={dismiss}
            className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors ${
              isDark ? "hover:bg-white/10 text-gray-400" : "hover:bg-black/5 text-gray-500"
            }`}
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
