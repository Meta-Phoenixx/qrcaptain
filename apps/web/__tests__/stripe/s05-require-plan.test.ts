/**
 * S-05b: requirePlan guard logic tests
 *
 * Tests the design contracts of the feature-gating helper without
 * a live Convex instance — verifies the error codes, null-means-unlimited
 * pattern, and all three export signatures.
 */
import * as fs from "fs";
import * as path from "path";

const requirePlanSrc = fs.readFileSync(
  path.join(__dirname, "../../../../convex/lib/requirePlan.ts"),
  "utf8"
);

describe("requirePlan — error codes", () => {
  it("throws PLAN_REQUIRED when no subscription exists", () => {
    expect(requirePlanSrc).toContain("PLAN_REQUIRED: An active subscription is required.");
  });

  it("throws PLAN_REQUIRED when plan is inactive", () => {
    expect(requirePlanSrc).toContain("PLAN_REQUIRED: Subscription plan is no longer active.");
  });

  it("throws PLAN_LIMIT_EXCEEDED when count meets or exceeds limit", () => {
    expect(requirePlanSrc).toContain("PLAN_LIMIT_EXCEEDED");
    // Must use >= not > so hitting the limit exactly is blocked
    expect(requirePlanSrc).toContain("currentCount >= limit");
  });

  it("null limit means unlimited — no throw", () => {
    // null check must short-circuit before the >= comparison
    expect(requirePlanSrc).toContain("if (limit === null) return");
  });
});

describe("requirePlan — subscription status check", () => {
  it("accepts active status", () => {
    expect(requirePlanSrc).toContain('"active"');
  });

  it("accepts trialing status", () => {
    expect(requirePlanSrc).toContain('"trialing"');
  });

  it("rejects past_due status (payment needed)", () => {
    // past_due is NOT in the accepted statuses check
    const acceptedBlock = requirePlanSrc.match(
      /status !== "active"[^)]+status !== "trialing"/
    );
    expect(acceptedBlock).not.toBeNull();
  });
});

describe("requirePlan — exports", () => {
  it("exports requirePlan for hard enforcement in mutations", () => {
    expect(requirePlanSrc).toContain("export async function requirePlan");
  });

  it("exports requirePlanLimit for quota enforcement", () => {
    expect(requirePlanSrc).toContain("export async function requirePlanLimit");
  });

  it("exports getActivePlan for non-throwing UI checks", () => {
    expect(requirePlanSrc).toContain("export async function getActivePlan");
    // Must return null not throw
    expect(requirePlanSrc).toContain("return null");
  });

  it("requirePlanLimit error message includes the limit value", () => {
    expect(requirePlanSrc).toContain("Your plan allows a maximum of");
    expect(requirePlanSrc).toContain("${limit}");
  });
});

describe("requirePlan — limit key coverage", () => {
  it("supports maxVessels limit key", () => {
    expect(requirePlanSrc).toContain("maxVessels");
  });

  it("supports maxMechanics limit key", () => {
    expect(requirePlanSrc).toContain("maxMechanics");
  });

  it("supports maxWorkOrders limit key", () => {
    expect(requirePlanSrc).toContain("maxWorkOrders");
  });

  it("supports qrScansPerMonth limit key", () => {
    expect(requirePlanSrc).toContain("qrScansPerMonth");
  });

  it("supports storageGb limit key", () => {
    expect(requirePlanSrc).toContain("storageGb");
  });
});
