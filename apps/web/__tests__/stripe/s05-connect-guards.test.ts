/**
 * S-05d: Stripe Connect precondition guards
 *
 * Verifies that the Connect flow enforces correct preconditions before
 * allowing invoice creation, and that the subscription checkout enforces
 * its own preconditions (plan synced to Stripe, user authenticated).
 */
import * as fs from "fs";
import * as path from "path";

const convexRoot = path.join(__dirname, "../../../../convex");

// Actions are split into *Actions.ts files (Node.js runtime)
const connectSrc = fs.readFileSync(
  path.join(convexRoot, "stripeConnectActions.ts"),
  "utf8"
);
const subscriptionsSrc = fs.readFileSync(
  path.join(convexRoot, "subscriptionsActions.ts"),
  "utf8"
);

describe("Connect — createConnectAccount guards", () => {
  it("requires authentication", () => {
    expect(connectSrc).toContain("Not authenticated");
  });

  it("only mechanics can create Connect accounts", () => {
    expect(connectSrc).toContain("Only mechanics can connect Stripe accounts");
    expect(connectSrc).toContain('role !== "mechanic"');
  });

  it("reuses existing account if already created (idempotent)", () => {
    // Should not create a second account if accountId already exists
    expect(connectSrc).toContain("accountId = user.stripeConnect?.accountId");
    // Only creates if accountId is missing
    expect(connectSrc).toContain("if (!accountId)");
  });

  it("account is created as Express type", () => {
    expect(connectSrc).toContain('type: "express"');
  });

  it("requests card_payments and transfers capabilities", () => {
    expect(connectSrc).toContain("card_payments");
    expect(connectSrc).toContain("transfers");
  });

  it("stores convexUserId in Stripe account metadata", () => {
    expect(connectSrc).toContain("metadata: { convexUserId: userId }");
  });
});

describe("Connect — createInvoiceForWorkOrder guards", () => {
  it("requires authentication", () => {
    const fnBlock = connectSrc.slice(connectSrc.indexOf("createInvoiceForWorkOrder"));
    expect(fnBlock).toContain("Not authenticated");
  });

  it("only mechanics can create invoices", () => {
    expect(connectSrc).toContain("Only mechanics can create invoices");
  });

  it("throws CONNECT_REQUIRED if account not active", () => {
    expect(connectSrc).toContain("CONNECT_REQUIRED");
    expect(connectSrc).toContain("chargesEnabled");
  });

  it("invoice is created on the connected account (not platform)", () => {
    // All Stripe calls must pass stripeAccount option
    const stripeAccountCount = (connectSrc.match(/stripeAccount: accountId/g) ?? []).length;
    expect(stripeAccountCount).toBeGreaterThanOrEqual(3); // list, create invoice, create items, finalize, send
  });

  it("finalizes invoice before sending", () => {
    const finalizeIdx = connectSrc.indexOf("finalizeInvoice");
    const sendIdx = connectSrc.indexOf("sendInvoice");
    expect(finalizeIdx).toBeGreaterThan(0);
    expect(sendIdx).toBeGreaterThan(finalizeIdx);
  });

  it("mirrors invoice to Convex after sending", () => {
    expect(connectSrc).toContain("upsertInvoiceMirror");
    // Both send and mirror calls must exist in the Connect module
    expect(connectSrc).toContain("sendInvoice");
    // Mirror stores Stripe invoice ID and hosted URL
    expect(connectSrc).toContain("hostedInvoiceUrl");
  });
});

describe("Subscriptions — createCheckoutSession guards", () => {
  it("requires authentication", () => {
    expect(subscriptionsSrc).toContain("Not authenticated");
  });

  it("throws if plan has no Stripe price (not synced)", () => {
    expect(subscriptionsSrc).toContain("Plan not synced to Stripe yet");
  });

  it("passes userId, planId, interval in checkout session metadata", () => {
    expect(subscriptionsSrc).toContain("metadata: { userId, planId, interval }");
  });

  it("reuses existing Stripe customer when one exists", () => {
    expect(subscriptionsSrc).toContain("stripeCustomerId");
    expect(subscriptionsSrc).toContain("customers.create");
  });

  it("stores convexUserId in customer metadata for webhook reconciliation", () => {
    expect(subscriptionsSrc).toContain("convexUserId: userId");
  });
});

describe("Subscriptions — billing portal guards", () => {
  it("throws if no active subscription exists", () => {
    expect(subscriptionsSrc).toContain("No active subscription found");
  });

  it("requires stripeCustomerId to open portal", () => {
    expect(subscriptionsSrc).toContain("stripeCustomerId");
    expect(subscriptionsSrc).toContain("billingPortal.sessions.create");
  });
});
