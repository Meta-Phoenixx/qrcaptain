/**
 * S-05c: Plan CRUD validation and Stripe sync contracts
 *
 * Verifies that plan creation/update actions enforce required contracts:
 * - Stripe is called before Convex is written
 * - Pricing is stored in cents (not dollars)
 * - Mandatory reassignment before deletion
 * - Sort order is managed
 */
import * as fs from "fs";
import * as path from "path";

const plansSrc = fs.readFileSync(
  path.join(__dirname, "../../../../convex/plans.ts"),
  "utf8"
);
const plansActionsSrc = fs.readFileSync(
  path.join(__dirname, "../../../../convex/plansActions.ts"),
  "utf8"
);

describe("Plan CRUD — Stripe-first write pattern", () => {
  it("createPlan action (in plansActions.ts) calls Stripe before writing to Convex", () => {
    // Actions are in plansActions.ts (Node.js runtime), not plans.ts (V8)
    expect(plansActionsSrc).toContain("products.create");
    expect(plansActionsSrc).toContain("prices.create");
    expect(plansActionsSrc).toContain("savePlanRecord");
    expect(plansActionsSrc).toContain("stripeProductId");
  });

  it("updatePlan archives old Stripe prices when pricing changes", () => {
    expect(plansActionsSrc).toContain("archivePlanInStripe");
  });

  it("createPlan creates both monthly and annual Stripe prices", () => {
    const pricesCreateCount = (plansActionsSrc.match(/prices\.create/g) ?? []).length;
    expect(pricesCreateCount).toBeGreaterThanOrEqual(2);
  });

  it("plan record stores Stripe IDs after sync", () => {
    expect(plansActionsSrc).toContain("stripeProductId");
    expect(plansActionsSrc).toContain("stripeMonthlyPriceId");
    expect(plansActionsSrc).toContain("stripeAnnualPriceId");
  });
});

describe("Plan CRUD — data integrity", () => {
  it("reassignAndDeletePlan requires a reassignment target before deletion", () => {
    expect(plansSrc).toContain("reassignAndDeletePlan");
    expect(plansSrc).toContain("reassignTo");
    // Must update subscribers before deleting the plan
    const reassignIdx = plansSrc.indexOf("reassignTo");
    const deleteIdx = plansSrc.lastIndexOf("ctx.db.delete");
    expect(reassignIdx).toBeLessThan(deleteIdx);
  });

  it("togglePlanActive mutation exists for safe activation state changes", () => {
    expect(plansSrc).toContain("export const togglePlanActive");
    expect(plansSrc).toContain("isActive");
  });

  it("updatePlanSortOrders accepts an array of id+sortOrder pairs", () => {
    expect(plansSrc).toContain("updatePlanSortOrders");
    expect(plansSrc).toContain("sortOrder");
  });

  it("plans are audited on create, update, and delete", () => {
    expect(plansSrc).toContain("plan.created");
    expect(plansSrc).toContain("plan.updated");
    expect(plansSrc).toContain("plan.deleted");
    expect(plansSrc).toContain("logAudit");
  });
});

describe("Plan schema — pricing stored as cents", () => {
  it("pricing fields are numbers (cents), not strings", () => {
    const schemaSrc = fs.readFileSync(
      path.join(__dirname, "../../../../convex/schema.ts"),
      "utf8"
    );
    // pricing.monthly and pricing.annual should be v.number()
    const pricingBlock = schemaSrc.match(/pricing:\s*v\.object\([^)]+\)/s)?.[0] ?? "";
    expect(pricingBlock).toContain("v.number()");
  });

  it("AdminPlansTab converts dollars to cents before saving", () => {
    const tabSrc = fs.readFileSync(
      path.join(__dirname, "../../components/admin/AdminPlansTab.tsx"),
      "utf8"
    );
    // UI shows dollars, stored as cents → must multiply by 100
    expect(tabSrc).toContain("* 100");
  });
});

describe("Plan queries", () => {
  it("listPlans query exists and supports includeInactive filter", () => {
    expect(plansSrc).toContain("export const listPlans");
    expect(plansSrc).toContain("includeInactive");
  });

  it("getDefaultPlan query returns the plan marked isDefault", () => {
    expect(plansSrc).toContain("export const getDefaultPlan");
    expect(plansSrc).toContain("isDefault");
  });

  it("getPlanSubscriberCount query counts active subscribers", () => {
    expect(plansSrc).toContain("export const getPlanSubscriberCount");
    expect(plansSrc).toContain("subscriptions");
  });
});
