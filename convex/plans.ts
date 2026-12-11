import { v } from "convex/values";
import { mutation, query, action } from "./_generated/server";
import { requireAdmin, getAuthenticatedUser } from "./lib/auth";
import { logAudit } from "./lib/audit";
import type { AuditAction } from "./lib/audit";
import { api } from "./_generated/api";

declare const process: { env: Record<string, string | undefined> };

function getStripe() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  let Stripe: any;
  try { Stripe = require("stripe"); } catch { throw new Error("stripe package not available"); }
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  return new Stripe(key, { apiVersion: "2024-11-20.acacia" });
}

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
      actorId: actor._id,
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
      actorId: actor._id,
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
      actorId: actor._id,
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
      actorId: actor._id,
      targetId: args.planId,
      targetType: "plans",
      metadata: JSON.stringify({ reassignedTo: args.reassignToId, affectedSubs: subs.length }),
    });
  },
});

// ─── Actions (call Stripe, then write back to Convex) ────────────────────────

export const createPlan = action({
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
  },
  handler: async (ctx, args) => {
    const stripe = getStripe();

    const product = await stripe.products.create({
      name: args.name,
      description: args.description,
      metadata: { qrcaptain: "true" },
    });

    const [monthlyPrice, annualPrice] = await Promise.all([
      stripe.prices.create({
        product: product.id,
        currency: "usd",
        unit_amount: args.pricing.monthly,
        recurring: { interval: "month" },
        metadata: { interval: "monthly" },
      }),
      stripe.prices.create({
        product: product.id,
        currency: "usd",
        unit_amount: args.pricing.annual,
        recurring: { interval: "year" },
        metadata: { interval: "annual" },
      }),
    ]);

    const planId = await ctx.runMutation(api.plans.savePlanRecord, {
      ...args,
      stripeProductId: product.id,
      stripeMonthlyPriceId: monthlyPrice.id,
      stripeAnnualPriceId: annualPrice.id,
    });

    return planId;
  },
});

export const updatePlan = action({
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
  },
  handler: async (ctx, args) => {
    const stripe = getStripe();
    const { planId, pricing, name, description, ...rest } = args;

    const plan = await ctx.runQuery(api.plans.getPlan, { planId });
    if (!plan) throw new Error("Plan not found");

    // Sync name/description to Stripe product
    if ((name || description) && plan.stripeProductId) {
      await stripe.products.update(plan.stripeProductId, {
        ...(name && { name }),
        ...(description && { description }),
      });
    }

    const pricePatch: { stripeMonthlyPriceId?: string; stripeAnnualPriceId?: string } = {};

    // If pricing changed, create new Stripe Prices and archive old ones
    if (pricing && plan.stripeProductId) {
      if (pricing.monthly !== plan.pricing.monthly) {
        const newMonthly = await stripe.prices.create({
          product: plan.stripeProductId,
          currency: "usd",
          unit_amount: pricing.monthly,
          recurring: { interval: "month" },
          metadata: { interval: "monthly" },
        });
        if (plan.stripeMonthlyPriceId) {
          await stripe.prices.update(plan.stripeMonthlyPriceId, { active: false });
        }
        pricePatch.stripeMonthlyPriceId = newMonthly.id;
      }

      if (pricing.annual !== plan.pricing.annual) {
        const newAnnual = await stripe.prices.create({
          product: plan.stripeProductId,
          currency: "usd",
          unit_amount: pricing.annual,
          recurring: { interval: "year" },
          metadata: { interval: "annual" },
        });
        if (plan.stripeAnnualPriceId) {
          await stripe.prices.update(plan.stripeAnnualPriceId, { active: false });
        }
        pricePatch.stripeAnnualPriceId = newAnnual.id;
      }
    }

    await ctx.runMutation(api.plans.updatePlanRecord, {
      planId,
      ...(name && { name }),
      ...(description && { description }),
      ...(pricing && { pricing }),
      ...rest,
      ...pricePatch,
    });
  },
});

export const archivePlanInStripe = action({
  args: { planId: v.id("plans") },
  handler: async (ctx, args) => {
    const stripe = getStripe();
    const plan = await ctx.runQuery(api.plans.getPlan, { planId: args.planId });
    if (!plan) throw new Error("Plan not found");
    if (plan.stripeProductId) {
      await stripe.products.update(plan.stripeProductId, { active: false });
    }
  },
});
