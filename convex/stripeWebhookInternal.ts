import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";

// ─── Idempotency ─────────────────────────────────────────────────────────────

export const eventExists = internalQuery({
  args: { stripeEventId: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("stripeEvents")
      .withIndex("by_event_id", (q) => q.eq("stripeEventId", args.stripeEventId))
      .first();
    return !!existing;
  },
});

export const recordEvent = internalMutation({
  args: { stripeEventId: v.string(), type: v.string() },
  handler: async (ctx, args) => {
    await ctx.db.insert("stripeEvents", {
      stripeEventId: args.stripeEventId,
      type: args.type,
      processedAt: Date.now(),
    });
  },
});

// ─── Subscription handlers ────────────────────────────────────────────────────

export const handleCheckoutCompleted = internalMutation({
  args: { eventId: v.string(), session: v.string() },
  handler: async (ctx, args) => {
    const session = JSON.parse(args.session);
    const userId = session.metadata?.userId;
    const planId = session.metadata?.planId;
    const interval = session.metadata?.interval as "monthly" | "annual";

    if (!userId || !planId || !interval) {
      await ctx.db.insert("stripeEvents", { stripeEventId: args.eventId, type: "checkout.session.completed", processedAt: Date.now() });
      return;
    }

    const existing = await ctx.db
      .query("subscriptions")
      .withIndex("by_user", (q) => q.eq("userId", userId as never))
      .first();

    const now = Date.now();
    const subData = {
      userId: userId as never,
      planId: planId as never,
      status: "active" as const,
      interval,
      stripeCustomerId: session.customer,
      stripeSubscriptionId: session.subscription,
      currentPeriodStart: now,
      currentPeriodEnd: now + (interval === "annual" ? 365 * 86400000 : 30 * 86400000),
      cancelAtPeriodEnd: false,
      updatedAt: now,
    };

    if (existing) {
      await ctx.db.patch(existing._id, subData);
    } else {
      await ctx.db.insert("subscriptions", { ...subData, createdAt: now });
    }

    await ctx.db.insert("stripeEvents", {
      stripeEventId: args.eventId,
      type: "checkout.session.completed",
      processedAt: now,
    });
  },
});

export const handleSubscriptionUpdated = internalMutation({
  args: { eventId: v.string(), subscription: v.string() },
  handler: async (ctx, args) => {
    const sub = JSON.parse(args.subscription);
    const existing = await ctx.db
      .query("subscriptions")
      .withIndex("by_stripe_subscription", (q) => q.eq("stripeSubscriptionId", sub.id))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        status: sub.status,
        currentPeriodStart: sub.current_period_start * 1000,
        currentPeriodEnd: sub.current_period_end * 1000,
        cancelAtPeriodEnd: sub.cancel_at_period_end,
        updatedAt: Date.now(),
      });
    }

    await ctx.db.insert("stripeEvents", {
      stripeEventId: args.eventId,
      type: "customer.subscription.updated",
      processedAt: Date.now(),
    });
  },
});

export const handleSubscriptionDeleted = internalMutation({
  args: { eventId: v.string(), subscription: v.string() },
  handler: async (ctx, args) => {
    const sub = JSON.parse(args.subscription);
    const existing = await ctx.db
      .query("subscriptions")
      .withIndex("by_stripe_subscription", (q) => q.eq("stripeSubscriptionId", sub.id))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        status: "cancelled",
        updatedAt: Date.now(),
      });

      // Notify user
      await ctx.db.insert("notifications", {
        userId: existing.userId,
        type: "subscription_cancelled",
        title: "Subscription Cancelled",
        message: "Your QR Captain subscription has been cancelled. You can resubscribe at any time.",
        isRead: false,
        createdAt: Date.now(),
      });
    }

    await ctx.db.insert("stripeEvents", {
      stripeEventId: args.eventId,
      type: "customer.subscription.deleted",
      processedAt: Date.now(),
    });
  },
});

export const handleInvoicePaymentSucceeded = internalMutation({
  args: { eventId: v.string(), invoice: v.string() },
  handler: async (ctx, args) => {
    const inv = JSON.parse(args.invoice);
    // Platform subscription renewal — sync period dates
    if (inv.subscription) {
      const existing = await ctx.db
        .query("subscriptions")
        .withIndex("by_stripe_subscription", (q) => q.eq("stripeSubscriptionId", inv.subscription))
        .first();
      if (existing) {
        await ctx.db.patch(existing._id, {
          status: "active",
          currentPeriodStart: inv.period_start * 1000,
          currentPeriodEnd: inv.period_end * 1000,
          updatedAt: Date.now(),
        });
      }
    }

    await ctx.db.insert("stripeEvents", {
      stripeEventId: args.eventId,
      type: "invoice.payment_succeeded",
      processedAt: Date.now(),
    });
  },
});

export const handleInvoicePaymentFailed = internalMutation({
  args: { eventId: v.string(), invoice: v.string() },
  handler: async (ctx, args) => {
    const inv = JSON.parse(args.invoice);
    if (inv.subscription) {
      const existing = await ctx.db
        .query("subscriptions")
        .withIndex("by_stripe_subscription", (q) => q.eq("stripeSubscriptionId", inv.subscription))
        .first();
      if (existing) {
        await ctx.db.patch(existing._id, { status: "past_due", updatedAt: Date.now() });
        await ctx.db.insert("notifications", {
          userId: existing.userId,
          type: "subscription_past_due",
          title: "Payment Failed",
          message: "We were unable to process your subscription payment. Please update your payment method.",
          isRead: false,
          createdAt: Date.now(),
        });
      }
    }

    await ctx.db.insert("stripeEvents", {
      stripeEventId: args.eventId,
      type: "invoice.payment_failed",
      processedAt: Date.now(),
    });
  },
});

// ─── Connect account handler ──────────────────────────────────────────────────

export const handleAccountUpdated = internalMutation({
  args: { eventId: v.string(), account: v.string() },
  handler: async (ctx, args) => {
    const account = JSON.parse(args.account);
    // Find mechanic by stripeConnect.accountId
    const allUsers = await ctx.db.query("users").collect();
    const mechanic = allUsers.find((u) => u.stripeConnect?.accountId === account.id);

    if (mechanic) {
      const prevStatus = mechanic.stripeConnect?.status;
      const newStatus = account.charges_enabled ? "active" : account.details_submitted ? "restricted" : "pending";

      await ctx.db.patch(mechanic._id, {
        stripeConnect: {
          accountId: account.id,
          status: newStatus,
          chargesEnabled: account.charges_enabled,
          payoutsEnabled: account.payouts_enabled,
          detailsSubmitted: account.details_submitted,
          connectedAt: mechanic.stripeConnect?.connectedAt ?? Date.now(),
        },
      });

      // Notify mechanic when their account becomes active
      if (prevStatus !== "active" && newStatus === "active") {
        await ctx.db.insert("notifications", {
          userId: mechanic._id,
          type: "stripe_connect_approved",
          title: "Stripe Account Approved",
          message: "Your Stripe account is verified and ready. You can now send invoices to clients.",
          isRead: false,
          createdAt: Date.now(),
        });
      }
    }

    await ctx.db.insert("stripeEvents", {
      stripeEventId: args.eventId,
      type: "account.updated",
      processedAt: Date.now(),
    });
  },
});

// ─── Mechanic invoice mirror handler ─────────────────────────────────────────

export const handleMechanicInvoiceEvent = internalMutation({
  args: { eventId: v.string(), eventType: v.string(), invoice: v.string() },
  handler: async (ctx, args) => {
    const inv = JSON.parse(args.invoice);
    const existing = await ctx.db
      .query("invoices")
      .withIndex("by_stripe_invoice", (q) => q.eq("stripeInvoiceId", inv.id))
      .first();

    const statusMap: Record<string, "draft" | "open" | "paid" | "void" | "uncollectible"> = {
      draft: "draft",
      open: "open",
      paid: "paid",
      void: "void",
      uncollectible: "uncollectible",
    };

    const stripeStatus = statusMap[inv.status] ?? "open";
    const now = Date.now();

    if (existing) {
      await ctx.db.patch(existing._id, {
        stripeStatus,
        amountDue: inv.amount_due ?? existing.amountDue,
        amountPaid: inv.amount_paid ?? existing.amountPaid,
        hostedInvoiceUrl: inv.hosted_invoice_url ?? existing.hostedInvoiceUrl,
        pdfUrl: inv.invoice_pdf ?? existing.pdfUrl,
        updatedAt: now,
      });

      // Notify mechanic when invoice is paid
      if (args.eventType === "invoice.paid") {
        await ctx.db.insert("notifications", {
          userId: existing.mechanicId,
          type: "invoice_paid",
          title: "Invoice Paid",
          message: `Your invoice of $${((inv.amount_paid ?? 0) / 100).toFixed(2)} has been paid.`,
          relatedId: existing._id,
          relatedType: "invoices",
          isRead: false,
          createdAt: now,
        });
      }
    }
    // Note: invoice.created events create the record via the createMechanicInvoice action,
    // not from the webhook — the action writes the record immediately after the Stripe API call.

    await ctx.db.insert("stripeEvents", {
      stripeEventId: args.eventId,
      type: args.eventType,
      processedAt: now,
    });
  },
});
