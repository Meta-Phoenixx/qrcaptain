import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireAdmin } from "./lib/auth";
import { logAudit } from "./lib/audit";
import type { AuditAction } from "./lib/audit";

// ─── Queries ────────────────────────────────────────────────────────────────

export const listPlans = query({
  args: { includeInactive: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const plans = await ctx.db
      .query("plans")
      .withIndex("by_sort_order")
      .collect();
    if (args.includeInactive) return plans;
    return plans.filter((p) => p.isActive);
  },
});

export const getPlan = query({
  args: { planId: v.id("plans") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.planId);
  },
});

export const getDefaultPlan = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("plans")
      .withIndex("by_default", (q) => q.eq("isDefault", true))
      .first();
  },
});

export const getPlanSubscriberCount = query({
  args: { planId: v.id("plans") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const subs = await ctx.db
      .query("subscriptions")
      .filter((q) =>
        q.and(
          q.eq(q.field("planId"), args.planId),
          q.neq(q.field("status"), "cancelled")
        )
      )
      .collect();
    return subs.length;
  },
});

// ─── Mutations (write to Convex only — Stripe sync happens in actions) ───────

export const savePlanRecord = mutation({
  args: {
    name: v.string(),
    description: v.string(),
    features: v.array(v.string()),
    limits: v.object({
      maxVessels: v.union(v.number(), v.null()),
      maxMechanics: v.union(v.number(), v.null()),
      maxWorkOrders: v.union(v.number(), v.null()),
      qrScansPerMonth: v.union(v.number(), v.null()),
      storageGb: v.union(v.number(), v.null()),
    }),
    pricing: v.object({
      monthly: v.number(),
      annual: v.number(),
    }),
    applicableRoles: v.array(v.string()),
    isActive: v.boolean(),
    isDefault: v.boolean(),
    sortOrder: v.number(),
    stripeProductId: v.optional(v.string()),
    stripeMonthlyPriceId: v.optional(v.string()),
    stripeAnnualPriceId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requireAdmin(ctx);
    const now = Date.now();

    if (args.isDefault) {
      const existing = await ctx.db
        .query("plans")
        .withIndex("by_default", (q) => q.eq("isDefault", true))
        .collect();
      for (const p of existing) {
        await ctx.db.patch(p._id, { isDefault: false });
      }
    }

    const planId = await ctx.db.insert("plans", {
      name: args.name,
      description: args.description,
      features: args.features,
      limits: args.limits,
      pricing: args.pricing,
      applicableRoles: args.applicableRoles,
      isActive: args.isActive,
      isDefault: args.isDefault,
      sortOrder: args.sortOrder,
      stripeProductId: args.stripeProductId,
      stripeMonthlyPriceId: args.stripeMonthlyPriceId,
      stripeAnnualPriceId: args.stripeAnnualPriceId,
      createdAt: now,
      updatedAt: now,
    });

    await logAudit(ctx, {
      action: "plan.created" as AuditAction,
      actorId: actor.userId,
      targetId: planId,
      targetType: "plans",
      after: JSON.stringify(args),
    });

    return planId;
  },
});

export const updatePlanRecord = mutation({
  args: {
    planId: v.id("plans"),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    features: v.optional(v.array(v.string())),
    limits: v.optional(v.object({
      maxVessels: v.union(v.number(), v.null()),
      maxMechanics: v.union(v.number(), v.null()),
      maxWorkOrders: v.union(v.number(), v.null()),
      qrScansPerMonth: v.union(v.number(), v.null()),
      storageGb: v.union(v.number(), v.null()),
    })),
    pricing: v.optional(v.object({
      monthly: v.number(),
      annual: v.number(),
    })),
    applicableRoles: v.optional(v.array(v.string())),
    isActive: v.optional(v.boolean()),
    isDefault: v.optional(v.boolean()),
    sortOrder: v.optional(v.number()),
    stripeMonthlyPriceId: v.optional(v.string()),
    stripeAnnualPriceId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requireAdmin(ctx);
    const { planId, ...fields } = args;
    const plan = await ctx.db.get(planId);
    if (!plan) throw new Error("Plan not found");

    if (fields.isDefault) {
      const existing = await ctx.db
        .query("plans")
        .withIndex("by_default", (q) => q.eq("isDefault", true))
        .collect();
      for (const p of existing) {
        if (p._id !== planId) await ctx.db.patch(p._id, { isDefault: false });
      }
    }

    await ctx.db.patch(planId, { ...fields, updatedAt: Date.now() });

    await logAudit(ctx, {
      action: "plan.updated" as AuditAction,
      actorId: actor.userId,
      targetId: planId,
      targetType: "plans",
      before: JSON.stringify(plan),
      after: JSON.stringify(fields),
    });
  },
});

export const togglePlanActive = mutation({
  args: { planId: v.id("plans") },
  handler: async (ctx, args) => {
    const actor = await requireAdmin(ctx);
    const plan = await ctx.db.get(args.planId);
    if (!plan) throw new Error("Plan not found");
    await ctx.db.patch(args.planId, {
      isActive: !plan.isActive,
      updatedAt: Date.now(),
    });
    await logAudit(ctx, {
      action: "plan.updated" as AuditAction,
      actorId: actor.userId,
      targetId: args.planId,
      targetType: "plans",
      after: JSON.stringify({ isActive: !plan.isActive }),
    });
  },
});

export const updatePlanSortOrders = mutation({
  args: { orders: v.array(v.object({ planId: v.id("plans"), sortOrder: v.number() })) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    for (const { planId, sortOrder } of args.orders) {
      await ctx.db.patch(planId, { sortOrder, updatedAt: Date.now() });
    }
  },
});

export const reassignAndDeletePlan = mutation({
  args: {
    planId: v.id("plans"),
    reassignToId: v.id("plans"),
  },
  handler: async (ctx, args) => {
    const actor = await requireAdmin(ctx);
    if (args.planId === args.reassignToId) throw new Error("Cannot reassign to the same plan");
    const plan = await ctx.db.get(args.planId);
    if (!plan) throw new Error("Plan not found");
    const target = await ctx.db.get(args.reassignToId);
    if (!target) throw new Error("Reassignment target plan not found");

    const subs = await ctx.db
      .query("subscriptions")
      .filter((q) => q.eq(q.field("planId"), args.planId))
      .collect();

    for (const sub of subs) {
      await ctx.db.patch(sub._id, { planId: args.reassignToId, updatedAt: Date.now() });
    }

    await ctx.db.delete(args.planId);

    await logAudit(ctx, {
      action: "plan.deleted" as AuditAction,
      actorId: actor.userId,
      targetId: args.planId,
      targetType: "plans",
      metadata: JSON.stringify({ reassignedTo: args.reassignToId, affectedSubs: subs.length }),
    });
  },
});

// Stripe actions (createPlan, updatePlan, archivePlanInStripe) are in convex/plansActions.ts
