import { v } from "convex/values";
import { query, mutation, internalMutation, internalQuery } from "./_generated/server";
import { getAuthenticatedUser, requireAuth, requireRole, requireAdmin } from "./lib/auth";
import { logAudit, AuditAction } from "./lib/audit";
import { Errors } from "./lib/errors";

declare const process: { env: Record<string, string | undefined> };

// Check if an email is already registered (used during sign-up to prevent silent sign-in).
// Intentionally public — must work before the caller has an account or session.
// Returns boolean only; no PII is exposed.
export const emailExists = query({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    if (!args.email) return false;
    // Check both exact case and lowercased since we don't normalize on write
    const exactMatch = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .first();
    if (exactMatch) return true;
    const lowerMatch = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", args.email.toLowerCase()))
      .first();
    return !!lowerMatch;
  },
});

// Get the current authenticated user.
// When an admin is impersonating another user, returns the impersonated user's
// profile with an extra `_impersonating: true` flag so the UI can show a banner.
// Write mutations always authenticate as the real admin — impersonation is read-only.
export const currentUser = query({
  args: {},
  handler: async (ctx) => {
    const realUser = await getAuthenticatedUser(ctx);
    if (!realUser) return null;
    if (realUser.role === "admin" && realUser.impersonatingAs) {
      const target = await ctx.db.get(realUser.impersonatingAs);
      if (target) {
        return { ...target, _impersonating: true, _realAdminId: realUser._id } as typeof target & {
          _impersonating: boolean;
          _realAdminId: string;
        };
      }
    }
    return realUser;
  },
});

// Seed an admin user — internal only, not client-callable.
// Run via Convex dashboard or CLI with --run flag on the action wrapper.
export const seedAdmin = internalMutation({
  args: {},
  handler: async (ctx) => {
    // Check if admin already exists
    const existingAdmin = await ctx.db
      .query("users")
      .filter((q) => q.eq(q.field("email"), "admin@meta-phoenix.io"))
      .first();

    if (existingAdmin) {
      // Update to admin role if not already
      if (existingAdmin.role !== "admin") {
        await ctx.db.patch(existingAdmin._id, { role: "admin" });
      }
      return { message: "Admin user already exists", userId: existingAdmin._id };
    }

    // Create new admin user
    const userId = await ctx.db.insert("users", {
      email: "admin@meta-phoenix.io",
      name: "Admin",
      firstName: "System",
      lastName: "Administrator",
      role: "admin",
      isActive: true,
    });

    return {
      message: "Admin user created. Sign up with email: admin@meta-phoenix.io to set password",
      userId
    };
  },
});

// Update a user's role to admin — requires the caller to already be an admin.
export const promoteToAdmin = mutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const { userId: actorId } = await requireAdmin(ctx);

    const targets = await ctx.db
      .query("users")
      .filter((q) => q.eq(q.field("email"), args.email))
      .collect();

    if (targets.length === 0) {
      throw Errors.notFound("User");
    }

    const updated = [];
    for (const target of targets) {
      const before = { role: target.role };
      await ctx.db.patch(target._id, { role: "admin" });
      updated.push(target._id);

      await logAudit(ctx, {
        action: "admin.user_promoted",
        actorId,
        targetId: target._id,
        targetType: "users",
        before,
        after: { role: "admin" },
      });
    }

    return { message: `Promoted ${updated.length} user(s) to admin`, userIds: updated };
  },
});

// Admin: change any user's role (including promoting to admin)
export const adminChangeUserRole = mutation({
  args: {
    targetUserId: v.id("users"),
    newRole: v.union(
      v.literal("owner"),
      v.literal("mechanic"),
      v.literal("fleet_manager"),
      v.literal("admin"),
    ),
  },
  handler: async (ctx, args) => {
    const { userId: actorId } = await requireAdmin(ctx);

    const target = await ctx.db.get(args.targetUserId);
    if (!target) throw Errors.notFound("User");

    const before = { role: target.role };
    await ctx.db.patch(args.targetUserId, { role: args.newRole });

    await logAudit(ctx, {
      action: "admin.user_role_changed" as const,
      actorId,
      targetId: args.targetUserId,
      targetType: "users",
      before,
      after: { role: args.newRole },
    });

    return { success: true, previousRole: target.role, newRole: args.newRole };
  },
});

export const adminDeleteUser = mutation({
  args: { targetUserId: v.id("users") },
  handler: async (ctx, args) => {
    const { userId: actorId } = await requireAdmin(ctx);

    const target = await ctx.db.get(args.targetUserId);
    if (!target) throw Errors.notFound("User");
    if (target._id === actorId) throw new Error("Cannot delete your own account");

    const before = { email: target.email, role: target.role };

    await ctx.db.delete(args.targetUserId);

    await logAudit(ctx, {
      action: "admin.user_deleted" as AuditAction,
      actorId,
      targetId: args.targetUserId,
      targetType: "users",
      before,
    });

    return { success: true };
  },
});

// Create a new user profile (called during sign up)
export const createProfile = internalMutation({
  args: {
    userId: v.id("users"),
    email: v.string(),
    firstName: v.string(),
    lastName: v.string(),
    role: v.union(
      v.literal("admin"),
      v.literal("owner"),
      v.literal("mechanic"),
      v.literal("fleet_manager"),
      v.literal("captain")
    ),
  },
  handler: async (ctx, args) => {
    // Check if user already exists
    const existing = await ctx.db.get(args.userId);
    if (existing) return existing._id;

    // Create the user profile
    await ctx.db.patch(args.userId, {
      email: args.email,
      firstName: args.firstName,
      lastName: args.lastName,
      role: args.role,
      isActive: true,
    });

    return args.userId;
  },
});

// Update user profile
export const updateProfile = mutation({
  args: {
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    phone: v.optional(v.string()),
    companyName: v.optional(v.string()),
    licenseNumber: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { userId } = await requireAuth(ctx);

    const updates: Record<string, string | undefined> = {};
    if (args.firstName !== undefined) updates.firstName = args.firstName;
    if (args.lastName !== undefined) updates.lastName = args.lastName;
    if (args.phone !== undefined) updates.phone = args.phone;
    if (args.companyName !== undefined) updates.companyName = args.companyName;
    if (args.licenseNumber !== undefined)
      updates.licenseNumber = args.licenseNumber;

    await ctx.db.patch(userId, updates);
    return { success: true };
  },
});

// Get all users (admin only)
export const listUsers = query({
  args: {
    role: v.optional(
      v.union(v.literal("admin"), v.literal("owner"), v.literal("mechanic"))
    ),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user || user.role !== "admin") return [];

    if (args.role) {
      return await ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", args.role!))
        .collect();
    }

    return await ctx.db.query("users").collect();
  },
});

// Get a mechanic's profile with their rating
export const getMechanicProfile = query({
  args: { mechanicId: v.id("users") },
  handler: async (ctx, args) => {
    const caller = await getAuthenticatedUser(ctx);
    if (!caller) return null;

    const mechanic = await ctx.db.get(args.mechanicId);
    if (!mechanic || mechanic.role !== "mechanic") {
      return null;
    }

    // Get all ratings for this mechanic
    const ratings = await ctx.db
      .query("ratings")
      .withIndex("by_mechanic", (q) => q.eq("mechanicId", args.mechanicId))
      .collect();

    const avgRating =
      ratings.length > 0
        ? ratings.reduce((sum, r) => sum + r.rating, 0) / ratings.length
        : 0;

    return {
      ...mechanic,
      avgRating,
      totalRatings: ratings.length,
    };
  },
});

// ============ MECHANIC ONBOARDING ============

// Check if mechanic has completed onboarding
export const getMechanicOnboardingStatus = query({
  args: {},
  handler: async (ctx) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user || user.role !== "mechanic") return null;

    // Check what required fields are missing
    const requiredFields = {
      companyName: !!user.companyName,
      phone: !!user.phone,
      businessYearsInOperation: user.businessYearsInOperation !== undefined,
      businessLicenseNumber: !!user.businessLicenseNumber,
      businessAddress: !!user.businessAddress,
      serviceAreas: !!(user.serviceAreas && user.serviceAreas.length > 0),
      serviceTypes: !!(user.serviceTypes && user.serviceTypes.length > 0),
      hoursOfOperation: !!user.hoursOfOperation,
    };

    const completedCount = Object.values(requiredFields).filter(Boolean).length;
    const totalRequired = Object.keys(requiredFields).length;

    return {
      isCompleted: user.onboardingCompleted === true,
      wasSkipped: user.onboardingSkippedAt !== undefined,
      completedAt: user.onboardingCompletedAt,
      skippedAt: user.onboardingSkippedAt,
      requiredFields,
      completedCount,
      totalRequired,
      progressPercent: Math.round((completedCount / totalRequired) * 100),
    };
  },
});

// Complete mechanic onboarding with all required data
export const completeMechanicOnboarding = mutation({
  args: {
    // Required fields
    businessYearsInOperation: v.number(),
    businessLicenseNumber: v.string(),
    businessAddress: v.object({
      street: v.string(),
      city: v.string(),
      state: v.string(),
      zipCode: v.string(),
      country: v.optional(v.string()),
    }),
    serviceAreas: v.array(v.string()),
    serviceTypes: v.array(v.string()),
    hoursOfOperation: v.object({
      monday: v.optional(v.object({ open: v.string(), close: v.string(), closed: v.optional(v.boolean()) })),
      tuesday: v.optional(v.object({ open: v.string(), close: v.string(), closed: v.optional(v.boolean()) })),
      wednesday: v.optional(v.object({ open: v.string(), close: v.string(), closed: v.optional(v.boolean()) })),
      thursday: v.optional(v.object({ open: v.string(), close: v.string(), closed: v.optional(v.boolean()) })),
      friday: v.optional(v.object({ open: v.string(), close: v.string(), closed: v.optional(v.boolean()) })),
      saturday: v.optional(v.object({ open: v.string(), close: v.string(), closed: v.optional(v.boolean()) })),
      sunday: v.optional(v.object({ open: v.string(), close: v.string(), closed: v.optional(v.boolean()) })),
    }),
    // Optional fields
    certifications: v.optional(v.array(v.string())),
    googleMyBusinessUrl: v.optional(v.string()),
    websiteUrl: v.optional(v.string()),
    isInsured: v.optional(v.boolean()),
    isBonded: v.optional(v.boolean()),
    specializations: v.optional(v.array(v.string())),
    hasMobileCapabilities: v.optional(v.boolean()),
    languagesSpoken: v.optional(v.array(v.string())),
    bio: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { userId } = await requireRole(ctx, "mechanic");

    // Update user with onboarding data
    await ctx.db.patch(userId, {
      businessYearsInOperation: args.businessYearsInOperation,
      businessLicenseNumber: args.businessLicenseNumber,
      businessAddress: args.businessAddress,
      serviceAreas: args.serviceAreas,
      serviceTypes: args.serviceTypes,
      hoursOfOperation: args.hoursOfOperation,
      certifications: args.certifications,
      googleMyBusinessUrl: args.googleMyBusinessUrl,
      websiteUrl: args.websiteUrl,
      isInsured: args.isInsured,
      isBonded: args.isBonded,
      specializations: args.specializations,
      hasMobileCapabilities: args.hasMobileCapabilities,
      languagesSpoken: args.languagesSpoken,
      bio: args.bio,
      onboardingCompleted: true,
      onboardingCompletedAt: Date.now(),
    });

    return { success: true };
  },
});

// Skip onboarding (still allows profile access but restricts features)
export const skipMechanicOnboarding = mutation({
  args: {},
  handler: async (ctx) => {
    const { userId } = await requireRole(ctx, "mechanic");

    await ctx.db.patch(userId, {
      onboardingSkippedAt: Date.now(),
    });

    return { success: true };
  },
});

// Update mechanic profile (for editing after onboarding)
export const updateMechanicProfile = mutation({
  args: {
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    companyName: v.optional(v.string()),
    phone: v.optional(v.string()),
    businessYearsInOperation: v.optional(v.number()),
    businessLicenseNumber: v.optional(v.string()),
    businessAddress: v.optional(v.object({
      street: v.string(),
      city: v.string(),
      state: v.string(),
      zipCode: v.string(),
      country: v.optional(v.string()),
    })),
    serviceAreas: v.optional(v.array(v.string())),
    serviceTypes: v.optional(v.array(v.string())),
    hoursOfOperation: v.optional(v.object({
      monday: v.optional(v.object({ open: v.string(), close: v.string(), closed: v.optional(v.boolean()) })),
      tuesday: v.optional(v.object({ open: v.string(), close: v.string(), closed: v.optional(v.boolean()) })),
      wednesday: v.optional(v.object({ open: v.string(), close: v.string(), closed: v.optional(v.boolean()) })),
      thursday: v.optional(v.object({ open: v.string(), close: v.string(), closed: v.optional(v.boolean()) })),
      friday: v.optional(v.object({ open: v.string(), close: v.string(), closed: v.optional(v.boolean()) })),
      saturday: v.optional(v.object({ open: v.string(), close: v.string(), closed: v.optional(v.boolean()) })),
      sunday: v.optional(v.object({ open: v.string(), close: v.string(), closed: v.optional(v.boolean()) })),
    })),
    certifications: v.optional(v.array(v.string())),
    googleMyBusinessUrl: v.optional(v.string()),
    websiteUrl: v.optional(v.string()),
    isInsured: v.optional(v.boolean()),
    isBonded: v.optional(v.boolean()),
    specializations: v.optional(v.array(v.string())),
    hasMobileCapabilities: v.optional(v.boolean()),
    languagesSpoken: v.optional(v.array(v.string())),
    bio: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { userId } = await requireRole(ctx, "mechanic");

    // Filter out undefined values
    const updates: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(args)) {
      if (value !== undefined) {
        updates[key] = value;
      }
    }

    await ctx.db.patch(userId, updates);

    // Check if all required fields are now filled (auto-complete onboarding)
    const updatedUser = await ctx.db.get(userId);
    if (updatedUser && !updatedUser.onboardingCompleted) {
      const hasAllRequired =
        updatedUser.companyName &&
        updatedUser.phone &&
        updatedUser.businessYearsInOperation !== undefined &&
        updatedUser.businessLicenseNumber &&
        updatedUser.businessAddress &&
        updatedUser.serviceAreas && updatedUser.serviceAreas.length > 0 &&
        updatedUser.serviceTypes && updatedUser.serviceTypes.length > 0 &&
        updatedUser.hoursOfOperation;

      if (hasAllRequired) {
        await ctx.db.patch(userId, {
          onboardingCompleted: true,
          onboardingCompletedAt: Date.now(),
        });
      }
    }

    return { success: true };
  },
});

// ============ OWNER ONBOARDING ============

// Check if owner has completed onboarding
export const getOwnerOnboardingStatus = query({
  args: {},
  handler: async (ctx) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user || user.role !== "owner") return null;
    const userId = user._id;

    // Check what required fields are filled
    const requiredFields = {
      firstName: !!user.firstName,
      lastName: !!user.lastName,
      phone: !!user.phone,
      address: !!user.address,
    };

    // Check if they have at least one vessel
    const vessels = await ctx.db
      .query("vessels")
      .withIndex("by_owner", (q) => q.eq("ownerId", userId))
      .collect();

    const hasVessel = vessels.length > 0;

    const profileComplete = Object.values(requiredFields).every(Boolean);
    const completedCount = Object.values(requiredFields).filter(Boolean).length;
    const totalRequired = Object.keys(requiredFields).length;

    return {
      isCompleted: user.onboardingCompleted === true,
      wasSkipped: user.onboardingSkippedAt !== undefined,
      completedAt: user.onboardingCompletedAt,
      skippedAt: user.onboardingSkippedAt,
      requiredFields,
      profileComplete,
      hasVessel,
      vesselCount: vessels.length,
      completedCount,
      totalRequired,
      progressPercent: Math.round((completedCount / totalRequired) * 100),
    };
  },
});

// Complete owner profile onboarding
export const completeOwnerOnboarding = mutation({
  args: {
    firstName: v.string(),
    lastName: v.string(),
    phone: v.string(),
    address: v.object({
      street: v.string(),
      city: v.string(),
      state: v.string(),
      zipCode: v.string(),
      country: v.optional(v.string()),
    }),
  },
  handler: async (ctx, args) => {
    const { userId } = await requireRole(ctx, "owner");

    // Update user with onboarding data
    await ctx.db.patch(userId, {
      firstName: args.firstName,
      lastName: args.lastName,
      phone: args.phone,
      address: args.address,
      onboardingCompleted: true,
      onboardingCompletedAt: Date.now(),
    });

    return { success: true };
  },
});

// Complete fleet manager onboarding
export const completeFleetManagerOnboarding = mutation({
  args: {
    firstName: v.string(),
    lastName: v.string(),
    phone: v.string(),
    companyName: v.string(),
    businessAddress: v.object({
      street: v.string(),
      city: v.string(),
      state: v.string(),
      zipCode: v.string(),
      country: v.optional(v.string()),
    }),
    taxExempt: v.boolean(),
    exemptionCertificateNumber: v.optional(v.string()),
    exemptionEffectiveDate: v.optional(v.number()),
    exemptionExpirationDate: v.optional(v.number()),
    exemptionCategory: v.optional(v.string()),
    companyLogoStorageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const { userId } = await requireAuth(ctx);
    const user = await ctx.db.get(userId);
    if (!user || user.role !== "fleet_manager") throw new Error("Access denied");

    const patch: Record<string, any> = {
      firstName: args.firstName,
      lastName: args.lastName,
      phone: args.phone,
      companyName: args.companyName,
      businessAddress: args.businessAddress,
      taxExempt: args.taxExempt,
      onboardingCompleted: true,
      onboardingCompletedAt: Date.now(),
    };

    if (args.companyLogoStorageId) {
      patch.companyLogoStorageId = args.companyLogoStorageId;
    }

    if (args.taxExempt) {
      patch.exemptionCertificateNumber = args.exemptionCertificateNumber;
      patch.exemptionEffectiveDate = args.exemptionEffectiveDate;
      patch.exemptionExpirationDate = args.exemptionExpirationDate;
      patch.exemptionCategory = args.exemptionCategory;
    }

    await ctx.db.patch(userId, patch);
    return { success: true };
  },
});

// Skip owner onboarding
export const skipOwnerOnboarding = mutation({
  args: {},
  handler: async (ctx) => {
    const { userId } = await requireRole(ctx, "owner");

    await ctx.db.patch(userId, {
      onboardingSkippedAt: Date.now(),
    });

    return { success: true };
  },
});

// Update owner profile
export const updateOwnerProfile = mutation({
  args: {
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    phone: v.optional(v.string()),
    address: v.optional(v.object({
      street: v.string(),
      city: v.string(),
      state: v.string(),
      zipCode: v.string(),
      country: v.optional(v.string()),
    })),
  },
  handler: async (ctx, args) => {
    const { userId } = await requireRole(ctx, "owner", "fleet_manager");

    // Filter out undefined values
    const updates: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(args)) {
      if (value !== undefined) {
        updates[key] = value;
      }
    }

    await ctx.db.patch(userId, updates);

    // Check if all required fields are now filled (auto-complete onboarding)
    const updatedUser = await ctx.db.get(userId);
    if (updatedUser && !updatedUser.onboardingCompleted) {
      const hasAllRequired =
        updatedUser.firstName &&
        updatedUser.lastName &&
        updatedUser.phone &&
        updatedUser.address;

      if (hasAllRequired) {
        await ctx.db.patch(userId, {
          onboardingCompleted: true,
          onboardingCompletedAt: Date.now(),
        });
      }
    }

    return { success: true };
  },
});

// ============ ADMIN STATS ============

// Get admin statistics for landing page
export const getAdminStats = query({
  args: {},
  handler: async (ctx) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user || user.role !== "admin") return null;

    // Get all counts
    const users = await ctx.db.query("users").collect();
    const vessels = await ctx.db.query("vessels").collect();
    const workOrders = await ctx.db.query("workOrders").collect();

    // Calculate new users this week
    const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    // Since we don't have a createdAt on users, we'll use onboardingCompletedAt as a proxy
    const newUsersThisWeek = users.filter(
      (u) => u.onboardingCompletedAt && u.onboardingCompletedAt > oneWeekAgo
    ).length;

    return {
      totalUsers: users.length,
      totalVessels: vessels.length,
      totalWorkOrders: workOrders.length,
      newUsersThisWeek,
      ownerCount: users.filter((u) => u.role === "owner").length,
      mechanicCount: users.filter((u) => u.role === "mechanic").length,
      activeWorkOrders: workOrders.filter((wo) => wo.status === "in_progress").length,
      completedWorkOrders: workOrders.filter((wo) => wo.status === "completed").length,
    };
  },
});

// One-time migration: reset onboardingCompleted for all users
export const resetAllOnboarding = internalMutation({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query("users").collect();
    let count = 0;
    for (const user of users) {
      if (user.onboardingCompleted) {
        await ctx.db.patch(user._id, { onboardingCompleted: false });
        count++;
      }
    }
    return { reset: count };
  },
});

export const getUserById = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    return ctx.db.get(userId);
  },
});

// ============ SPRINT 6: MULTI-PHASE ONBOARDING ============

export const completeOnboardingPhase = mutation({
  args: { phase: v.number() },
  handler: async (ctx, { phase }) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user) throw new Error("Not authenticated");
    const existing: number[] = user.onboardingPhasesCompleted
      ? JSON.parse(user.onboardingPhasesCompleted)
      : [];
    if (!existing.includes(phase)) existing.push(phase);
    await ctx.db.patch(user._id, {
      onboardingPhase: phase,
      onboardingPhasesCompleted: JSON.stringify(existing),
    });
    return { phase, completed: existing };
  },
});

export const restartOnboarding = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user) throw new Error("Not authenticated");
    await ctx.db.patch(user._id, {
      onboardingCompleted: false,
      onboardingPhase: 0,
      onboardingPhasesCompleted: JSON.stringify([]),
      onboardingSkippedAt: undefined,
    });
  },
});

export const setOnboardingCompleted = mutation({
  args: { completed: v.boolean() },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user) throw new Error("Not authenticated");
    await ctx.db.patch(user._id, {
      onboardingCompleted: args.completed,
      ...(args.completed ? { onboardingCompletedAt: Date.now() } : {}),
    });
  },
});

export const getOnboardingStatus = query({
  args: {},
  handler: async (ctx) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user) return null;
    const phasesCompleted: number[] = user.onboardingPhasesCompleted
      ? JSON.parse(user.onboardingPhasesCompleted)
      : [];
    return {
      role: user.role,
      isCompleted: user.onboardingCompleted === true,
      wasSkipped: user.onboardingSkippedAt !== undefined,
      currentPhase: user.onboardingPhase ?? 0,
      phasesCompleted,
      hasPhaseCompleted: (phase: number) => phasesCompleted.includes(phase),
    };
  },
});

export const getFleetManagerOnboardingStatus = query({
  args: {},
  handler: async (ctx) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user || user.role !== "fleet_manager") return null;
    const requiredFields = {
      firstName: !!user.firstName,
      lastName: !!user.lastName,
      phone: !!user.phone,
      companyName: !!user.companyName,
      businessAddress: !!user.businessAddress,
    };
    const phasesCompleted: number[] = user.onboardingPhasesCompleted
      ? JSON.parse(user.onboardingPhasesCompleted)
      : [];
    const completedCount = Object.values(requiredFields).filter(Boolean).length;
    const totalRequired = Object.keys(requiredFields).length;
    return {
      isCompleted: user.onboardingCompleted === true,
      wasSkipped: user.onboardingSkippedAt !== undefined,
      completedAt: user.onboardingCompletedAt,
      skippedAt: user.onboardingSkippedAt,
      requiredFields,
      completedCount,
      totalRequired,
      progressPercent: Math.round((completedCount / totalRequired) * 100),
      currentPhase: user.onboardingPhase ?? 0,
      phasesCompleted,
    };
  },
});
