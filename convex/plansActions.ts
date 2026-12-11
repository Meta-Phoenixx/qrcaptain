// @ts-nocheck
"use node";
import { v } from "convex/values";
import { action } from "./_generated/server";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

declare const process: { env: Record<string, string | undefined> };

function getStripe() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  let Stripe: any;
  try { Stripe = require("stripe"); } catch { throw new Error("stripe package not available"); }
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  return new Stripe(key, { apiVersion: "2024-11-20.acacia" });
}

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
  handler: async (ctx, args): Promise<Id<"plans">> => {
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

    const planId = (await ctx.runMutation(api.plans.savePlanRecord, {
      ...args,
      stripeProductId: product.id,
      stripeMonthlyPriceId: monthlyPrice.id,
      stripeAnnualPriceId: annualPrice.id,
    })) as Id<"plans">;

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

    if ((name || description) && plan.stripeProductId) {
      await stripe.products.update(plan.stripeProductId, {
        ...(name && { name }),
        ...(description && { description }),
      });
    }

    const pricePatch: { stripeMonthlyPriceId?: string; stripeAnnualPriceId?: string } = {};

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
