// @ts-nocheck
"use node";
import { v } from "convex/values";
import { action } from "./_generated/server";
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
