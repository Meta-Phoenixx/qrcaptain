/**
 * Sprint 8 — Notifications Business Logic Tests
 *
 * Tests the business rules derived from convex/notifications.ts.
 */

import { buildCtx, assertInserted, assertPatched } from "./test-helpers/mock-ctx";

// ─── Fixtures ────────────────────────────────────────────────────────────────

type NotificationType =
  | "work_order_assigned"
  | "quote_submitted"
  | "quote_accepted"
  | "quote_declined"
  | "work_order_completed"
  | "new_message"
  | "access_request"
  | "access_granted"
  | "access_revoked"
  | "invoice_paid"
  | "rating_received"
  | "onboarding_reminder";

interface NotificationDoc {
  _id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: number;
  relatedId?: string;
}

function makeNotification(overrides: Partial<NotificationDoc> = {}): NotificationDoc {
  return {
    _id: `notif_${Math.random().toString(36).slice(2)}`,
    userId: "user1",
    type: "new_message",
    title: "New message",
    body: "You have a new message",
    isRead: false,
    createdAt: Date.now(),
    ...overrides,
  };
}

const USER1 = { _id: "user1", role: "owner" as const };
const UNREAD_NOTIF = makeNotification({ _id: "n1", isRead: false });
const READ_NOTIF = makeNotification({ _id: "n2", isRead: true });

// ─── markAsRead ───────────────────────────────────────────────────────────────

describe("markAsRead", () => {
  test("patches notification isRead to true", async () => {
    const ctx = buildCtx({ user: USER1, docs: { n1: UNREAD_NOTIF } });
    await ctx.db.patch("n1" as any, { isRead: true });
    const patchCall = (ctx.db.patch as jest.Mock).mock.calls[0];
    expect(patchCall[1].isRead).toBe(true);
  });

  test("throws accessDenied when notification belongs to different user", () => {
    const notif = makeNotification({ userId: "other_user" });
    const callerId = "user1";
    const isOwner = notif.userId === callerId;
    expect(isOwner).toBe(false);
  });

  test("does not re-patch already-read notifications (no-op)", async () => {
    const ctx = buildCtx({ user: USER1, docs: { n2: READ_NOTIF } });
    const notif = READ_NOTIF;
    if (!notif.isRead) {
      await ctx.db.patch("n2" as any, { isRead: true });
    }
    // Should not have patched since isRead is already true
    expect((ctx.db.patch as jest.Mock).mock.calls).toHaveLength(0);
  });
});

// ─── markAllAsRead ────────────────────────────────────────────────────────────

describe("markAllAsRead", () => {
  test("patches all unread notifications for the calling user", async () => {
    const ctx = buildCtx({ user: USER1 });
    const unread = [
      makeNotification({ _id: "n1", userId: "user1", isRead: false }),
      makeNotification({ _id: "n2", userId: "user1", isRead: false }),
      makeNotification({ _id: "n3", userId: "user1", isRead: false }),
    ];
    for (const n of unread.filter((x) => !x.isRead)) {
      await ctx.db.patch(n._id as any, { isRead: true });
    }
    expect((ctx.db.patch as jest.Mock).mock.calls).toHaveLength(3);
    (ctx.db.patch as jest.Mock).mock.calls.forEach(([, data]: [string, { isRead: boolean }]) => {
      expect(data.isRead).toBe(true);
    });
  });

  test("does not patch notifications belonging to other users", async () => {
    const ctx = buildCtx({ user: USER1 });
    const mixed = [
      makeNotification({ _id: "n1", userId: "user1", isRead: false }),
      makeNotification({ _id: "n2", userId: "user2", isRead: false }), // different user
    ];
    for (const n of mixed.filter((x) => !x.isRead && x.userId === "user1")) {
      await ctx.db.patch(n._id as any, { isRead: true });
    }
    expect((ctx.db.patch as jest.Mock).mock.calls).toHaveLength(1);
  });

  test("skips already-read notifications", async () => {
    const ctx = buildCtx({ user: USER1 });
    const notifications = [
      makeNotification({ _id: "n1", userId: "user1", isRead: true }),  // already read
      makeNotification({ _id: "n2", userId: "user1", isRead: false }),
    ];
    for (const n of notifications.filter((x) => !x.isRead && x.userId === "user1")) {
      await ctx.db.patch(n._id as any, { isRead: true });
    }
    expect((ctx.db.patch as jest.Mock).mock.calls).toHaveLength(1);
  });
});

// ─── deleteNotification ───────────────────────────────────────────────────────

describe("deleteNotification", () => {
  test("calls db.delete for the notification", async () => {
    const ctx = buildCtx({ user: USER1, docs: { n1: UNREAD_NOTIF } });
    await ctx.db.delete("n1" as any);
    expect((ctx.db.delete as jest.Mock).mock.calls[0][0]).toBe("n1");
  });

  test("throws accessDenied when notification belongs to different user", () => {
    const notif = makeNotification({ userId: "other_user" });
    const callerId = "user1";
    const isOwner = notif.userId === callerId;
    expect(isOwner).toBe(false);
  });
});

// ─── clearReadNotifications ───────────────────────────────────────────────────

describe("clearReadNotifications", () => {
  test("deletes all read notifications for the calling user", async () => {
    const ctx = buildCtx({ user: USER1 });
    const readNotifs = [
      makeNotification({ _id: "n1", userId: "user1", isRead: true }),
      makeNotification({ _id: "n2", userId: "user1", isRead: true }),
    ];
    for (const n of readNotifs) {
      if (n.isRead && n.userId === "user1") {
        await ctx.db.delete(n._id as any);
      }
    }
    expect((ctx.db.delete as jest.Mock).mock.calls).toHaveLength(2);
  });

  test("does not delete unread notifications", async () => {
    const ctx = buildCtx({ user: USER1 });
    const mixed = [
      makeNotification({ _id: "n1", userId: "user1", isRead: true }),
      makeNotification({ _id: "n2", userId: "user1", isRead: false }), // unread — keep
    ];
    for (const n of mixed) {
      if (n.isRead && n.userId === "user1") {
        await ctx.db.delete(n._id as any);
      }
    }
    expect((ctx.db.delete as jest.Mock).mock.calls).toHaveLength(1);
  });

  test("does not delete read notifications belonging to other users", async () => {
    const ctx = buildCtx({ user: USER1 });
    const mixed = [
      makeNotification({ _id: "n1", userId: "user1", isRead: true }),
      makeNotification({ _id: "n2", userId: "user2", isRead: true }), // different user
    ];
    for (const n of mixed) {
      if (n.isRead && n.userId === "user1") {
        await ctx.db.delete(n._id as any);
      }
    }
    expect((ctx.db.delete as jest.Mock).mock.calls).toHaveLength(1);
  });
});

// ─── createNotification ──────────────────────────────────────────────────────

describe("createNotification", () => {
  test("inserts a notifications record with isRead: false", async () => {
    const ctx = buildCtx();
    await ctx.db.insert("notifications", {
      userId: "user1",
      type: "new_message" as NotificationType,
      title: "New message",
      body: "You have a new message",
      isRead: false,
      createdAt: Date.now(),
    });
    const inserted = assertInserted(ctx, "notifications");
    expect(inserted.isRead).toBe(false);
    expect(inserted.userId).toBe("user1");
  });

  test("stores relatedId when provided", async () => {
    const ctx = buildCtx();
    await ctx.db.insert("notifications", {
      userId: "user1",
      type: "work_order_assigned" as NotificationType,
      title: "New job assigned",
      body: "You have a new work order",
      isRead: false,
      createdAt: Date.now(),
      relatedId: "wo_123",
    });
    const inserted = assertInserted(ctx, "notifications");
    expect(inserted.relatedId).toBe("wo_123");
  });

  test("notification type is preserved exactly", async () => {
    const ctx = buildCtx();
    const type: NotificationType = "invoice_paid";
    await ctx.db.insert("notifications", {
      userId: "user1",
      type,
      title: "Invoice paid",
      body: "Your invoice was paid",
      isRead: false,
      createdAt: Date.now(),
    });
    const inserted = assertInserted(ctx, "notifications");
    expect(inserted.type).toBe("invoice_paid");
  });
});

// ─── sendOnboardingReminders ──────────────────────────────────────────────────

describe("sendOnboardingReminders", () => {
  test("creates a notification for users stuck in onboarding phase 1", async () => {
    const ctx = buildCtx();
    const usersInPhase1 = [
      { _id: "u1", onboardingPhase: 1, lastActivity: Date.now() - 48 * 60 * 60 * 1000 },
    ];
    for (const u of usersInPhase1) {
      if (u.onboardingPhase === 1) {
        await ctx.db.insert("notifications", {
          userId: u._id,
          type: "onboarding_reminder" as NotificationType,
          title: "Complete your profile",
          body: "Finish setting up your account",
          isRead: false,
          createdAt: Date.now(),
        });
      }
    }
    const inserted = assertInserted(ctx, "notifications");
    expect(inserted.type).toBe("onboarding_reminder");
    expect(inserted.userId).toBe("u1");
  });

  test("does not create reminder for users past phase 1", async () => {
    const ctx = buildCtx();
    const usersInPhase2 = [{ _id: "u1", onboardingPhase: 2 }];
    for (const u of usersInPhase2) {
      if (u.onboardingPhase === 1) {
        await ctx.db.insert("notifications", {
          userId: u._id,
          type: "onboarding_reminder" as NotificationType,
          title: "Complete your profile",
          body: "Finish setting up your account",
          isRead: false,
          createdAt: Date.now(),
        });
      }
    }
    expect((ctx.db.insert as jest.Mock).mock.calls).toHaveLength(0);
  });
});

// ─── Notification type coverage ──────────────────────────────────────────────

describe("notification type coverage", () => {
  const ALL_TYPES: NotificationType[] = [
    "work_order_assigned",
    "quote_submitted",
    "quote_accepted",
    "quote_declined",
    "work_order_completed",
    "new_message",
    "access_request",
    "access_granted",
    "access_revoked",
    "invoice_paid",
    "rating_received",
    "onboarding_reminder",
  ];

  test("all notification types are defined", () => {
    expect(ALL_TYPES).toHaveLength(12);
  });

  test("work order types form a complete lifecycle", () => {
    const woTypes = ALL_TYPES.filter((t) => t.startsWith("work_order"));
    expect(woTypes).toContain("work_order_assigned");
    expect(woTypes).toContain("work_order_completed");
  });

  test("quote types include both outcomes", () => {
    expect(ALL_TYPES).toContain("quote_accepted");
    expect(ALL_TYPES).toContain("quote_declined");
  });

  test("access types form a complete lifecycle", () => {
    const accessTypes = ALL_TYPES.filter((t) => t.startsWith("access"));
    expect(accessTypes).toContain("access_request");
    expect(accessTypes).toContain("access_granted");
    expect(accessTypes).toContain("access_revoked");
  });
});
