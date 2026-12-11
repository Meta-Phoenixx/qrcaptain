import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";

declare const process: { env: Record<string, string | undefined> };

async function verifyStripeSignature(body: string, sigHeader: string, secret: string): Promise<boolean> {
  const parts = sigHeader.split(",");
  let timestamp = "";
  const signatures: string[] = [];
  for (const part of parts) {
    if (part.startsWith("t=")) timestamp = part.slice(2);
    if (part.startsWith("v1=")) signatures.push(part.slice(3));
  }
  if (!timestamp || signatures.length === 0) return false;
  const payload = `${timestamp}.${body}`;
  const keyData = new TextEncoder().encode(secret);
  const key = await crypto.subtle.importKey("raw", keyData, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)));
  const expected = Array.from(sig).map(b => b.toString(16).padStart(2, "0")).join("");
  return signatures.some(s => s === expected);
}

export const stripeWebhook = httpAction(async (ctx, request) => {
  const body = await request.text();
  const sig = request.headers.get("stripe-signature");

  if (!sig) {
    return new Response("Missing stripe-signature header", { status: 400 });
  }

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return new Response("STRIPE_WEBHOOK_SECRET is not set", { status: 500 });
  }

  const valid = await verifyStripeSignature(body, sig, webhookSecret);
  if (!valid) {
    return new Response("Webhook signature verification failed", { status: 400 });
  }

  let event: { id: string; type: string; data: { object: unknown } };
  try {
    event = JSON.parse(body);
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  // Idempotency check — skip if already processed
  const alreadyProcessed = await ctx.runQuery(internal.stripeWebhookInternal.eventExists, {
    stripeEventId: event.id,
  });
  if (alreadyProcessed) {
    return new Response("Already processed", { status: 200 });
  }

  // Route by event type
  try {
    switch (event.type) {
      case "checkout.session.completed":
        await ctx.runMutation(internal.stripeWebhookInternal.handleCheckoutCompleted, {
          eventId: event.id,
          session: JSON.stringify(event.data.object),
        });
        break;

      case "customer.subscription.updated":
        await ctx.runMutation(internal.stripeWebhookInternal.handleSubscriptionUpdated, {
          eventId: event.id,
          subscription: JSON.stringify(event.data.object),
        });
        break;

      case "customer.subscription.deleted":
        await ctx.runMutation(internal.stripeWebhookInternal.handleSubscriptionDeleted, {
          eventId: event.id,
          subscription: JSON.stringify(event.data.object),
        });
        break;

      case "invoice.payment_succeeded":
        await ctx.runMutation(internal.stripeWebhookInternal.handleInvoicePaymentSucceeded, {
          eventId: event.id,
          invoice: JSON.stringify(event.data.object),
        });
        break;

      case "invoice.payment_failed":
        await ctx.runMutation(internal.stripeWebhookInternal.handleInvoicePaymentFailed, {
          eventId: event.id,
          invoice: JSON.stringify(event.data.object),
        });
        break;

      // Connect account events
      case "account.updated":
        await ctx.runMutation(internal.stripeWebhookInternal.handleAccountUpdated, {
          eventId: event.id,
          account: JSON.stringify(event.data.object),
        });
        break;

      // Mechanic invoice events (Connect)
      case "invoice.created":
      case "invoice.sent":
      case "invoice.paid":
      case "invoice.voided":
        await ctx.runMutation(internal.stripeWebhookInternal.handleMechanicInvoiceEvent, {
          eventId: event.id,
          eventType: event.type,
          invoice: JSON.stringify(event.data.object),
        });
        break;

      default:
        // Unknown event type — record and move on
        await ctx.runMutation(internal.stripeWebhookInternal.recordEvent, {
          stripeEventId: event.id,
          type: event.type,
        });
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    console.error(`Stripe webhook handler failed for ${event.type}:`, msg);
    return new Response(`Handler error: ${msg}`, { status: 500 });
  }

  return new Response("OK", { status: 200 });
});

export const stripeConnectWebhook = httpAction(async (ctx, request) => {
  const body = await request.text();
  const sig = request.headers.get("stripe-signature");

  if (!sig) {
    return new Response("Missing stripe-signature header", { status: 400 });
  }

  const webhookSecret = process.env.STRIPE_CONNECT_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return new Response("STRIPE_CONNECT_WEBHOOK_SECRET is not set", { status: 500 });
  }

  const valid = await verifyStripeSignature(body, sig, webhookSecret);
  if (!valid) {
    return new Response("Connect webhook signature verification failed", { status: 400 });
  }

  let event: { id: string; type: string; data: { object: unknown } };
  try {
    event = JSON.parse(body);
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  const alreadyProcessed = await ctx.runQuery(internal.stripeWebhookInternal.eventExists, {
    stripeEventId: event.id,
  });
  if (alreadyProcessed) {
    return new Response("Already processed", { status: 200 });
  }

  try {
    switch (event.type) {
      case "account.updated":
        await ctx.runMutation(internal.stripeWebhookInternal.handleAccountUpdated, {
          eventId: event.id,
          account: JSON.stringify(event.data.object),
        });
        break;
      case "invoice.created":
      case "invoice.sent":
      case "invoice.paid":
      case "invoice.voided":
        await ctx.runMutation(internal.stripeWebhookInternal.handleMechanicInvoiceEvent, {
          eventId: event.id,
          eventType: event.type,
          invoice: JSON.stringify(event.data.object),
        });
        break;
      default:
        await ctx.runMutation(internal.stripeWebhookInternal.recordEvent, {
          stripeEventId: event.id,
          type: event.type,
        });
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    console.error(`Stripe Connect webhook handler failed for ${event.type}:`, msg);
    return new Response(`Handler error: ${msg}`, { status: 500 });
  }

  return new Response("OK", { status: 200 });
});
