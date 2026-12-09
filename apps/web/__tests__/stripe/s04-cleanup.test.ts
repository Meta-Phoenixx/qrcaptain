/**
 * S-04: Old invoice module removal
 * Verifies the custom invoice components are gone and all references are cleaned up.
 */
import * as fs from "fs";
import * as path from "path";

const webRoot = path.join(__dirname, "../..");
const componentsRoot = path.join(webRoot, "components");
const appRoot = path.join(webRoot, "app/(tabs)");

describe("Stripe S-04 — old invoice module removed", () => {
  it("invoice-builder.tsx is deleted", () => {
    expect(fs.existsSync(path.join(componentsRoot, "invoice-builder.tsx"))).toBe(false);
  });

  it("invoice-viewer.tsx is deleted", () => {
    expect(fs.existsSync(path.join(componentsRoot, "invoice-viewer.tsx"))).toBe(false);
  });

  it("payment-recorder.tsx is deleted", () => {
    expect(fs.existsSync(path.join(componentsRoot, "payment-recorder.tsx"))).toBe(false);
  });

  it("work-order-editor no longer imports InvoiceBuilder", () => {
    const content = fs.readFileSync(
      path.join(componentsRoot, "work-order-editor.tsx"),
      "utf8"
    );
    expect(content).not.toContain("InvoiceBuilder");
    expect(content).not.toContain("invoice-builder");
    expect(content).not.toContain("showInvoiceBuilder");
  });

  it("work-order-editor Create Invoice button navigates to new invoice page", () => {
    const content = fs.readFileSync(
      path.join(componentsRoot, "work-order-editor.tsx"),
      "utf8"
    );
    expect(content).toContain("/my-work-orders/");
    expect(content).toContain("/invoice");
    expect(content).toContain("router.push");
  });

  it("alerts page no longer imports InvoiceViewer", () => {
    const content = fs.readFileSync(
      path.join(appRoot, "alerts/page.tsx"),
      "utf8"
    );
    expect(content).not.toContain("InvoiceViewer");
    expect(content).not.toContain("invoice-viewer");
    expect(content).not.toContain("viewingInvoiceId");
  });

  it("alerts page redirects invoice notifications to /invoices", () => {
    const content = fs.readFileSync(
      path.join(appRoot, "alerts/page.tsx"),
      "utf8"
    );
    expect(content).toContain("invoice_received");
    expect(content).toContain('router.push("/invoices")');
  });

  it("convex/invoices.ts (old custom module) is deleted", () => {
    expect(
      fs.existsSync(
        path.join(__dirname, "../../../../convex/invoices.ts")
      )
    ).toBe(false);
  });
});
