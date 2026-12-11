"use client";

import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { GlassCard, GlassBadge } from "@/components/ui/glass";
import { OwnerPhase7Tooltip } from "@/components/onboarding/phases/OwnerPhases";
import { MechanicPhase2Tooltip, MechanicPhase6Tooltip } from "@/components/onboarding/phases/MechanicPhases";
import { FileText, ExternalLink, Download } from "lucide-react";
import { MechanicConnectOnboarding } from "@/components/MechanicConnectOnboarding";
import { AppSideNav } from "@/components/app-side-nav";
import Link from "next/link";

const STATUS_COLOR: Record<string, "blue" | "green" | "yellow" | "red"> = {
  draft: "blue",
  open: "yellow",
  paid: "green",
  void: "red",
  uncollectible: "red",
};

function formatCents(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

export default function InvoicesPage() {
  const a = api as any;
  const me = useQuery(a.users.currentUser);
  const invoices = useQuery(a.stripeConnect.myInvoices) ?? [];
  const connectStatus = useQuery(a.stripeConnect.myConnectStatus);

  if (me === undefined) {
    return (
      <div className="flex min-h-screen bg-[#0f1929]">
        <AppSideNav />
        <main className="flex-1 flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-captain-500 border-t-transparent rounded-full animate-spin" />
        </main>
      </div>
    );
  }

  const isMechanic = me?.role === "mechanic";

  return (
    <div className="flex min-h-screen bg-[#0f1929]">
    <AppSideNav />
    <main className="flex-1 min-w-0 overflow-x-hidden">
    <OwnerPhase7Tooltip>
    <MechanicPhase2Tooltip>
    <MechanicPhase6Tooltip>
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-white mb-1">Invoices</h1>
          <p className="text-gray-400 text-sm">
            {isMechanic ? "Invoices you've sent to clients." : "Invoices sent to you."}
          </p>
        </div>
        {isMechanic && (
          <Link href="/my-work-orders">
            <span className="text-sm text-captain-400 hover:text-captain-300 transition-colors">
              Create from work order →
            </span>
          </Link>
        )}
      </div>

      {/* Mechanic: show connect status */}
      {isMechanic && <MechanicConnectOnboarding />}

      {/* Invoice list */}
      {invoices.length === 0 ? (
        <GlassCard className="p-10 text-center">
          <FileText className="w-10 h-10 text-gray-600 mx-auto mb-3" />
          <p className="text-gray-400 text-sm">
            {isMechanic
              ? "No invoices yet. Send your first invoice from a completed work order."
              : "No invoices have been sent to you yet."}
          </p>
        </GlassCard>
      ) : (
        <div className="space-y-3">
          {invoices.map((inv: any) => (
            <GlassCard key={inv._id} className="p-4">
              <div className="flex items-start gap-4">
                <div className="w-9 h-9 rounded-xl bg-captain-500/10 border border-captain-500/20 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4 text-captain-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <p className="text-sm font-medium text-white truncate">
                      {inv.clientEmail}
                    </p>
                    <GlassBadge color={STATUS_COLOR[inv.stripeStatus] ?? "blue"}>
                      {inv.stripeStatus.charAt(0).toUpperCase() + inv.stripeStatus.slice(1)}
                    </GlassBadge>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-gray-400">
                    <span>
                      {inv.stripeStatus === "paid"
                        ? `Paid ${formatCents(inv.amountPaid)}`
                        : `Due ${formatCents(inv.amountDue)}`}
                    </span>
                    {inv.dueDate && (
                      <span>
                        Due {new Date(inv.dueDate).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </span>
                    )}
                    <span>
                      {new Date(inv.createdAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {inv.pdfUrl && (
                    <a
                      href={inv.pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-lg text-gray-400 hover:text-captain-400 hover:bg-captain-500/10 transition-colors"
                      title="Download PDF"
                    >
                      <Download className="w-4 h-4" />
                    </a>
                  )}
                  {inv.hostedInvoiceUrl && (
                    <a
                      href={inv.hostedInvoiceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-lg text-gray-400 hover:text-captain-400 hover:bg-captain-500/10 transition-colors"
                      title="View invoice"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>
              </div>
            </GlassCard>
          ))}
        </div>
      )}
    </div>
    </MechanicPhase6Tooltip>
    </MechanicPhase2Tooltip>
    </OwnerPhase7Tooltip>
    </main>
    </div>
  );
}
