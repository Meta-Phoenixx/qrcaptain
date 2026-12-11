import { v } from "convex/values";
import { action, internalMutation, query } from "./_generated/server";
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

// ─── Actions (call Stripe) ────────────────────────────────────────────────────

export const createConnectAccount = action({
  args: { returnUrl: v.string(), refreshUrl: v.string() },
  handler: async (ctx, { returnUrl, refreshUrl }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const user = await ctx.runQuery(internal.users.getUserById, { userId });
    if (!user) throw new Error("User not found");
    if (user.role !== "mechanic") throw new Error("Only mechanics can connect Stripe accounts");

    const stripe = getStripe();

    let accountId = user.stripeConnect?.accountId;

    if (!accountId) {
      const account = await stripe.accounts.create({
        type: "express",
        email: user.email,
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
        business_type: "individual",
        metadata: { convexUserId: userId },
      });
      accountId = account.id;

      await ctx.runMutation(internal.stripeConnect.saveConnectAccount, {
        userId,
        accountId,
        status: "pending",
        chargesEnabled: false,
        payoutsEnabled: false,
        detailsSubmitted: false,
      });
    }

    const link = await stripe.accountLinks.create({
      account: accountId,
      return_url: returnUrl,
      refresh_url: refreshUrl,
      type: "account_onboarding",
    });

    return { url: link.url };
  },
});

export const getConnectDashboardLink = action({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const user = await ctx.runQuery(internal.users.getUserById, { userId });
    if (!user?.stripeConnect?.accountId) {
      throw new Error("No connected Stripe account found");
    }

    const stripe = getStripe();
    const link = await stripe.accounts.createLoginLink(
      user.stripeConnect.accountId
    );
    return { url: link.url };
  },
});

export const createInvoiceForWorkOrder = action({
  args: {
    workOrderId: v.id("workOrders"),
    clientEmail: v.string(),
    lineItems: v.array(
      v.object({
        description: v.string(),
        quantity: v.number(),
        unitAmountCents: v.number(),
      })
    ),
    dueDateTimestamp: v.optional(v.number()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { workOrderId, clientEmail, lineItems, dueDateTimestamp, notes }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const user = await ctx.runQuery(internal.users.getUserById, { userId });
    if (!user) throw new Error("User not found");
    if (user.role !== "mechanic") throw new Error("Only mechanics can create invoices");
    if (!user.stripeConnect?.accountId || !user.stripeConnect.chargesEnabled) {
      throw new Error("CONNECT_REQUIRED: Complete Stripe Connect onboarding before sending invoices.");
    }

    const stripe = getStripe();
    const accountId = user.stripeConnect.accountId;

    // Find or create customer on the connected account
    const customers = await stripe.customers.list(
      { email: clientEmail, limit: 1 },
      { stripeAccount: accountId }
    );
    let customerId: string;
    if (customers.data.length > 0) {
      customerId = customers.data[0].id;
    } else {
      const customer = await stripe.customers.create(
        { email: clientEmail },
        { stripeAccount: accountId }
      );
      customerId = customer.id;
    }

    // Create invoice
    const invoice = await stripe.invoices.create(
      {
        customer: customerId,
        collection_method: "send_invoice",
        days_until_due: dueDateTimestamp
          ? undefined
          : 30,
        due_date: dueDateTimestamp,
        footer: notes,
        metadata: { convexWorkOrderId: workOrderId, convexMechanicId: userId },
      },
      { stripeAccount: accountId }
    );

    // Add line items
    for (const item of lineItems) {
      await stripe.invoiceItems.create(
        {
          customer: customerId,
          invoice: invoice.id,
          description: item.description,
          quantity: item.quantity,
          unit_amount: item.unitAmountCents,
          currency: "usd",
        },
        { stripeAccount: accountId }
      );
    }

    // Finalize and send
    const finalized = await stripe.invoices.finalizeInvoice(invoice.id, {
      stripeAccount: accountId,
    });
    await stripe.invoices.sendInvoice(finalized.id, {
      stripeAccount: accountId,
    });

    const sent = await stripe.invoices.retrieve(finalized.id, {
      stripeAccount: accountId,
    });

    // Mirror to Convex
    await ctx.runMutation(internal.stripeConnect.upsertInvoiceMirror, {
      mechanicId: userId,
      clientEmail,
      workOrderId,
      stripeInvoiceId: sent.id,
      stripeStatus: (sent.status ?? "open") as any,
      hostedInvoiceUrl: sent.hosted_invoice_url ?? "",
      pdfUrl: sent.invoice_pdf ?? "",
      amountDue: sent.amount_due,
      amountPaid: sent.amount_paid,
      dueDate: sent.due_date ? sent.due_date * 1000 : undefined,
    });

    return {
      stripeInvoiceId: sent.id,
      hostedInvoiceUrl: sent.hosted_invoice_url,
      pdfUrl: sent.invoice_pdf,
    };
  },
});
