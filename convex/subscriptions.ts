import { v } from "convex/values";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";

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

// Stripe actions (createCheckoutSession, createBillingPortalSession)
// are in convex/subscriptionsActions.ts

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
