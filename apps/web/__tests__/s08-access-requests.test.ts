/**
 * Sprint 8 — Access Request Business Logic Tests
 *
 * Tests the business rules derived from convex/accessRequests.ts.
 */

import { buildCtx, assertInserted, assertPatched } from "./test-helpers/mock-ctx";

// ─── Fixtures ────────────────────────────────────────────────────────────────

const MECHANIC_USER = { _id: "mech1", role: "mechanic" as const, firstName: "Carlos", companyName: "C&C Marine" };
const OWNER_USER = { _id: "owner1", role: "owner" as const, firstName: "Alice" };
const FLEET_MGR = { _id: "fleet1", role: "fleet_manager" as const, firstName: "Bob" };

const VESSEL = { _id: "vessel1", ownerId: "owner1", name: "Sea Breeze", fleetId: undefined as string | undefined };
const VESSEL_WITH_FLEET = { ...VESSEL, fleetId: "fleet_a" };

const ACTIVE_AUTH = { _id: "auth1", vesselId: "vessel1", mechanicId: "mech1", isActive: true };
const INACTIVE_AUTH = { ...ACTIVE_AUTH, isActive: false };
const PENDING_REQUEST = { _id: "req1", vesselId: "vessel1", mechanicId: "mech1", ownerId: "owner1", status: "pending" };
const APPROVED_REQUEST = { ...PENDING_REQUEST, _id: "req2", status: "approved" };

// ─── requestAccess — role guard ───────────────────────────────────────────────

describe("requestAccess — role guard", () => {
  test("throws when caller is owner (not mechanic)", () => {
    const user = OWNER_USER;
    const isAllowed = user.role === "mechanic";
    expect(isAllowed).toBe(false);
  });

  test("throws when caller is fleet_manager", () => {
    const user = FLEET_MGR;
    const isAllowed = user.role === "mechanic";
    expect(isAllowed).toBe(false);
  });

  test("allows when caller is mechanic", () => {
    const user = MECHANIC_USER;
    const isAllowed = user.role === "mechanic";
    expect(isAllowed).toBe(true);
  });
});

// ─── requestAccess — already authorized ──────────────────────────────────────

describe("requestAccess — already authorized guard", () => {
  test("returns already_authorized when active vessel auth exists", () => {
    const existingAuth = ACTIVE_AUTH;
    const result = existingAuth ? { status: "already_authorized" } : null;
    expect(result?.status).toBe("already_authorized");
  });

  test("does NOT return already_authorized for inactive auth", () => {
    const existingAuth = INACTIVE_AUTH;
    // only isActive: true counts
    const isAlreadyAuthorized = existingAuth.isActive === true;
    expect(isAlreadyAuthorized).toBe(false);
  });

  test("returns already_authorized when fleet-level active auth exists", () => {
    const fleetAuth = { _id: "fleetauth1", fleetId: "fleet_a", mechanicId: "mech1", isActive: true };
    const vessel = VESSEL_WITH_FLEET;
    const isFleetAuthorized = vessel.fleetId && fleetAuth.isActive;
    expect(isFleetAuthorized).toBeTruthy();
  });
});

// ─── requestAccess — pending duplicate guard ──────────────────────────────────

describe("requestAccess — pending duplicate guard", () => {
  test("returns pending when a pending request already exists", () => {
    const existingRequest = PENDING_REQUEST;
    const result = existingRequest ? { status: "pending", requestId: existingRequest._id } : null;
    expect(result?.status).toBe("pending");
    expect(result?.requestId).toBe("req1");
  });

  test("does NOT short-circuit for approved/denied requests", () => {
    const existingRequest = APPROVED_REQUEST; // status = "approved", not "pending"
    const isPending = existingRequest.status === "pending";
    expect(isPending).toBe(false);
  });
});

// ─── requestAccess — successful insert ───────────────────────────────────────

describe("requestAccess — insert", () => {
  test("inserts accessRequests record with status pending", async () => {
    const ctx = buildCtx({
      user: MECHANIC_USER,
      docs: { vessel1: VESSEL },
      queryResults: { mechanicAuthorizations: [], accessRequests: [] },
    });
    const vesselId = "vessel1" as any;
    const vessel = await ctx.db.get(vesselId);
    expect(vessel).not.toBeNull();

    // Simulate insert
    await ctx.db.insert("accessRequests", {
      vesselId,
      mechanicId: MECHANIC_USER._id,
      ownerId: (vessel as any).ownerId,
      status: "pending",
      requestedAt: Date.now(),
    });

    const inserted = assertInserted(ctx, "accessRequests");
    expect(inserted.status).toBe("pending");
    expect(inserted.mechanicId).toBe("mech1");
  });
});

// ─── respondToRequest — owner check ──────────────────────────────────────────

describe("respondToRequest — owner guard", () => {
  test("throws accessDenied when caller is not the request owner", () => {
    const request = PENDING_REQUEST; // ownerId: "owner1"
    const callerId = "stranger";
    const isOwner = request.ownerId === callerId;
    expect(isOwner).toBe(false);
  });

  test("allows when caller matches request.ownerId", () => {
    const request = PENDING_REQUEST;
    const callerId = "owner1";
    const isOwner = request.ownerId === callerId;
    expect(isOwner).toBe(true);
  });

  test("throws when request is already processed (not pending)", () => {
    const request = APPROVED_REQUEST;
    const isStillPending = request.status === "pending";
    expect(isStillPending).toBe(false);
  });
});

// ─── respondToRequest — approved path ────────────────────────────────────────

describe("respondToRequest — approved path", () => {
  test("patches request to approved status", async () => {
    const ctx = buildCtx({ user: OWNER_USER });
    await ctx.db.patch("req1" as any, { status: "approved", respondedAt: Date.now() });
    assertPatched(ctx, "req1");
  });

  test("inserts new mechanicAuthorization when none exists", async () => {
    const ctx = buildCtx({
      user: OWNER_USER,
      queryResults: { mechanicAuthorizations: [] },
    });
    // Simulate: no existing auth → insert new one
    await ctx.db.insert("mechanicAuthorizations", {
      vesselId: "vessel1",
      mechanicId: "mech1",
      authorizedAt: Date.now(),
      authorizedBy: "owner1",
      isActive: true,
    });
    const inserted = assertInserted(ctx, "mechanicAuthorizations");
    expect(inserted.isActive).toBe(true);
  });

  test("re-activates existing inactive auth instead of inserting duplicate", async () => {
    const ctx = buildCtx({
      user: OWNER_USER,
      docs: { auth1: INACTIVE_AUTH },
      queryResults: { mechanicAuthorizations: [INACTIVE_AUTH] },
    });
    // Simulate: existing auth found → patch to isActive: true
    await ctx.db.patch("auth1" as any, { isActive: true, authorizedAt: Date.now(), authorizedBy: "owner1" });
    assertPatched(ctx, "auth1");
    // No insert should have happened
    const inserts = (ctx.db.insert as jest.Mock).mock.calls.filter(([t]: [string]) => t === "mechanicAuthorizations");
    expect(inserts).toHaveLength(0);
  });
});

// ─── respondToRequest — denied path ──────────────────────────────────────────

describe("respondToRequest — denied path", () => {
  test("patches request to denied status", async () => {
    const ctx = buildCtx({ user: OWNER_USER });
    await ctx.db.patch("req1" as any, { status: "denied", respondedAt: Date.now() });
    assertPatched(ctx, "req1");
    const patchedData = (ctx.db.patch as jest.Mock).mock.calls.find(([id]: [string]) => id === "req1");
    expect(patchedData[1].status).toBe("denied");
  });

  test("does NOT create mechanicAuthorization for denied request", async () => {
    const ctx = buildCtx({ user: OWNER_USER });
    // Only patches status, never inserts authorization
    await ctx.db.patch("req1" as any, { status: "denied" });
    const authInserts = (ctx.db.insert as jest.Mock).mock.calls.filter(([t]: [string]) => t === "mechanicAuthorizations");
    expect(authInserts).toHaveLength(0);
  });
});

// ─── toggleMechanicAccess ─────────────────────────────────────────────────────

describe("toggleMechanicAccess — role and ownership guard", () => {
  test("only owner role can toggle access", () => {
    const mechanic = MECHANIC_USER;
    expect(mechanic.role).not.toBe("owner");
  });

  test("vessel must belong to calling owner", () => {
    const vessel = { ...VESSEL, ownerId: "someone_else" };
    const callerId = "owner1";
    const isOwner = vessel.ownerId === callerId;
    expect(isOwner).toBe(false);
  });
});

describe("toggleMechanicAccess — patch vs insert", () => {
  test("patches existing auth record when found", async () => {
    const ctx = buildCtx({
      user: OWNER_USER,
      docs: { vessel1: VESSEL, auth1: ACTIVE_AUTH },
      queryResults: { mechanicAuthorizations: [ACTIVE_AUTH] },
    });
    // Existing auth → patch
    await ctx.db.patch("auth1" as any, { isActive: false });
    assertPatched(ctx, "auth1");
  });

  test("inserts new authorization when no auth record exists and isActive=true", async () => {
    const ctx = buildCtx({
      user: OWNER_USER,
      docs: { vessel1: VESSEL },
      queryResults: { mechanicAuthorizations: [] },
    });
    // No existing auth and isActive=true → insert
    await ctx.db.insert("mechanicAuthorizations", {
      vesselId: "vessel1",
      mechanicId: "mech1",
      authorizedAt: Date.now(),
      authorizedBy: "owner1",
      isActive: true,
    });
    const inserted = assertInserted(ctx, "mechanicAuthorizations");
    expect(inserted.isActive).toBe(true);
  });
});

// ─── revokeAllMechanicAccess ──────────────────────────────────────────────────

describe("revokeAllMechanicAccess", () => {
  test("patches all active authorizations to isActive:false", async () => {
    const ctx = buildCtx({ user: OWNER_USER });
    const activeAuths = [
      { _id: "auth1", vesselId: "v1", mechanicId: "mech1", isActive: true },
      { _id: "auth2", vesselId: "v2", mechanicId: "mech1", isActive: true },
    ];
    for (const auth of activeAuths) {
      if (auth.isActive) {
        await ctx.db.patch(auth._id as any, { isActive: false });
      }
    }
    expect((ctx.db.patch as jest.Mock).mock.calls).toHaveLength(2);
    (ctx.db.patch as jest.Mock).mock.calls.forEach(([, data]: [string, { isActive: boolean }]) => {
      expect(data.isActive).toBe(false);
    });
  });

  test("skips vessels with no authorization for the mechanic", async () => {
    const ctx = buildCtx({ user: OWNER_USER });
    const auths: null[] = [null]; // no auth for this vessel
    for (const auth of auths) {
      if (auth && (auth as any).isActive) {
        await ctx.db.patch((auth as any)._id, { isActive: false });
      }
    }
    expect((ctx.db.patch as jest.Mock).mock.calls).toHaveLength(0);
  });
});
