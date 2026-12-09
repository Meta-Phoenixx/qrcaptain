"use client";

import { useQuery, useAction } from "convex/react";
import { api } from "@convex/_generated/api";
import { useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { GlassCard, GlassButton, GlassInput } from "@/components/ui/glass";
import { Plus, Trash2, Send, AlertTriangle } from "lucide-react";
import Link from "next/link";
import { MechanicConnectOnboarding } from "@/components/MechanicConnectOnboarding";

interface LineItem {
  description: string;
  quantity: number;
  unitAmountDollars: number;
}

const EMPTY_LINE: LineItem = { description: "", quantity: 1, unitAmountDollars: 0 };

export default function CreateInvoicePage() {
  const a = api as any;
  const params = useParams();
  const workOrderId = params.id as string;
  const router = useRouter();

  const connectStatus = useQuery(a.stripeConnect.myConnectStatus);
  const workOrder = useQuery(a.workOrders.getWorkOrder, { workOrderId });
  const existingInvoices = useQuery(a.stripeConnect.getInvoicesByWorkOrder, { workOrderId });
  const createInvoice = useAction(a.stripeConnect.createInvoiceForWorkOrder);

  const [clientEmail, setClientEmail] = useState("");
  const [lineItems, setLineItems] = useState<LineItem[]>([{ ...EMPTY_LINE }]);
  const [notes, setNotes] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ url: string | null } | null>(null);

  const total = lineItems.reduce(
    (sum, item) => sum + item.quantity * item.unitAmountDollars,
    0
  );

  const connectReady =
    connectStatus?.status === "active" && connectStatus?.chargesEnabled;

  function addLine() {
    setLineItems((prev) => [...prev, { ...EMPTY_LINE }]);
  }

  function removeLine(i: number) {
    setLineItems((prev) => prev.filter((_, idx) => idx !== i));
  }

  function updateLine(i: number, field: keyof LineItem, value: string | number) {
    setLineItems((prev) =>
      prev.map((item, idx) => (idx === i ? { ...item, [field]: value } : item))
    );
  }

  async function handleSend() {
    if (!clientEmail.trim()) { setError("Client email is required"); return; }
    if (lineItems.some((l) => !l.description.trim() || l.quantity < 1 || l.unitAmountDollars <= 0)) {
      setError("All line items need a description, quantity ≥ 1, and amount > 0");
      return;
    }
    setSending(true);
    setError(null);
    try {
      const result = await createInvoice({
        workOrderId,
        clientEmail: clientEmail.trim(),
        lineItems: lineItems.map((l) => ({
          description: l.description.trim(),
          quantity: l.quantity,
          unitAmountCents: Math.round(l.unitAmountDollars * 100),
        })),
        notes: notes.trim() || undefined,
      });
      setSuccess({ url: result.hostedInvoiceUrl ?? null });
    } catch (e: any) {
      setError(e.message ?? "Failed to send invoice");
    } finally {
      setSending(false);
    }
  }

  if (connectStatus === undefined || workOrder === undefined) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="w-8 h-8 border-2 border-captain-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!connectReady) {
    return (
      <div className="p-6 max-w-2xl mx-auto space-y-6">
        <div>
          <Link
            href={`/my-work-orders`}
            className="text-sm text-captain-400 hover:text-captain-300 transition-colors"
          >
            ← Back to work orders
          </Link>
          <h1 className="font-heading text-2xl font-bold text-white mt-3 mb-1">
            Send Invoice
          </h1>
          <p className="text-gray-400 text-sm">
            Set up your Stripe account to send invoices to clients.
          </p>
        </div>
        <MechanicConnectOnboarding />
      </div>
    );
  }

  if (success) {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <GlassCard className="p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-green-500/15 border border-green-500/20 flex items-center justify-center mx-auto mb-4">
            <Send className="w-6 h-6 text-green-400" />
          </div>
          <h2 className="font-heading text-xl font-bold text-white mb-2">Invoice Sent!</h2>
          <p className="text-gray-400 text-sm mb-6">
            The invoice has been sent to <strong className="text-white">{clientEmail}</strong>.
            They'll receive an email with a link to pay online.
          </p>
          <div className="flex flex-col gap-2">
            {success.url && (
              <a href={success.url} target="_blank" rel="noopener noreferrer">
                <GlassButton variant="primary" className="w-full">
                  View Invoice
                </GlassButton>
              </a>
            )}
            <GlassButton
              variant="secondary"
              className="w-full"
              onClick={() => router.push("/my-work-orders")}
            >
              Back to Work Orders
            </GlassButton>
          </div>
        </GlassCard>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      <div>
        <Link
          href={`/my-work-orders`}
          className="text-sm text-captain-400 hover:text-captain-300 transition-colors"
        >
          ← Back to work orders
        </Link>
        <h1 className="font-heading text-2xl font-bold text-white mt-3 mb-1">
          Create Invoice
        </h1>
        {workOrder && (
          <p className="text-gray-400 text-sm">
            Work order: {workOrder.description?.slice(0, 60) ?? workOrderId}
          </p>
        )}
      </div>

      {existingInvoices && existingInvoices.length > 0 && (
        <div className="flex items-center gap-2 bg-yellow-500/10 border border-yellow-500/20 rounded-xl px-4 py-3">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0" />
          <p className="text-xs text-yellow-300">
            {existingInvoices.length} invoice{existingInvoices.length > 1 ? "s" : ""} already
            sent for this work order. You can send another if needed.
          </p>
        </div>
      )}

      {/* Client email */}
      <GlassCard className="p-5 space-y-4">
        <h2 className="font-heading text-sm font-semibold text-gray-300 uppercase tracking-wide">
          Bill To
        </h2>
        <GlassInput
          label="Client Email"
          type="email"
          value={clientEmail}
          onChange={(e) => setClientEmail(e.target.value)}
          placeholder="client@example.com"
        />
      </GlassCard>

      {/* Line items */}
      <GlassCard className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-sm font-semibold text-gray-300 uppercase tracking-wide">
            Line Items
          </h2>
          <GlassButton variant="secondary" onClick={addLine} className="text-xs flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> Add Item
          </GlassButton>
        </div>

        {lineItems.map((item, i) => (
          <div key={i} className="grid grid-cols-[1fr_auto_auto_auto] gap-3 items-end">
            <div>
              <label className="text-xs text-gray-500 mb-1 block">Description</label>
              <input
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-captain-500/50"
                value={item.description}
                onChange={(e) => updateLine(i, "description", e.target.value)}
                placeholder="Labor, parts, etc."
              />
            </div>
            <div className="w-20">
              <label className="text-xs text-gray-500 mb-1 block">Qty</label>
              <input
                type="number"
                min={1}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-captain-500/50"
                value={item.quantity}
                onChange={(e) => updateLine(i, "quantity", Number(e.target.value))}
              />
            </div>
            <div className="w-28">
              <label className="text-xs text-gray-500 mb-1 block">Unit $</label>
              <input
                type="number"
                min={0}
                step={0.01}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-captain-500/50"
                value={item.unitAmountDollars}
                onChange={(e) => updateLine(i, "unitAmountDollars", Number(e.target.value))}
              />
            </div>
            <button
              onClick={() => removeLine(i)}
              disabled={lineItems.length === 1}
              className="p-2 rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-500/10 disabled:opacity-30 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}

        <div className="flex justify-end pt-2 border-t border-white/5">
          <div className="text-right">
            <p className="text-xs text-gray-500 mb-0.5">Total</p>
            <p className="font-heading text-xl font-bold text-white">
              ${total.toFixed(2)}
            </p>
          </div>
        </div>
      </GlassCard>

      {/* Notes */}
      <GlassCard className="p-5">
        <label className="text-xs text-gray-500 mb-2 block font-medium uppercase tracking-wide">
          Notes / Footer (optional)
        </label>
        <textarea
          className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-captain-500/50 resize-none"
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Thank you for your business!"
        />
      </GlassCard>

      {error && (
        <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
          <p className="text-sm text-red-300">{error}</p>
        </div>
      )}

      <GlassButton
        variant="primary"
        className="w-full flex items-center justify-center gap-2"
        onClick={handleSend}
        disabled={sending}
      >
        {sending ? (
          <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
        ) : (
          <Send className="w-4 h-4" />
        )}
        {sending ? "Sending Invoice…" : `Send Invoice — $${total.toFixed(2)}`}
      </GlassButton>
    </div>
  );
}
