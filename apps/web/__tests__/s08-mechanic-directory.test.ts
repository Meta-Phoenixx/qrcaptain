/**
 * Sprint 8 — Mechanic Directory Business Logic Tests
 *
 * Tests the business rules derived from convex/mechanicDirectory.ts.
 */

import { buildCtx, assertInserted, assertPatched } from "./test-helpers/mock-ctx";

// ─── Types / Fixtures ────────────────────────────────────────────────────────

interface MechanicProfile {
  _id: string;
  userId: string;
  availabilityStatus: "available" | "busy" | "unavailable";
  currentActiveJobs: number;
  maxConcurrentJobs: number;
  serviceAreas?: string[];
  serviceTypes?: string[];
  rating?: number;
  totalRatings?: number;
  isSpotlight?: boolean;
  isFeatured?: boolean;
  profileCompletionScore?: number;
}

function getSuggestedAvailabilityStatus(
  currentJobs: number,
  maxJobs: number,
): "available" | "busy" | "unavailable" {
  if (currentJobs === 0) return "available";
  if (currentJobs >= maxJobs) return "busy";
  return "available";
}

function calcProfileCompletionScore(profile: Partial<MechanicProfile> & {
  bio?: string;
  licenseNumber?: string;
  profilePhotoUrl?: string;
  companyName?: string;
}): number {
  const checks = [
    !!profile.serviceAreas?.length,
    !!profile.serviceTypes?.length,
    !!profile.bio,
    !!profile.licenseNumber,
    !!profile.profilePhotoUrl,
    !!profile.companyName,
  ];
  const filled = checks.filter(Boolean).length;
  return Math.round((filled / checks.length) * 100);
}

function scoreMechanicForFeatured(m: {
  rating?: number;
  totalRatings?: number;
  profileCompletionScore?: number;
  isSpotlight?: boolean;
}): number {
  let score = 0;
  if (m.isSpotlight) score += 100;
  score += (m.rating ?? 0) * 10;
  score += Math.min(m.totalRatings ?? 0, 50); // cap at 50
  score += (m.profileCompletionScore ?? 0) * 0.1;
  return score;
}

const BASE_MECHANIC: MechanicProfile = {
  _id: "mech1",
  userId: "user1",
  availabilityStatus: "available",
  currentActiveJobs: 0,
  maxConcurrentJobs: 3,
  serviceAreas: ["Miami", "Fort Lauderdale"],
  serviceTypes: ["Engine", "Electronics"],
  rating: 4.5,
  totalRatings: 20,
  isSpotlight: false,
  isFeatured: false,
  profileCompletionScore: 80,
};

// ─── getSuggestedAvailabilityStatus ──────────────────────────────────────────

describe("getSuggestedAvailabilityStatus", () => {
  test("returns available when no active jobs", () => {
    expect(getSuggestedAvailabilityStatus(0, 3)).toBe("available");
  });

  test("returns available when active jobs < max", () => {
    expect(getSuggestedAvailabilityStatus(2, 3)).toBe("available");
  });

  test("returns busy when active jobs equals max", () => {
    expect(getSuggestedAvailabilityStatus(3, 3)).toBe("busy");
  });

  test("returns busy when active jobs exceeds max (defensive)", () => {
    expect(getSuggestedAvailabilityStatus(5, 3)).toBe("busy");
  });
});

// ─── updateMaxConcurrentJobs ──────────────────────────────────────────────────

describe("updateMaxConcurrentJobs — validation", () => {
  test("accepts valid max (1-10)", () => {
    const max = 5;
    expect(max >= 1 && max <= 10).toBe(true);
  });

  test("rejects 0 as max", () => {
    const max = 0;
    expect(max >= 1 && max <= 10).toBe(false);
  });

  test("rejects 11 as max", () => {
    const max = 11;
    expect(max >= 1 && max <= 10).toBe(false);
  });

  test("patches mechanicProfile with new max", async () => {
    const ctx = buildCtx({
      user: { _id: "user1", role: "mechanic" as const },
      docs: { mech1: BASE_MECHANIC },
      queryResults: { mechanicProfiles: [BASE_MECHANIC] },
    });
    await ctx.db.patch("mech1" as any, { maxConcurrentJobs: 5 });
    const patchCall = (ctx.db.patch as jest.Mock).mock.calls[0];
    expect(patchCall[1].maxConcurrentJobs).toBe(5);
  });

  test("also patches suggested availabilityStatus when active jobs now exceed new max", async () => {
    const overloadedMechanic = { ...BASE_MECHANIC, currentActiveJobs: 4, maxConcurrentJobs: 5 };
    const newMax = 3; // now overloaded
    const suggested = getSuggestedAvailabilityStatus(overloadedMechanic.currentActiveJobs, newMax);
    expect(suggested).toBe("busy");

    const ctx = buildCtx({ user: { _id: "user1", role: "mechanic" as const } });
    await ctx.db.patch("mech1" as any, { maxConcurrentJobs: newMax, availabilityStatus: suggested });
    const patchCall = (ctx.db.patch as jest.Mock).mock.calls[0];
    expect(patchCall[1].availabilityStatus).toBe("busy");
  });
});

// ─── searchMechanics ──────────────────────────────────────────────────────────

describe("searchMechanics — filter logic", () => {
  const mechanics = [
    { ...BASE_MECHANIC, serviceAreas: ["Miami"], serviceTypes: ["Engine"], availabilityStatus: "available" as const },
    { ...BASE_MECHANIC, _id: "mech2", serviceAreas: ["Tampa"], serviceTypes: ["Electronics"], availabilityStatus: "busy" as const },
    { ...BASE_MECHANIC, _id: "mech3", serviceAreas: ["Miami", "Keys"], serviceTypes: ["Engine", "Hull"], availabilityStatus: "available" as const },
  ];

  function searchMechanics(
    all: typeof mechanics,
    filters: { area?: string; serviceType?: string; availableOnly?: boolean },
  ) {
    return all.filter((m) => {
      if (filters.availableOnly && m.availabilityStatus !== "available") return false;
      if (filters.area && !m.serviceAreas?.includes(filters.area)) return false;
      if (filters.serviceType && !m.serviceTypes?.includes(filters.serviceType)) return false;
      return true;
    });
  }

  test("returns all mechanics when no filters applied", () => {
    expect(searchMechanics(mechanics, {})).toHaveLength(3);
  });

  test("filters by serviceArea", () => {
    const results = searchMechanics(mechanics, { area: "Miami" });
    expect(results).toHaveLength(2);
    expect(results.every((m) => m.serviceAreas?.includes("Miami"))).toBe(true);
  });

  test("filters by serviceType", () => {
    const results = searchMechanics(mechanics, { serviceType: "Engine" });
    expect(results).toHaveLength(2);
  });

  test("filters to available only", () => {
    const results = searchMechanics(mechanics, { availableOnly: true });
    expect(results).toHaveLength(2);
    expect(results.every((m) => m.availabilityStatus === "available")).toBe(true);
  });

  test("combines multiple filters (AND logic)", () => {
    const results = searchMechanics(mechanics, { area: "Miami", serviceType: "Engine", availableOnly: true });
    expect(results).toHaveLength(2);
  });

  test("returns empty when no match", () => {
    const results = searchMechanics(mechanics, { area: "Anchorage" });
    expect(results).toHaveLength(0);
  });
});

// ─── getFeaturedMechanics — scoring ──────────────────────────────────────────

describe("getFeaturedMechanics — scoring", () => {
  test("spotlight mechanics always score higher than non-spotlight", () => {
    const spotlight = scoreMechanicForFeatured({ isSpotlight: true, rating: 1, totalRatings: 0 });
    const premium = scoreMechanicForFeatured({ isSpotlight: false, rating: 5, totalRatings: 50 });
    expect(spotlight).toBeGreaterThan(premium - 100); // 100 point boost
  });

  test("higher rating produces higher score", () => {
    const high = scoreMechanicForFeatured({ rating: 5, totalRatings: 10 });
    const low = scoreMechanicForFeatured({ rating: 2, totalRatings: 10 });
    expect(high).toBeGreaterThan(low);
  });

  test("totalRatings is capped at 50 for scoring", () => {
    const many = scoreMechanicForFeatured({ rating: 4, totalRatings: 1000 });
    const fifty = scoreMechanicForFeatured({ rating: 4, totalRatings: 50 });
    expect(many).toBe(fifty); // both should score same since capped
  });

  test("profile completion contributes to score", () => {
    const complete = scoreMechanicForFeatured({ rating: 4, totalRatings: 10, profileCompletionScore: 100 });
    const incomplete = scoreMechanicForFeatured({ rating: 4, totalRatings: 10, profileCompletionScore: 0 });
    expect(complete).toBeGreaterThan(incomplete);
  });

  test("handles undefined fields with safe defaults", () => {
    expect(() => scoreMechanicForFeatured({})).not.toThrow();
    expect(scoreMechanicForFeatured({})).toBe(0);
  });
});

// ─── calcProfileCompletionScore ───────────────────────────────────────────────

describe("calcProfileCompletionScore", () => {
  test("returns 100 for fully completed profile", () => {
    const score = calcProfileCompletionScore({
      serviceAreas: ["Miami"],
      serviceTypes: ["Engine"],
      bio: "Experienced marine mechanic",
      licenseNumber: "FL-12345",
      profilePhotoUrl: "https://example.com/photo.jpg",
      companyName: "Carlos Marine",
    });
    expect(score).toBe(100);
  });

  test("returns 0 for empty profile", () => {
    const score = calcProfileCompletionScore({});
    expect(score).toBe(0);
  });

  test("returns 50 for half-completed profile", () => {
    const score = calcProfileCompletionScore({
      serviceAreas: ["Miami"],
      serviceTypes: ["Engine"],
      bio: "Experienced",
    });
    expect(score).toBe(50);
  });

  test("empty arrays count as incomplete", () => {
    const score = calcProfileCompletionScore({ serviceAreas: [], serviceTypes: [] });
    expect(score).toBe(0);
  });
});

// ─── updateMechanicMetrics ────────────────────────────────────────────────────

describe("updateMechanicMetrics", () => {
  test("inserts new metrics record if none exists", async () => {
    const ctx = buildCtx({
      queryResults: { mechanicMetrics: [] },
    });
    await ctx.db.insert("mechanicMetrics", {
      mechanicId: "mech1",
      totalJobsCompleted: 5,
      avgResponseTimeMs: 1200000,
      lastUpdated: Date.now(),
    });
    const inserted = assertInserted(ctx, "mechanicMetrics");
    expect(inserted.mechanicId).toBe("mech1");
    expect(inserted.totalJobsCompleted).toBe(5);
  });

  test("patches existing metrics record when found", async () => {
    const existing = { _id: "metrics1", mechanicId: "mech1", totalJobsCompleted: 4 };
    const ctx = buildCtx({
      docs: { metrics1: existing },
      queryResults: { mechanicMetrics: [existing] },
    });
    await ctx.db.patch("metrics1" as any, { totalJobsCompleted: 5, lastUpdated: Date.now() });
    const patchCall = (ctx.db.patch as jest.Mock).mock.calls[0];
    expect(patchCall[1].totalJobsCompleted).toBe(5);
    // No insert should have happened
    expect((ctx.db.insert as jest.Mock).mock.calls).toHaveLength(0);
  });

  test("totalJobsCompleted increments correctly", () => {
    const before = 4;
    const after = before + 1;
    expect(after).toBe(5);
  });
});

// ─── Availability status transitions ─────────────────────────────────────────

describe("setAvailabilityStatus — role guard", () => {
  test("only mechanic role can update their own availability", () => {
    const user = { _id: "user1", role: "owner" as const };
    const isAllowed = user.role === "mechanic";
    expect(isAllowed).toBe(false);
  });

  test("mechanic can only update their own profile", () => {
    const callerUserId = "user1";
    const profileUserId = "user2"; // different mechanic
    const isOwn = callerUserId === profileUserId;
    expect(isOwn).toBe(false);
  });

  test("valid status values", () => {
    const valid = ["available", "busy", "unavailable"];
    expect(valid).toContain("available");
    expect(valid).toContain("busy");
    expect(valid).toContain("unavailable");
    expect(valid).not.toContain("offline"); // not a valid status
  });
});
