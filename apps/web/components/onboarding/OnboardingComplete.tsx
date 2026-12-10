"use client";

import { useRouter } from "next/navigation";
import { CheckCircle, ArrowRight } from "lucide-react";
import { useTheme } from "../providers/theme-provider";

interface CTA {
  label: string;
  href: string;
  primary?: boolean;
}

interface OnboardingCompleteProps {
  role: "owner" | "mechanic" | "fleet_manager";
  title?: string;
  subtitle?: string;
  ctas?: CTA[];
}

const DEFAULTS: Record<string, { title: string; subtitle: string; ctas: CTA[] }> = {
  owner: {
    title: "You're ready to captain your fleet!",
    subtitle: "Your vessel is set up and your QR code is ready. Here's what to do next.",
    ctas: [
      { label: "View my vessel", href: "/my-vessels", primary: true },
      { label: "Find a mechanic", href: "/mechanics" },
      { label: "Go to dashboard", href: "/my-dashboard" },
    ],
  },
  mechanic: {
    title: "Your profile is live!",
    subtitle: "Vessel owners can now find you in the directory. Here's how to get your first job.",
    ctas: [
      { label: "Set up payments (Stripe)", href: "/profile", primary: true },
      { label: "View available jobs", href: "/work-orders" },
      { label: "Go to dashboard", href: "/home" },
    ],
  },
  fleet_manager: {
    title: "Your fleet is ready to manage!",
    subtitle: "Your first fleet is created. Now let's add vessels and authorize mechanics.",
    ctas: [
      { label: "Add vessels", href: "/vessels", primary: true },
      { label: "Go to Command Center", href: "/fleet" },
    ],
  },
};

const ROLE_COLORS: Record<string, string> = {
  owner: "from-captain-500 to-captain-700",
  mechanic: "from-emerald-500 to-emerald-700",
  fleet_manager: "from-violet-500 to-violet-700",
};

const ROLE_RING: Record<string, string> = {
  owner: "ring-captain-500/30",
  mechanic: "ring-emerald-500/30",
  fleet_manager: "ring-violet-500/30",
};

export function OnboardingComplete({ role, title, subtitle, ctas }: OnboardingCompleteProps) {
  const router = useRouter();
  const { mode } = useTheme();
  const isDark = mode === "dark";
  const defaults = DEFAULTS[role];
  const displayTitle = title ?? defaults.title;
  const displaySubtitle = subtitle ?? defaults.subtitle;
  const displayCtas = ctas ?? defaults.ctas;

  return (
    <div className="flex flex-col items-center text-center gap-8 py-8">
      {/* Success icon */}
      <div className={`w-24 h-24 rounded-full bg-gradient-to-br ${ROLE_COLORS[role]} flex items-center justify-center ring-8 ${ROLE_RING[role]} shadow-2xl`}>
        <CheckCircle size={48} className="text-white" strokeWidth={1.5} />
      </div>

      {/* Text */}
      <div className="space-y-3 max-w-md">
        <h1
          className={`font-heading text-3xl font-bold leading-tight ${
            isDark ? "text-white" : "text-gray-900"
          }`}
        >
          {displayTitle}
        </h1>
        <p className={`text-base leading-relaxed ${isDark ? "text-gray-300" : "text-gray-600"}`}>
          {displaySubtitle}
        </p>
      </div>

      {/* CTAs */}
      <div className="flex flex-col gap-3 w-full max-w-sm">
        {displayCtas.map((cta) => (
          <button
            key={cta.href}
            onClick={() => router.push(cta.href)}
            className={`flex items-center justify-between w-full px-5 py-3.5 rounded-xl text-sm font-semibold transition-all active:scale-[0.98] ${
              cta.primary
                ? `bg-gradient-to-r ${ROLE_COLORS[role]} text-white shadow-lg shadow-captain-500/25 hover:opacity-90`
                : isDark
                ? "bg-white/10 text-white hover:bg-white/15"
                : "bg-black/5 text-gray-800 hover:bg-black/10"
            }`}
          >
            <span>{cta.label}</span>
            <ArrowRight size={16} />
          </button>
        ))}
      </div>
    </div>
  );
}
