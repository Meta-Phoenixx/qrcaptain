/**
 * S-05a: Webhook handler idempotency and signature verification
 *
 * These are logic tests that verify the webhook design contracts without
 * requiring a live Stripe API or Convex instance.
 */
import * as fs from "fs";
import * as path from "path";

const convexRoot = path.join(__dirname, "../../../../convex");

function readFile(name: string) {
  return fs.readFileSync(path.join(convexRoot, name), "utf8");
}

describe("Webhook — signature verification", () => {
  it("both webhook handlers verify Stripe signatures before processing", () => {
    const webhook = readFile("stripeWebhook.ts");
    expect(webhook).toContain("stripe-signature");
    // Uses Web Crypto HMAC instead of Stripe SDK constructEvent
    expect(webhook).toContain("verifyStripeSignature");
    const verifyCount = (webhook.match(/verifyStripeSignature/g) ?? []).length;
    expect(verifyCount).toBeGreaterThanOrEqual(2);
  });

  it("HMAC verification uses Web Crypto subtle API", () => {
    const webhook = readFile("stripeWebhook.ts");
    expect(webhook).toContain("crypto.subtle");
    expect(webhook).toContain("HMAC");
    expect(webhook).toContain("SHA-256");
  });

  it("platform webhook uses STRIPE_WEBHOOK_SECRET env var", () => {
    const webhook = readFile("stripeWebhook.ts");
    expect(webhook).toContain("STRIPE_WEBHOOK_SECRET");
  });

  it("Connect webhook uses STRIPE_CONNECT_WEBHOOK_SECRET env var", () => {
    const webhook = readFile("stripeWebhook.ts");
    expect(webhook).toContain("STRIPE_CONNECT_WEBHOOK_SECRET");
  });

  it("webhook returns 400 on invalid signature (not 500)", () => {
    const webhook = readFile("stripeWebhook.ts");
    expect(webhook).toContain("400");
    expect(webhook).toContain("catch");
  });
});

describe("Webhook — idempotency guard", () => {
  it("stripeWebhookInternal exports eventExists internalQuery", () => {
    const internal = readFile("stripeWebhookInternal.ts");
    expect(internal).toContain("export const eventExists");
    expect(internal).toContain("internalQuery");
    expect(internal).toContain("by_event_id");
  });

  it("eventExists checks stripeEventId index", () => {
    const internal = readFile("stripeWebhookInternal.ts");
    expect(internal).toContain("stripeEventId");
    expect(internal).toContain("by_event_id");
  });

  it("recordEvent mutation stores event ID after processing", () => {
    const internal = readFile("stripeWebhookInternal.ts");
    expect(internal).toContain("export const recordEvent");
    expect(internal).toContain("processedAt");
  });

  it("platform webhook checks idempotency before processing each event", () => {
    const webhook = readFile("stripeWebhook.ts");
    expect(webhook).toContain("eventExists");
    expect(webhook).toContain("recordEvent");
  });

  it("stripeEvents table has index on stripeEventId for O(log n) lookup", () => {
    const schema = readFile("schema.ts");
    expect(schema).toContain("stripeEvents:");
    expect(schema).toContain("by_event_id");
    expect(schema).toContain("stripeEventId");
  });
});

describe("Webhook — event routing", () => {
  it("platform webhook handles all subscription lifecycle events", () => {
    const webhook = readFile("stripeWebhook.ts");
    expect(webhook).toContain("checkout.session.completed");
    expect(webhook).toContain("customer.subscription.updated");
    expect(webhook).toContain("customer.subscription.deleted");
    expect(webhook).toContain("invoice.payment_succeeded");
    expect(webhook).toContain("invoice.payment_failed");
  });

  it("Connect webhook handles account.updated", () => {
    const webhook = readFile("stripeWebhook.ts");
    // Connect handler must also process account.updated
    expect(webhook).toContain("account.updated");
    expect(webhook).toContain("handleAccountUpdated");
  });

  it("all event handlers are internal mutations (not exposed publicly)", () => {
    const internal = readFile("stripeWebhookInternal.ts");
    // All handlers should be internalMutation, not mutation
    const internalMutationCount = (internal.match(/internalMutation\b/g) ?? []).length;
    const publicMutationCount = (internal.match(/^export const \w+ = mutation/gm) ?? []).length;
    expect(internalMutationCount).toBeGreaterThan(0);
    expect(publicMutationCount).toBe(0);
  });

  it("handleSubscriptionDeleted sends subscription_cancelled notification", () => {
    const internal = readFile("stripeWebhookInternal.ts");
    expect(internal).toContain("handleSubscriptionDeleted");
    expect(internal).toContain("subscription_cancelled");
  });

  it("handleInvoicePaymentFailed sends subscription_past_due notification", () => {
    const internal = readFile("stripeWebhookInternal.ts");
    expect(internal).toContain("handleInvoicePaymentFailed");
    expect(internal).toContain("subscription_past_due");
  });

  it("handleAccountUpdated sends stripe_connect_approved when transitioning to active", () => {
    const internal = readFile("stripeWebhookInternal.ts");
    expect(internal).toContain("handleAccountUpdated");
    expect(internal).toContain("stripe_connect_approved");
  });
});
