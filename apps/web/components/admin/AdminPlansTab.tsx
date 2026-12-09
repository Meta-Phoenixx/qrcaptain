"use client";

import { useState } from "react";
import { useQuery, useAction, useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import { Id } from "@convex/_generated/dataModel";
import {
  Plus, Pencil, Trash2, ToggleLeft, ToggleRight,
  GripVertical, ChevronDown, ChevronUp, Users, Infinity,
  CheckCircle2, XCircle, AlertTriangle, Loader2,
} from "lucide-react";
import { GlassCard, GlassButton, GlassInput, GlassBadge } from "@/components/ui/glass";
import { useTheme } from "@/components/providers/theme-provider";

interface Plan {
  _id: Id<"plans">;
  name: string;
  description: string;
  features: string[];
  limits: {
    maxVessels: number | null;
    maxMechanics: number | null;
    maxWorkOrders: number | null;
    qrScansPerMonth: number | null;
    storageGb: number | null;
  };
  pricing: { monthly: number; annual: number };
  stripeProductId?: string;
  stripeMonthlyPriceId?: string;
  stripeAnnualPriceId?: string;
  isActive: boolean;
  isDefault: boolean;
  sortOrder: number;
  applicableRoles: string[];
}

const EMPTY_PLAN = {
  name: "",
  description: "",
  features: [""],
  limits: {
    maxVessels: null as number | null,
    maxMechanics: null as number | null,
    maxWorkOrders: null as number | null,
    qrScansPerMonth: null as number | null,
    storageGb: null as number | null,
  },
  pricing: { monthly: 0, annual: 0 },
  applicableRoles: ["owner", "fleet_manager"],
  isActive: true,
  isDefault: false,
  sortOrder: 0,
};

export function AdminPlansTab({ mode }: { mode: string }) {
  const { mode: themeMode } = useTheme();
  const dark = (mode ?? themeMode) === "dark";

  const a = api as any;
  const plans = useQuery(a.plans.listPlans, { includeInactive: true }) ?? [];
  const createPlan = useAction(a.plans.createPlan);
  const updatePlan = useAction(a.plans.updatePlan);
  const toggleActive = useMutation(a.plans.togglePlanActive);
  const updateSortOrders = useMutation(a.plans.updatePlanSortOrders);
  const reassignAndDelete = useMutation(a.plans.reassignAndDeletePlan);

  const [showForm, setShowForm] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [form, setForm] = useState({ ...EMPTY_PLAN });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [deleteConfirm, setDeleteConfirm] = useState<{ plan: Plan; reassignTo: Id<"plans"> | "" } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const sortedPlans = [...plans].sort((a, b) => a.sortOrder - b.sortOrder);

  function openCreate() {
    setEditingPlan(null);
    setForm({ ...EMPTY_PLAN, sortOrder: plans.length });
    setError(null);
    setShowForm(true);
  }

  function openEdit(plan: Plan) {
    setEditingPlan(plan);
    setForm({
      name: plan.name,
      description: plan.description,
      features: plan.features.length ? plan.features : [""],
      limits: { ...plan.limits },
      pricing: { ...plan.pricing },
      applicableRoles: [...plan.applicableRoles],
      isActive: plan.isActive,
      isDefault: plan.isDefault,
      sortOrder: plan.sortOrder,
    });
    setError(null);
    setShowForm(true);
  }

  async function handleSave() {
    if (!form.name.trim()) { setError("Plan name is required"); return; }
    if (form.pricing.monthly < 0 || form.pricing.annual < 0) { setError("Pricing must be 0 or greater"); return; }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...form,
        features: form.features.filter(f => f.trim()),
      };
      if (editingPlan) {
        await updatePlan({ planId: editingPlan._id, ...payload });
      } else {
        await createPlan(payload);
      }
      setShowForm(false);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to save plan");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteConfirm || !deleteConfirm.reassignTo) return;
    setDeleting(true);
    try {
      await reassignAndDelete({
        planId: deleteConfirm.plan._id,
        reassignToId: deleteConfirm.reassignTo as Id<"plans">,
      });
      setDeleteConfirm(null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to delete plan");
    } finally {
      setDeleting(false);
    }
  }

  async function moveUp(plan: Plan, index: number) {
    if (index === 0) return;
    const updated = [...sortedPlans];
    [updated[index - 1], updated[index]] = [updated[index], updated[index - 1]];
    await updateSortOrders(
      { orders: updated.map((p, i) => ({ planId: p._id, sortOrder: i })) }
    );
  }

  async function moveDown(plan: Plan, index: number) {
    if (index === sortedPlans.length - 1) return;
    const updated = [...sortedPlans];
    [updated[index], updated[index + 1]] = [updated[index + 1], updated[index]];
    await updateSortOrders(
      { orders: updated.map((p, i) => ({ planId: p._id, sortOrder: i })) }
    );
  }

  const inputCls = `w-full px-3 py-2 rounded-lg border text-sm ${dark ? "bg-gray-900 border-white/10 text-white placeholder-gray-500" : "bg-white border-gray-200 text-gray-900 placeholder-gray-400"} focus:outline-none focus:ring-2 focus:ring-captain-500`;
  const labelCls = `block text-xs font-medium mb-1 ${dark ? "text-gray-400" : "text-gray-500"}`;

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className={`text-xl font-semibold ${dark ? "text-white" : "text-gray-900"}`}>Plans & Pricing</h2>
          <p className={`text-sm mt-0.5 ${dark ? "text-gray-400" : "text-gray-500"}`}>
            Define subscription tiers. Changes sync to Stripe automatically.
          </p>
        </div>
        <GlassButton onClick={openCreate} className="flex items-center gap-2">
          <Plus className="w-4 h-4" /> New Plan
        </GlassButton>
      </div>

      {/* Stripe not configured warning */}
      {plans.length > 0 && !plans[0].stripeProductId && (
        <div className={`flex items-center gap-3 p-3 rounded-lg border ${dark ? "bg-yellow-500/10 border-yellow-500/20 text-yellow-300" : "bg-yellow-50 border-yellow-200 text-yellow-800"}`}>
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span className="text-sm">Set <code className="font-mono">STRIPE_SECRET_KEY</code> in Convex environment variables to enable Stripe sync.</span>
        </div>
      )}

      {/* Plan cards */}
      {sortedPlans.length === 0 ? (
        <GlassCard className={`p-12 text-center ${dark ? "bg-white/5" : "bg-gray-50"}`}>
          <p className={`text-sm ${dark ? "text-gray-400" : "text-gray-500"}`}>No plans yet. Create your first plan to get started.</p>
        </GlassCard>
      ) : (
        <div className="space-y-3">
          {sortedPlans.map((plan, index) => (
            <PlanCard
              key={plan._id}
              plan={plan as Plan}
              index={index}
              total={sortedPlans.length}
              dark={dark}
              onEdit={() => openEdit(plan as Plan)}
              onToggle={() => toggleActive({ planId: plan._id })}
              onDelete={() => setDeleteConfirm({ plan: plan as Plan, reassignTo: "" })}
              onMoveUp={() => moveUp(plan as Plan, index)}
              onMoveDown={() => moveDown(plan as Plan, index)}
            />
          ))}
        </div>
      )}

      {/* Create / Edit Form Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 backdrop-blur-sm overflow-y-auto py-8 px-4">
          <GlassCard className={`w-full max-w-2xl p-6 space-y-5 ${dark ? "bg-gray-900" : "bg-white"}`}>
            <h3 className={`text-lg font-semibold ${dark ? "text-white" : "text-gray-900"}`}>
              {editingPlan ? "Edit Plan" : "Create Plan"}
            </h3>

            {error && (
              <div className={`flex items-center gap-2 p-3 rounded-lg text-sm ${dark ? "bg-red-500/10 border border-red-500/20 text-red-300" : "bg-red-50 border border-red-200 text-red-700"}`}>
                <XCircle className="w-4 h-4 shrink-0" />{error}
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <label className={labelCls}>Plan Name *</label>
                <input className={inputCls} value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Pro, Starter, Enterprise" />
              </div>

              <div className="col-span-2">
                <label className={labelCls}>Description</label>
                <textarea className={`${inputCls} resize-none h-16`} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Short description shown on the pricing page" />
              </div>

              {/* Pricing */}
              <div>
                <label className={labelCls}>Monthly Price (USD)</label>
                <div className="relative">
                  <span className={`absolute left-3 top-1/2 -translate-y-1/2 text-sm ${dark ? "text-gray-400" : "text-gray-500"}`}>$</span>
                  <input
                    className={`${inputCls} pl-6`}
                    type="number"
                    min="0"
                    step="0.01"
                    value={(form.pricing.monthly / 100).toFixed(2)}
                    onChange={e => setForm(f => ({ ...f, pricing: { ...f.pricing, monthly: Math.round(parseFloat(e.target.value || "0") * 100) } }))}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Annual Price (USD)</label>
                <div className="relative">
                  <span className={`absolute left-3 top-1/2 -translate-y-1/2 text-sm ${dark ? "text-gray-400" : "text-gray-500"}`}>$</span>
                  <input
                    className={`${inputCls} pl-6`}
                    type="number"
                    min="0"
                    step="0.01"
                    value={(form.pricing.annual / 100).toFixed(2)}
                    onChange={e => setForm(f => ({ ...f, pricing: { ...f.pricing, annual: Math.round(parseFloat(e.target.value || "0") * 100) } }))}
                  />
                </div>
              </div>
            </div>

            {/* Features */}
            <div>
              <label className={labelCls}>Features (bullet points on pricing page)</label>
              <div className="space-y-2">
                {form.features.map((feat, i) => (
                  <div key={i} className="flex gap-2">
                    <input
                      className={inputCls}
                      value={feat}
                      onChange={e => {
                        const updated = [...form.features];
                        updated[i] = e.target.value;
                        setForm(f => ({ ...f, features: updated }));
                      }}
                      placeholder={`Feature ${i + 1}`}
                    />
                    <button
                      onClick={() => setForm(f => ({ ...f, features: f.features.filter((_, j) => j !== i) }))}
                      className={`p-2 rounded-lg transition-colors ${dark ? "text-gray-400 hover:text-red-400 hover:bg-red-500/10" : "text-gray-400 hover:text-red-600 hover:bg-red-50"}`}
                    >
                      <XCircle className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                <button
                  onClick={() => setForm(f => ({ ...f, features: [...f.features, ""] }))}
                  className={`text-sm flex items-center gap-1 ${dark ? "text-captain-400 hover:text-captain-300" : "text-captain-600 hover:text-captain-700"}`}
                >
                  <Plus className="w-3 h-3" /> Add feature
                </button>
              </div>
            </div>

            {/* Limits */}
            <div>
              <label className={labelCls}>Limits <span className={`font-normal ${dark ? "text-gray-500" : "text-gray-400"}`}>(leave blank for unlimited)</span></label>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { key: "maxVessels", label: "Max Vessels" },
                  { key: "maxMechanics", label: "Max Mechanics" },
                  { key: "maxWorkOrders", label: "Max Work Orders" },
                  { key: "qrScansPerMonth", label: "QR Scans / Month" },
                  { key: "storageGb", label: "Storage (GB)" },
                ].map(({ key, label }) => (
                  <div key={key}>
                    <label className={`${labelCls} text-xs`}>{label}</label>
                    <input
                      className={inputCls}
                      type="number"
                      min="0"
                      value={form.limits[key as keyof typeof form.limits] ?? ""}
                      onChange={e => setForm(f => ({
                        ...f,
                        limits: {
                          ...f.limits,
                          [key]: e.target.value === "" ? null : parseInt(e.target.value),
                        },
                      }))}
                      placeholder="Unlimited"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Applicable roles */}
            <div>
              <label className={labelCls}>Applicable Roles</label>
              <div className="flex flex-wrap gap-2">
                {["owner", "fleet_manager", "mechanic"].map(role => {
                  const active = form.applicableRoles.includes(role);
                  return (
                    <button
                      key={role}
                      onClick={() => setForm(f => ({
                        ...f,
                        applicableRoles: active
                          ? f.applicableRoles.filter(r => r !== role)
                          : [...f.applicableRoles, role],
                      }))}
                      className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                        active
                          ? dark ? "bg-captain-500/20 border-captain-500/40 text-captain-300" : "bg-captain-100 border-captain-300 text-captain-700"
                          : dark ? "bg-white/5 border-white/10 text-gray-400" : "bg-gray-50 border-gray-200 text-gray-500"
                      }`}
                    >
                      {role.replace("_", " ")}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Flags */}
            <div className="flex gap-6">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={e => setForm(f => ({ ...f, isActive: e.target.checked }))}
                  className="rounded"
                />
                <span className={`text-sm ${dark ? "text-gray-300" : "text-gray-700"}`}>Active (visible on pricing page)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isDefault}
                  onChange={e => setForm(f => ({ ...f, isDefault: e.target.checked }))}
                  className="rounded"
                />
                <span className={`text-sm ${dark ? "text-gray-300" : "text-gray-700"}`}>Default (assigned to new users)</span>
              </label>
            </div>

            {/* Actions */}
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setShowForm(false)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${dark ? "text-gray-400 hover:text-white hover:bg-white/10" : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"}`}
              >
                Cancel
              </button>
              <GlassButton onClick={handleSave} disabled={saving} className="flex items-center gap-2">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                {editingPlan ? "Save Changes" : "Create Plan"}
              </GlassButton>
            </div>
          </GlassCard>
        </div>
      )}

      {/* Delete confirmation modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
          <GlassCard className={`w-full max-w-md p-6 space-y-4 ${dark ? "bg-gray-900" : "bg-white"}`}>
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${dark ? "bg-red-500/20" : "bg-red-100"}`}>
                <Trash2 className="w-5 h-5 text-red-500" />
              </div>
              <div>
                <h3 className={`font-semibold ${dark ? "text-white" : "text-gray-900"}`}>Delete Plan</h3>
                <p className={`text-sm ${dark ? "text-gray-400" : "text-gray-500"}`}>
                  Reassign all subscribers before deleting "{deleteConfirm.plan.name}".
                </p>
              </div>
            </div>

            <div>
              <label className={labelCls}>Reassign subscribers to *</label>
              <select
                className={inputCls}
                value={deleteConfirm.reassignTo}
                onChange={e => setDeleteConfirm(d => d ? { ...d, reassignTo: e.target.value as Id<"plans"> } : null)}
              >
                <option value="">Select a plan...</option>
                {plans.filter((p: Plan) => p._id !== deleteConfirm.plan._id).map((p: Plan) => (
                  <option key={p._id} value={p._id}>{p.name}</option>
                ))}
              </select>
            </div>

            <div className="flex justify-end gap-3">
              <button
                onClick={() => setDeleteConfirm(null)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${dark ? "text-gray-400 hover:text-white hover:bg-white/10" : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"}`}
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={!deleteConfirm.reassignTo || deleting}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-red-500 text-white hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
              >
                {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
                Delete Plan
              </button>
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
}

function PlanCard({
  plan, index, total, dark, onEdit, onToggle, onDelete, onMoveUp, onMoveDown,
}: {
  plan: Plan; index: number; total: number; dark: boolean;
  onEdit: () => void; onToggle: () => void; onDelete: () => void;
  onMoveUp: () => void; onMoveDown: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <GlassCard className={`${dark ? "bg-white/5 border-white/10" : "bg-white border-gray-200"} border rounded-xl overflow-hidden`}>
      <div className="flex items-center gap-3 p-4">
        {/* Sort handles */}
        <div className="flex flex-col gap-0.5">
          <button onClick={onMoveUp} disabled={index === 0} className={`p-0.5 rounded transition-colors ${dark ? "text-gray-600 hover:text-gray-300 disabled:opacity-20" : "text-gray-300 hover:text-gray-600 disabled:opacity-20"}`}>
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
          <GripVertical className={`w-3.5 h-3.5 ${dark ? "text-gray-600" : "text-gray-300"}`} />
          <button onClick={onMoveDown} disabled={index === total - 1} className={`p-0.5 rounded transition-colors ${dark ? "text-gray-600 hover:text-gray-300 disabled:opacity-20" : "text-gray-300 hover:text-gray-600 disabled:opacity-20"}`}>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Name + badges */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`font-semibold ${dark ? "text-white" : "text-gray-900"}`}>{plan.name}</span>
            {plan.isDefault && <GlassBadge color="blue">Default</GlassBadge>}
            {!plan.isActive && <GlassBadge color="yellow">Inactive</GlassBadge>}
            {plan.stripeProductId && <GlassBadge color="green">Stripe Synced</GlassBadge>}
          </div>
          <p className={`text-sm truncate mt-0.5 ${dark ? "text-gray-400" : "text-gray-500"}`}>{plan.description}</p>
        </div>

        {/* Pricing */}
        <div className="text-right hidden sm:block">
          <div className={`font-semibold ${dark ? "text-white" : "text-gray-900"}`}>
            ${(plan.pricing.monthly / 100).toFixed(0)}<span className={`text-xs font-normal ${dark ? "text-gray-400" : "text-gray-500"}`}>/mo</span>
          </div>
          <div className={`text-xs ${dark ? "text-gray-500" : "text-gray-400"}`}>
            ${(plan.pricing.annual / 100).toFixed(0)}/yr
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1">
          <button onClick={() => setExpanded(e => !e)} className={`p-2 rounded-lg transition-colors ${dark ? "text-gray-400 hover:text-white hover:bg-white/10" : "text-gray-400 hover:text-gray-900 hover:bg-gray-100"}`}>
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          <button onClick={onEdit} className={`p-2 rounded-lg transition-colors ${dark ? "text-gray-400 hover:text-white hover:bg-white/10" : "text-gray-400 hover:text-gray-900 hover:bg-gray-100"}`}>
            <Pencil className="w-4 h-4" />
          </button>
          <button onClick={onToggle} className={`p-2 rounded-lg transition-colors ${dark ? "text-gray-400 hover:text-white hover:bg-white/10" : "text-gray-400 hover:text-gray-900 hover:bg-gray-100"}`}>
            {plan.isActive ? <ToggleRight className="w-4 h-4 text-green-500" /> : <ToggleLeft className="w-4 h-4" />}
          </button>
          <button onClick={onDelete} className={`p-2 rounded-lg transition-colors ${dark ? "text-gray-400 hover:text-red-400 hover:bg-red-500/10" : "text-gray-400 hover:text-red-600 hover:bg-red-50"}`}>
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {expanded && (
        <div className={`px-4 pb-4 pt-0 border-t ${dark ? "border-white/5" : "border-gray-100"}`}>
          <div className="grid grid-cols-2 gap-4 mt-3">
            {/* Features */}
            <div>
              <p className={`text-xs font-medium mb-1.5 ${dark ? "text-gray-400" : "text-gray-500"}`}>Features</p>
              <ul className="space-y-1">
                {plan.features.map((f, i) => (
                  <li key={i} className={`flex items-center gap-1.5 text-sm ${dark ? "text-gray-300" : "text-gray-700"}`}>
                    <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />{f}
                  </li>
                ))}
                {plan.features.length === 0 && <li className={`text-sm ${dark ? "text-gray-500" : "text-gray-400"}`}>No features listed</li>}
              </ul>
            </div>
            {/* Limits */}
            <div>
              <p className={`text-xs font-medium mb-1.5 ${dark ? "text-gray-400" : "text-gray-500"}`}>Limits</p>
              <ul className="space-y-1">
                {[
                  { key: "maxVessels", label: "Vessels" },
                  { key: "maxMechanics", label: "Mechanics" },
                  { key: "maxWorkOrders", label: "Work Orders" },
                  { key: "qrScansPerMonth", label: "QR Scans/mo" },
                  { key: "storageGb", label: "Storage" },
                ].map(({ key, label }) => {
                  const val = plan.limits[key as keyof typeof plan.limits];
                  return (
                    <li key={key} className={`flex items-center justify-between text-sm ${dark ? "text-gray-300" : "text-gray-700"}`}>
                      <span>{label}</span>
                      <span className={`flex items-center gap-1 ${dark ? "text-gray-400" : "text-gray-500"}`}>
                        {val === null ? <Infinity className="w-3.5 h-3.5" /> : val}
                        {key === "storageGb" && val !== null && " GB"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
          {/* Stripe IDs */}
          {plan.stripeProductId && (
            <div className={`mt-3 p-2 rounded-lg text-xs font-mono ${dark ? "bg-white/5 text-gray-500" : "bg-gray-50 text-gray-400"}`}>
              <div>Product: {plan.stripeProductId}</div>
              {plan.stripeMonthlyPriceId && <div>Monthly: {plan.stripeMonthlyPriceId}</div>}
              {plan.stripeAnnualPriceId && <div>Annual: {plan.stripeAnnualPriceId}</div>}
            </div>
          )}
        </div>
      )}
    </GlassCard>
  );
}
