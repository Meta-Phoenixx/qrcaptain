import { Id } from "../_generated/dataModel";
import { QueryCtx, MutationCtx } from "../_generated/server";

type PlanLimitKey = keyof {
  maxVessels: number | null;
  maxMechanics: number | null;
  maxWorkOrders: number | null;
  qrScansPerMonth: number | null;
  storageGb: number | null;
};

/**
 * Fetches the active subscription + plan for a user and throws if:
 * - no active subscription exists
 * - the plan doesn't include the requested feature
 * - a numeric limit is exceeded
 *
 * Usage in a Convex mutation/query handler:
 *   const plan = await requirePlan(ctx, userId);
 *   await requirePlanLimit(ctx, userId, "maxVessels", currentVesselCount);
 */
export async function requirePlan(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">
) {
  const sub = await ctx.db
    .query("subscriptions")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .order("desc")
    .first();

  if (!sub || (sub.status !== "active" && sub.status !== "trialing")) {
    throw new Error("PLAN_REQUIRED: An active subscription is required.");
  }

  const plan = await ctx.db.get(sub.planId);
  if (!plan || !plan.isActive) {
    throw new Error("PLAN_REQUIRED: Subscription plan is no longer active.");
  }

  return plan;
}

/**
 * Checks a numeric plan limit. Pass the current count BEFORE the new item is added.
 * null = unlimited.
 */
export async function requirePlanLimit(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">,
  limitKey: PlanLimitKey,
  currentCount: number
) {
  const plan = await requirePlan(ctx, userId);
  const limit = plan.limits[limitKey];
  if (limit === null) return; // unlimited
  if (currentCount >= limit) {
    throw new Error(
      `PLAN_LIMIT_EXCEEDED: Your plan allows a maximum of ${limit} ${limitKey.replace("max", "").toLowerCase()}.`
    );
  }
}

/**
 * Returns the user's active plan or null — no throw. Use for conditional UI.
 */
export async function getActivePlan(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">
) {
  const sub = await ctx.db
    .query("subscriptions")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .order("desc")
    .first();
  if (!sub || (sub.status !== "active" && sub.status !== "trialing")) return null;
  return ctx.db.get(sub.planId);
}
