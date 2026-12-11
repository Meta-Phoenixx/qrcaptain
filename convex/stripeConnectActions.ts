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

    const invoice = await stripe.invoices.create(
      {
        customer: customerId,
        collection_method: "send_invoice",
        days_until_due: dueDateTimestamp ? undefined : 30,
        due_date: dueDateTimestamp,
        footer: notes,
        metadata: { convexWorkOrderId: workOrderId, convexMechanicId: userId },
      },
      { stripeAccount: accountId }
    );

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

    const finalized = await stripe.invoices.finalizeInvoice(invoice.id, {
      stripeAccount: accountId,
    });
    await stripe.invoices.sendInvoice(finalized.id, {
      stripeAccount: accountId,
    });

    const sent = await stripe.invoices.retrieve(finalized.id, {
      stripeAccount: accountId,
    });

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
