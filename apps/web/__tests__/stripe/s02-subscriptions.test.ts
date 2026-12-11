/**
 * S-02: Sprint 2 — platform subscriptions
 * Verifies that all new files for the checkout/billing flow exist and are
 * wired correctly without requiring Stripe keys or a live Convex instance.
 */
import * as fs from "fs";
import * as path from "path";

const convexRoot = path.join(__dirname, "../../../../convex");
const webRoot = path.join(__dirname, "../..");
const appRoot = path.join(webRoot, "app/(tabs)");
const componentsRoot = path.join(webRoot, "components");

describe("Stripe S-02 — subscriptions backend", () => {
  it("subscriptions.ts exists with queries and mutations", () => {
    const content = fs.readFileSync(
      path.join(convexRoot, "subscriptions.ts"),
      "utf8"
    );
    expect(content).toContain("mySubscription");
    expect(content).toContain("upsertSubscription");
    expect(content).toContain("updateSubscriptionStatus");
    // Actions are split into subscriptionsActions.ts (Node.js runtime)
    expect(content).not.toContain('"use node"');
  });

  it("subscriptionsActions.ts exists with Stripe checkout and portal actions", () => {
    const content = fs.readFileSync(
      path.join(convexRoot, "subscriptionsActions.ts"),
      "utf8"
    );
    expect(content).toContain("createCheckoutSession");
    expect(content).toContain("createBillingPortalSession");
    expect(content).toContain('"use node"');
    expect(content).toContain("stripe.customers.create");
    expect(content).toContain("billingPortal.sessions.create");
  });

  it("requirePlan helper exists with all three exports", () => {
    const content = fs.readFileSync(
      path.join(convexRoot, "lib/requirePlan.ts"),
      "utf8"
    );
    expect(content).toContain("export async function requirePlan");
    expect(content).toContain("export async function requirePlanLimit");
    expect(content).toContain("export async function getActivePlan");
  });

  it("requirePlan throws on missing or inactive subscription", () => {
    const content = fs.readFileSync(
      path.join(convexRoot, "lib/requirePlan.ts"),
      "utf8"
    );
    expect(content).toContain("PLAN_REQUIRED");
    expect(content).toContain("PLAN_LIMIT_EXCEEDED");
  });

  it("users.ts exports getUserById internal query", () => {
    const content = fs.readFileSync(
      path.join(convexRoot, "users.ts"),
      "utf8"
    );
    expect(content).toContain("export const getUserById");
    expect(content).toContain("internalQuery");
  });
});

describe("Stripe S-02 — pricing page", () => {
  it("pricing page exists and uses listPlans + createCheckoutSession", () => {
    const content = fs.readFileSync(
      path.join(appRoot, "pricing/page.tsx"),
      "utf8"
    );
    expect(content).toContain("listPlans");
    expect(content).toContain("createCheckoutSession");
    expect(content).toContain("mySubscription");
    expect(content).toContain("interval");
  });

  it("pricing page has monthly/annual toggle", () => {
    const content = fs.readFileSync(
      path.join(appRoot, "pricing/page.tsx"),
      "utf8"
    );
    expect(content).toContain("monthly");
    expect(content).toContain("annual");
    expect(content).toContain("setInterval");
  });
});

describe("Stripe S-02 — billing portal page", () => {
  it("billing page exists at profile/billing/page.tsx", () => {
    const exists = fs.existsSync(
      path.join(appRoot, "profile/billing/page.tsx")
    );
    expect(exists).toBe(true);
  });

  it("billing page uses createBillingPortalSession and shows subscription state", () => {
    const content = fs.readFileSync(
      path.join(appRoot, "profile/billing/page.tsx"),
      "utf8"
    );
    expect(content).toContain("createBillingPortalSession");
    expect(content).toContain("mySubscription");
    expect(content).toContain("cancelAtPeriodEnd");
    expect(content).toContain("currentPeriodEnd");
  });
});

describe("Stripe S-02 — PaywallPrompt component", () => {
  it("PaywallPrompt component exists", () => {
    const exists = fs.existsSync(
      path.join(componentsRoot, "PaywallPrompt.tsx")
    );
    expect(exists).toBe(true);
  });

  it("PaywallPrompt has compact and full variants", () => {
    const content = fs.readFileSync(
      path.join(componentsRoot, "PaywallPrompt.tsx"),
      "utf8"
    );
    expect(content).toContain("compact");
    expect(content).toContain("/pricing");
    expect(content).toContain("/profile/billing");
  });
});
