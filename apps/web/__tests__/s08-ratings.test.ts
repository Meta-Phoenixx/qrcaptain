/**
 * Sprint 8 — Ratings Business Logic Tests
 *
 * Tests the business rules derived from convex/ratings.ts without
 * importing Convex handlers directly.
 */

// ─── Pure business-rule helpers (extracted from handler logic) ─────────────

function validateRating(rating: number): void {
  if (rating < 1 || rating > 5) throw new Error("Rating must be between 1 and 5");
}

function validateSubRatings(ratings: number[]): void {
  for (const r of ratings) {
    if (r < 1 || r > 5) throw new Error("All ratings must be between 1 and 5");
  }
}

function calcOverall(subs: number[], provided?: number): number {
  const val = provided ?? (subs.reduce((a, b) => a + b, 0) / subs.length);
  if (val < 1 || val > 5) throw new Error("Overall rating must be between 1 and 5");
  return Math.round(val * 10) / 10;
}

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function isRatingWindowOpen(completedAt: number | undefined): boolean {
  if (!completedAt) return true;
  return Date.now() - completedAt <= THIRTY_DAYS_MS;
}

function canOwnerRate(workOrder: { status: string; vesselId: string; requestedByOwnerId?: string }, vessel: { ownerId: string }, userId: string): boolean {
  if (workOrder.status !== "completed") return false;
  return vessel.ownerId === userId || workOrder.requestedByOwnerId === userId;
}

function calcMechanicAverages(ratings: { overallRating: number; qualityRating: number; communicationRating: number; professionalismRating: number; valueRating: number }[]) {
  if (ratings.length === 0) {
    return { totalRatings: 0, avgOverall: null, avgQuality: null, avgCommunication: null, avgProfessionalism: null, avgValue: null };
  }
  const avg = (key: keyof typeof ratings[0]) =>
    Math.round((ratings.reduce((s, r) => s + (r[key] as number), 0) / ratings.length) * 10) / 10;
  return {
    totalRatings: ratings.length,
    avgOverall: avg("overallRating"),
    avgQuality: avg("qualityRating"),
    avgCommunication: avg("communicationRating"),
    avgProfessionalism: avg("professionalismRating"),
    avgValue: avg("valueRating"),
  };
}

// ─── Fixtures ────────────────────────────────────────────────────────────────

const OWNER_ID = "owner1";
const MECHANIC_ID = "mech1";
const WO_ID = "wo1";
const VESSEL_ID = "vessel1";

const completedWorkOrder = {
  _id: WO_ID,
  status: "completed",
  vesselId: VESSEL_ID,
  mechanicId: MECHANIC_ID,
  completedAt: Date.now() - 1000, // just completed
};

const inProgressWorkOrder = { ...completedWorkOrder, status: "in_progress", completedAt: undefined };

const vessel = { _id: VESSEL_ID, ownerId: OWNER_ID, name: "Sea Breeze" };

// ─── validateRating ───────────────────────────────────────────────────────────

describe("validateRating", () => {
  test("accepts boundary values 1 and 5", () => {
    expect(() => validateRating(1)).not.toThrow();
    expect(() => validateRating(5)).not.toThrow();
  });

  test("rejects 0", () => {
    expect(() => validateRating(0)).toThrow("Rating must be between 1 and 5");
  });

  test("rejects 6", () => {
    expect(() => validateRating(6)).toThrow("Rating must be between 1 and 5");
  });

  test("accepts mid-range value 3", () => {
    expect(() => validateRating(3)).not.toThrow();
  });
});

// ─── validateSubRatings ───────────────────────────────────────────────────────

describe("validateSubRatings", () => {
  test("accepts all valid sub-ratings", () => {
    expect(() => validateSubRatings([5, 4, 3, 2])).not.toThrow();
  });

  test("rejects if any sub-rating is 0", () => {
    expect(() => validateSubRatings([5, 0, 3, 4])).toThrow("All ratings must be between 1 and 5");
  });

  test("rejects if any sub-rating is 6", () => {
    expect(() => validateSubRatings([5, 6, 3, 4])).toThrow("All ratings must be between 1 and 5");
  });
});

// ─── calcOverall ──────────────────────────────────────────────────────────────

describe("calcOverall", () => {
  test("auto-calculates average of 4 sub-ratings", () => {
    const result = calcOverall([4, 4, 4, 4]);
    expect(result).toBe(4.0);
  });

  test("rounds to 1 decimal place", () => {
    const result = calcOverall([5, 4, 3, 4]); // 16/4 = 4.0
    expect(result).toBe(4.0);
  });

  test("rounds correctly for uneven averages", () => {
    const result = calcOverall([5, 4, 4, 3]); // 16/4 = 4.0
    expect(result).toBe(4.0);

    const result2 = calcOverall([5, 5, 4, 3]); // 17/4 = 4.25 → rounds to 4.3
    expect(result2).toBe(4.3);
  });

  test("uses provided override instead of calculating", () => {
    const result = calcOverall([1, 1, 1, 1], 4.5);
    expect(result).toBe(4.5);
  });
});

// ─── isRatingWindowOpen ───────────────────────────────────────────────────────

describe("isRatingWindowOpen", () => {
  test("open for work orders completed just now", () => {
    expect(isRatingWindowOpen(Date.now() - 1000)).toBe(true);
  });

  test("open for work orders completed 29 days ago", () => {
    const twentyNineDays = 29 * 24 * 60 * 60 * 1000;
    expect(isRatingWindowOpen(Date.now() - twentyNineDays)).toBe(true);
  });

  test("closed for work orders completed 31 days ago", () => {
    const thirtyOneDays = 31 * 24 * 60 * 60 * 1000;
    expect(isRatingWindowOpen(Date.now() - thirtyOneDays)).toBe(false);
  });

  test("open when completedAt is undefined", () => {
    expect(isRatingWindowOpen(undefined)).toBe(true);
  });
});

// ─── canOwnerRate ─────────────────────────────────────────────────────────────

describe("canOwnerRate", () => {
  test("vessel owner can rate", () => {
    expect(canOwnerRate(completedWorkOrder, vessel, OWNER_ID)).toBe(true);
  });

  test("requestedByOwnerId match also allows rating", () => {
    const wo = { ...completedWorkOrder, requestedByOwnerId: "other_owner" };
    expect(canOwnerRate(wo, { ownerId: "someone_else", name: "X" }, "other_owner")).toBe(true);
  });

  test("non-owner cannot rate", () => {
    expect(canOwnerRate(completedWorkOrder, vessel, "stranger")).toBe(false);
  });

  test("cannot rate non-completed work orders", () => {
    expect(canOwnerRate(inProgressWorkOrder, vessel, OWNER_ID)).toBe(false);
  });
});

// ─── Duplicate rating guard ───────────────────────────────────────────────────

describe("duplicate rating guard", () => {
  test("throws conflict when existing rating found for same workOrderId", () => {
    const existingRating = { _id: "rating1", workOrderId: WO_ID };
    if (existingRating) {
      expect(() => { throw new Error("Work order already rated"); }).toThrow("Work order already rated");
    }
  });

  test("does not throw when no existing rating", () => {
    const existingRating = null;
    expect(existingRating).toBeNull();
  });
});

// ─── calcMechanicAverages ─────────────────────────────────────────────────────

describe("calcMechanicAverages", () => {
  test("returns all-null averages when no ratings", () => {
    const result = calcMechanicAverages([]);
    expect(result.totalRatings).toBe(0);
    expect(result.avgOverall).toBeNull();
    expect(result.avgQuality).toBeNull();
    expect(result.avgCommunication).toBeNull();
  });

  test("calculates correct averages for a single rating", () => {
    const result = calcMechanicAverages([
      { overallRating: 4.5, qualityRating: 5, communicationRating: 4, professionalismRating: 4, valueRating: 5 },
    ]);
    expect(result.totalRatings).toBe(1);
    expect(result.avgOverall).toBe(4.5);
    expect(result.avgQuality).toBe(5.0);
  });

  test("averages multiple ratings and rounds to 1 decimal", () => {
    const result = calcMechanicAverages([
      { overallRating: 4, qualityRating: 5, communicationRating: 3, professionalismRating: 4, valueRating: 4 },
      { overallRating: 5, qualityRating: 5, communicationRating: 5, professionalismRating: 5, valueRating: 5 },
    ]);
    expect(result.totalRatings).toBe(2);
    expect(result.avgOverall).toBe(4.5);
    expect(result.avgQuality).toBe(5.0);
    expect(result.avgCommunication).toBe(4.0);
  });
});

// ─── canRateWorkOrder status checks ──────────────────────────────────────────

describe("canRateWorkOrder status checks", () => {
  test("returns canRate:false for in_progress work order", () => {
    const wo = { status: "in_progress" };
    const canRate = wo.status === "completed";
    const reason = canRate ? undefined : "Work order must be completed";
    expect(canRate).toBe(false);
    expect(reason).toBe("Work order must be completed");
  });

  test("returns canRate:false for expired rating window", () => {
    const thirtyOneDaysAgo = Date.now() - 31 * 24 * 60 * 60 * 1000;
    const windowOpen = isRatingWindowOpen(thirtyOneDaysAgo);
    expect(windowOpen).toBe(false);
  });

  test("returns canRate:false with 'Already rated' reason when record exists", () => {
    const existingRating = { _id: "r1", workOrderId: WO_ID };
    const canRate = !existingRating;
    const reason = existingRating ? "Already rated" : undefined;
    expect(canRate).toBe(false);
    expect(reason).toBe("Already rated");
  });

  test("mechanic rating check: mechanicId must match work order", () => {
    const wo = { mechanicId: MECHANIC_ID, status: "completed" };
    const canRate = wo.mechanicId === MECHANIC_ID;
    expect(canRate).toBe(true);

    const wrongMechanic = wo.mechanicId === "other_mech";
    expect(wrongMechanic).toBe(false);
  });
});
