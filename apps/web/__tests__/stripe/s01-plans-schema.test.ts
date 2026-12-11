/**
 * S-01: Stripe plans schema and admin UI exist
 * Verifies the new tables, Convex backend files, webhook router,
 * and admin UI component are all wired up correctly.
 */
import * as fs from "fs";
import * as path from "path";

const convexRoot = path.join(__dirname, "../../../../convex");
const webRoot = path.join(__dirname, "../..");
const componentsRoot = path.join(webRoot, "components");

describe("Stripe — plans schema", () => {
  it("schema defines plans table with required fields", () => {
    const schema = fs.readFileSync(path.join(convexRoot, "schema.ts"), "utf8");
    expect(schema).toContain("plans:");
    expect(schema).toContain("stripeProductId");
    expect(schema).toContain("stripeMonthlyPriceId");
    expect(schema).toContain("stripeAnnualPriceId");
    expect(schema).toContain("isDefault");
    expect(schema).toContain("applicableRoles");
  });

  it("schema defines subscriptions table", () => {
    const schema = fs.readFileSync(path.join(convexRoot, "schema.ts"), "utf8");
    expect(schema).toContain("subscriptions:");
    expect(schema).toContain("stripeCustomerId");
    expect(schema).toContain("stripeSubscriptionId");
    expect(schema).toContain("cancelAtPeriodEnd");
  });

  it("schema defines invoices table as lightweight Stripe mirror", () => {
    const schema = fs.readFileSync(path.join(convexRoot, "schema.ts"), "utf8");
    expect(schema).toContain("invoices:");
    expect(schema).toContain("stripeInvoiceId");
    expect(schema).toContain("hostedInvoiceUrl");
  });

  it("schema defines stripeEvents idempotency table", () => {
    const schema = fs.readFileSync(path.join(convexRoot, "schema.ts"), "utf8");
    expect(schema).toContain("stripeEvents:");
    expect(schema).toContain("stripeEventId");
  });

  it("schema includes stripeConnect field on users", () => {
    const schema = fs.readFileSync(path.join(convexRoot, "schema.ts"), "utf8");
    expect(schema).toContain("stripeConnect");
    expect(schema).toContain("chargesEnabled");
    expect(schema).toContain("payoutsEnabled");
  });
});

describe("Stripe — backend files", () => {
  it("plans.ts exists with queries and mutations", () => {
    const content = fs.readFileSync(path.join(convexRoot, "plans.ts"), "utf8");
    expect(content).toContain("export const listPlans");
    expect(content).toContain("export const togglePlanActive");
    expect(content).toContain("export const reassignAndDeletePlan");
  });

  it("plansActions.ts exists with createPlan and updatePlan Node.js actions", () => {
    const content = fs.readFileSync(path.join(convexRoot, "plansActions.ts"), "utf8");
    expect(content).toContain("export const createPlan");
    expect(content).toContain("export const updatePlan");
    expect(content).toContain('"use node"');
  });

  it("stripeWebhook.ts exports two HTTP action handlers with HMAC verification", () => {
    const content = fs.readFileSync(path.join(convexRoot, "stripeWebhook.ts"), "utf8");
    expect(content).toContain("export const stripeWebhook");
    expect(content).toContain("export const stripeConnectWebhook");
    expect(content).toContain("stripe-signature");
    // Uses Web Crypto HMAC instead of Stripe SDK constructEvent
    expect(content).toContain("verifyStripeSignature");
    expect(content).toContain("HMAC");
  });

  it("stripeWebhookInternal.ts has idempotency check", () => {
    const content = fs.readFileSync(path.join(convexRoot, "stripeWebhookInternal.ts"), "utf8");
    expect(content).toContain("export const eventExists");
    expect(content).toContain("handleCheckoutCompleted");
    expect(content).toContain("handleSubscriptionUpdated");
    expect(content).toContain("handleSubscriptionDeleted");
    expect(content).toContain("handleAccountUpdated");
    expect(content).toContain("handleMechanicInvoiceEvent");
  });

  it("http.ts registers both webhook routes", () => {
    const content = fs.readFileSync(path.join(convexRoot, "http.ts"), "utf8");
    expect(content).toContain("/api/stripe-webhook");
    expect(content).toContain("/api/stripe-connect-webhook");
    expect(content).toContain("stripeWebhook");
    expect(content).toContain("stripeConnectWebhook");
  });

  it("stripe package is listed as a dependency", () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(convexRoot, "package.json"), "utf8")
    );
    expect(pkg.dependencies).toHaveProperty("stripe");
  });
});

describe("Stripe — admin UI", () => {
  it("AdminPlansTab component exists", () => {
    const exists = fs.existsSync(
      path.join(componentsRoot, "admin/AdminPlansTab.tsx")
    );
    expect(exists).toBe(true);
  });

  it("AdminPlansTab renders create, edit, delete, and toggle actions", () => {
    const content = fs.readFileSync(
      path.join(componentsRoot, "admin/AdminPlansTab.tsx"),
      "utf8"
    );
    expect(content).toContain("createPlan");
    expect(content).toContain("updatePlan");
    expect(content).toContain("reassignAndDelete");
    expect(content).toContain("toggleActive");
    expect(content).toContain("reassignTo");
  });

  it("admin-control-panel includes plans tab", () => {
    const content = fs.readFileSync(
      path.join(componentsRoot, "admin-control-panel.tsx"),
      "utf8"
    );
    expect(content).toContain("plans");
    expect(content).toContain("Plans & Pricing");
    expect(content).toContain("AdminPlansTab");
  });
});
