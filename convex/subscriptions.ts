import { v } from "convex/values";
import { action, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { internal } from "./_generated/api";

function getStripe() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  let Stripe: any;
  try { Stripe = require("stripe"); } catch { throw new Error("stripe package not available"); }
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY not configured");
  return new Stripe(key, { apiVersion: "2024-11-20.acacia" });
}

// ─── Queries ─────────────────────────────────────────────────────────────────

export const mySubscription = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const sub = await ctx.db
      .query("subscriptions")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .first();
    if (!sub) return null;
    const plan = await ctx.db.get(sub.planId);
    return { ...sub, plan };
  },
});

export const getSubscription = internalQuery({
  args: { stripeSubscriptionId: v.string() },
  handler: async (ctx, { stripeSubscriptionId }) => {
    return ctx.db
      .query("subscriptions")
      .withIndex("by_stripe_subscription", (q) =>
        q.eq("stripeSubscriptionId", stripeSubscriptionId)
      )
      .first();
  },
});

export const getSubscriptionByUser = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    return ctx.db
      .query("subscriptions")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .first();
  },
});

// ─── Mutations ────────────────────────────────────────────────────────────────

export const upsertSubscription = internalMutation({
  args: {
    userId: v.id("users"),
    planId: v.id("plans"),
    status: v.union(
      v.literal("active"),
      v.literal("trialing"),
      v.literal("past_due"),
      v.literal("cancelled"),
      v.literal("incomplete")
    ),
    interval: v.union(v.literal("monthly"), v.literal("annual")),
    stripeCustomerId: v.string(),
    stripeSubscriptionId: v.string(),
    currentPeriodStart: v.number(),
    currentPeriodEnd: v.number(),
    cancelAtPeriodEnd: v.boolean(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("subscriptions")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .first();
    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, { ...args, updatedAt: now });
      return existing._id;
    }
    return ctx.db.insert("subscriptions", { ...args, createdAt: now, updatedAt: now });
  },
});

export const updateSubscriptionStatus = internalMutation({
  args: {
    stripeSubscriptionId: v.string(),
    status: v.union(
      v.literal("active"),
      v.literal("trialing"),
      v.literal("past_due"),
      v.literal("cancelled"),
      v.literal("incomplete")
    ),
    currentPeriodStart: v.optional(v.number()),
    currentPeriodEnd: v.optional(v.number()),
    cancelAtPeriodEnd: v.optional(v.boolean()),
  },
  handler: async (ctx, { stripeSubscriptionId, status, ...rest }) => {
    const sub = await ctx.db
      .query("subscriptions")
      .withIndex("by_stripe_subscription", (q) =>
        q.eq("stripeSubscriptionId", stripeSubscriptionId)
      )
      .first();
    if (!sub) return;
    const patch: Record<string, unknown> = { status, updatedAt: Date.now() };
    if (rest.currentPeriodStart !== undefined) patch.currentPeriodStart = rest.currentPeriodStart;
    if (rest.currentPeriodEnd !== undefined) patch.currentPeriodEnd = rest.currentPeriodEnd;
    if (rest.cancelAtPeriodEnd !== undefined) patch.cancelAtPeriodEnd = rest.cancelAtPeriodEnd;
    await ctx.db.patch(sub._id, patch);
  },
});

// ─── Actions (call Stripe) ────────────────────────────────────────────────────

export const createCheckoutSession = action({
  args: {
    planId: v.id("plans"),
    interval: v.union(v.literal("monthly"), v.literal("annual")),
    successUrl: v.string(),
    cancelUrl: v.string(),
  },
  handler: async (ctx, { planId, interval, successUrl, cancelUrl }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const plan = await ctx.runQuery(internal.plans.getPlan, { planId });
    if (!plan) throw new Error("Plan not found");

    const priceId =
      interval === "annual" ? plan.stripeAnnualPriceId : plan.stripeMonthlyPriceId;
    if (!priceId)
      throw new Error("Plan not synced to Stripe yet — ask an admin to save the plan.");

    const user = await ctx.runQuery(internal.users.getUserById, { userId });
    if (!user) throw new Error("User not found");

    const stripe = getStripe();

    // Reuse existing customer or create
    let customerId: string | undefined;
    const existingSub = await ctx.runQuery(internal.subscriptions.getSubscriptionByUser, {
      userId,
    });
    if (existingSub?.stripeCustomerId) {
      customerId = existingSub.stripeCustomerId;
    } else {
      const customer = await stripe.customers.create({
        email: user.email,
        name: [user.firstName, user.lastName].filter(Boolean).join(" ") || undefined,
        metadata: { convexUserId: userId },
      });
      customerId = customer.id;
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata: { userId, planId, interval },
      subscription_data: { metadata: { userId, planId, interval } },
    });

    return { url: session.url, sessionId: session.id };
  },
});

export const createBillingPortalSession = action({
  args: { returnUrl: v.string() },
  handler: async (ctx, { returnUrl }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const sub = await ctx.runQuery(internal.subscriptions.getSubscriptionByUser, { userId });
    if (!sub?.stripeCustomerId)
      throw new Error("No active subscription found");

    const stripe = getStripe();
    const session = await stripe.billingPortal.sessions.create({
      customer: sub.stripeCustomerId,
      return_url: returnUrl,
    });

    return { url: session.url };
  },
});

export const cancelSubscription = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    // Actual cancellation happens via billing portal — this is a cancel-at-period-end flag
    // set by the user. Full cancel goes through Stripe portal.
    return { message: "Use the billing portal to manage your subscription." };
  },
});
