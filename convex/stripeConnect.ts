import { v } from "convex/values";
import { internalMutation, query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";

// ─── Queries ─────────────────────────────────────────────────────────────────

export const myConnectStatus = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const user = await ctx.db.get(userId);
    return user?.stripeConnect ?? null;
  },
});

export const myInvoices = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const user = await ctx.db.get(userId);
    if (!user) return [];

    if (user.role === "mechanic") {
      return ctx.db
        .query("invoices")
        .withIndex("by_mechanic", (q) => q.eq("mechanicId", userId))
        .order("desc")
        .take(50);
    }

    // owners / fleet managers see invoices sent to them
    return ctx.db
      .query("invoices")
      .withIndex("by_client", (q) => q.eq("clientId", userId))
      .order("desc")
      .take(50);
  },
});

export const getInvoicesByWorkOrder = query({
  args: { workOrderId: v.id("workOrders") },
  handler: async (ctx, { workOrderId }) => {
    return ctx.db
      .query("invoices")
      .withIndex("by_work_order", (q) => q.eq("workOrderId", workOrderId))
      .collect();
  },
});

// ─── Internal mutations ───────────────────────────────────────────────────────

export const saveConnectAccount = internalMutation({
  args: {
    userId: v.id("users"),
    accountId: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("active"),
      v.literal("restricted"),
      v.literal("rejected")
    ),
    chargesEnabled: v.boolean(),
    payoutsEnabled: v.boolean(),
    detailsSubmitted: v.boolean(),
  },
  handler: async (ctx, { userId, ...connectData }) => {
    const user = await ctx.db.get(userId);
    if (!user) throw new Error("User not found");
    await ctx.db.patch(userId, {
      stripeConnect: {
        ...connectData,
        connectedAt: user.stripeConnect?.connectedAt ?? Date.now(),
      },
    });
  },
});

export const upsertInvoiceMirror = internalMutation({
  args: {
    mechanicId: v.id("users"),
    clientId: v.optional(v.id("users")),
    clientEmail: v.string(),
    workOrderId: v.optional(v.id("workOrders")),
    stripeInvoiceId: v.string(),
    stripeStatus: v.union(
      v.literal("draft"),
      v.literal("open"),
      v.literal("paid"),
      v.literal("void"),
      v.literal("uncollectible")
    ),
    hostedInvoiceUrl: v.string(),
    pdfUrl: v.string(),
    amountDue: v.number(),
    amountPaid: v.number(),
    dueDate: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("invoices")
      .withIndex("by_stripe_invoice", (q) =>
        q.eq("stripeInvoiceId", args.stripeInvoiceId)
      )
      .first();
    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, { ...args, updatedAt: now });
      return existing._id;
    }
    return ctx.db.insert("invoices", { ...args, createdAt: now, updatedAt: now });
  },
});

// Stripe actions (createConnectAccount, getConnectDashboardLink, createInvoiceForWorkOrder)
// are in convex/stripeConnectActions.ts
