/**
 * S-03: Stripe Connect — mechanic invoicing
 */
import * as fs from "fs";
import * as path from "path";

const convexRoot = path.join(__dirname, "../../../../convex");
const webRoot = path.join(__dirname, "../..");
const appRoot = path.join(webRoot, "app/(tabs)");
const componentsRoot = path.join(webRoot, "components");

describe("Stripe S-03 — Connect backend", () => {
  it("stripeConnect.ts exists with queries and internal mutations", () => {
    const content = fs.readFileSync(
      path.join(convexRoot, "stripeConnect.ts"),
      "utf8"
    );
    // Actions moved to stripeConnectActions.ts (Node.js runtime)
    expect(content).toContain("export const myConnectStatus");
    expect(content).toContain("export const myInvoices");
    expect(content).toContain("export const saveConnectAccount");
    expect(content).toContain("export const upsertInvoiceMirror");
    expect(content).not.toContain('"use node"');
  });

  it("stripeConnectActions.ts exists with Express account and invoice actions", () => {
    const content = fs.readFileSync(
      path.join(convexRoot, "stripeConnectActions.ts"),
      "utf8"
    );
    expect(content).toContain("export const createConnectAccount");
    expect(content).toContain("export const getConnectDashboardLink");
    expect(content).toContain("export const createInvoiceForWorkOrder");
    expect(content).toContain('"use node"');
  });

  it("createConnectAccount creates Express account and returns onboarding URL", () => {
    const content = fs.readFileSync(
      path.join(convexRoot, "stripeConnectActions.ts"),
      "utf8"
    );
    expect(content).toContain("accounts.create");
    expect(content).toContain("express");
    expect(content).toContain("accountLinks.create");
    expect(content).toContain("account_onboarding");
  });

  it("createInvoiceForWorkOrder finalizes and sends invoice via Connect account", () => {
    const content = fs.readFileSync(
      path.join(convexRoot, "stripeConnectActions.ts"),
      "utf8"
    );
    expect(content).toContain("CONNECT_REQUIRED");
    expect(content).toContain("finalizeInvoice");
    expect(content).toContain("sendInvoice");
    expect(content).toContain("upsertInvoiceMirror");
  });

  it("saveConnectAccount internal mutation patches user.stripeConnect", () => {
    const content = fs.readFileSync(
      path.join(convexRoot, "stripeConnect.ts"),
      "utf8"
    );
    expect(content).toContain("export const saveConnectAccount");
    expect(content).toContain("stripeConnect:");
    expect(content).toContain("chargesEnabled");
    expect(content).toContain("payoutsEnabled");
  });

  it("myInvoices query returns mechanic invoices by role", () => {
    const content = fs.readFileSync(
      path.join(convexRoot, "stripeConnect.ts"),
      "utf8"
    );
    expect(content).toContain("by_mechanic");
    expect(content).toContain("by_client");
  });
});

describe("Stripe S-03 — Connect UI", () => {
  it("MechanicConnectOnboarding component exists", () => {
    expect(
      fs.existsSync(path.join(componentsRoot, "MechanicConnectOnboarding.tsx"))
    ).toBe(true);
  });

  it("MechanicConnectOnboarding handles all three states", () => {
    const content = fs.readFileSync(
      path.join(componentsRoot, "MechanicConnectOnboarding.tsx"),
      "utf8"
    );
    expect(content).toContain("createConnectAccount");
    expect(content).toContain("getConnectDashboardLink");
    expect(content).toContain("chargesEnabled");
    expect(content).toContain("Pending");
  });

  it("invoice creation page exists at my-work-orders/[id]/invoice", () => {
    expect(
      fs.existsSync(
        path.join(appRoot, "my-work-orders/[id]/invoice/page.tsx")
      )
    ).toBe(true);
  });

  it("invoice creation page shows Connect onboarding when not set up", () => {
    const content = fs.readFileSync(
      path.join(appRoot, "my-work-orders/[id]/invoice/page.tsx"),
      "utf8"
    );
    expect(content).toContain("MechanicConnectOnboarding");
    expect(content).toContain("createInvoiceForWorkOrder");
    expect(content).toContain("lineItems");
    expect(content).toContain("clientEmail");
  });

  it("invoices page is rebuilt using Stripe mirror data", () => {
    const content = fs.readFileSync(
      path.join(appRoot, "invoices/page.tsx"),
      "utf8"
    );
    expect(content).toContain("myInvoices");
    expect(content).toContain("hostedInvoiceUrl");
    expect(content).toContain("stripeStatus");
    expect(content).toContain("MechanicConnectOnboarding");
  });

  it("profile page shows Connect onboarding section for mechanics", () => {
    const content = fs.readFileSync(
      path.join(appRoot, "profile/page.tsx"),
      "utf8"
    );
    expect(content).toContain("MechanicConnectOnboarding");
    expect(content).toContain("connectSuccess");
    expect(content).toContain("mechanic");
  });
});
