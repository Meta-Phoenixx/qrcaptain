import { v } from "convex/values";
import { query, mutation, internalMutation } from "./_generated/server";
import { getAuthenticatedUser, requireAdmin } from "./lib/auth";
import { Errors } from "./lib/errors";

// Help guide category validator
const guideCategoryValidator = v.union(
  v.literal("getting_started"),
  v.literal("vessels"),
  v.literal("work_orders"),
  v.literal("mechanics"),
  v.literal("equipment"),
  v.literal("billing"),
  v.literal("troubleshooting")
);

// Target role validator
const targetRoleValidator = v.union(
  v.literal("owner"),
  v.literal("mechanic"),
  v.literal("admin"),
  v.literal("fleet_manager"),
  v.literal("captain")
);

// Book validator
const bookValidator = v.union(
  v.literal("owner"),
  v.literal("mechanic"),
  v.literal("fleet_manager")
);

// Category display names
export const GUIDE_CATEGORIES = {
  getting_started: "Getting Started",
  vessels: "Vessels",
  work_orders: "Work Orders",
  mechanics: "Mechanics",
  equipment: "Equipment",
  billing: "Billing & Payments",
  troubleshooting: "Troubleshooting",
} as const;

// Category order for sidebar
export const CATEGORY_ORDER = [
  "getting_started",
  "vessels",
  "equipment",
  "mechanics",
  "work_orders",
  "billing",
  "troubleshooting",
] as const;

// Get guides for current user's role
export const getGuidesByRole = query({
  args: {
    category: v.optional(guideCategoryValidator),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user) return [];

    const userRole = user.role || "owner";

    // Get all active guides
    let guides = await ctx.db
      .query("helpGuides")
      .withIndex("by_active", (q) => q.eq("isActive", true))
      .collect();

    // Filter by category if specified
    if (args.category) {
      guides = guides.filter((g) => g.category === args.category);
    }

    // Filter by role
    guides = guides.filter((g) => g.targetRoles.includes(userRole));

    // Sort by sortOrder
    guides.sort((a, b) => a.sortOrder - b.sortOrder);

    // Return without full content for list view
    return guides.map((g) => ({
      _id: g._id,
      title: g.title,
      summary: g.summary,
      category: g.category,
      sortOrder: g.sortOrder,
    }));
  },
});

// Get single guide with full content
export const getGuide = query({
  args: {
    guideId: v.id("helpGuides"),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user) return null;

    const guide = await ctx.db.get(args.guideId);
    if (!guide || !guide.isActive) return null;

    // Check if user's role has access
    const userRole = user.role || "owner";
    if (!guide.targetRoles.includes(userRole)) return null;

    return guide;
  },
});

// Get guides grouped by category for current user's role
export const getGuidesByCategory = query({
  args: {},
  handler: async (ctx) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user) return {};

    const userRole = user.role || "owner";

    // Get all active guides for user's role
    const guides = await ctx.db
      .query("helpGuides")
      .withIndex("by_active", (q) => q.eq("isActive", true))
      .collect();

    // Filter by role and group by category
    const filtered = guides.filter((g) => g.targetRoles.includes(userRole));
    
    const grouped: Record<string, typeof filtered> = {};
    for (const guide of filtered) {
      if (!grouped[guide.category]) {
        grouped[guide.category] = [];
      }
      grouped[guide.category].push(guide);
    }

    // Sort each category by sortOrder
    for (const category in grouped) {
      grouped[category].sort((a, b) => a.sortOrder - b.sortOrder);
    }

    return grouped;
  },
});

// Get all guides for a specific book, grouped by category
export const getGuidesByBook = query({
  args: {
    book: bookValidator,
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user) return [];

    // Get all active guides for the specified book
    const guides = await ctx.db
      .query("helpGuides")
      .withIndex("by_book", (q) => q.eq("book", args.book).eq("isActive", true))
      .collect();

    // Sort by sortOrder
    guides.sort((a, b) => a.sortOrder - b.sortOrder);

    return guides.map((g) => ({
      _id: g._id,
      title: g.title,
      summary: g.summary,
      category: g.category,
      book: g.book,
      sortOrder: g.sortOrder,
      isPlaceholder: g.isPlaceholder || false,
    }));
  },
});

// Search guides by text (searches title, summary, and content)
export const searchGuides = query({
  args: {
    searchTerm: v.string(),
    book: v.optional(bookValidator),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user) return [];

    if (!args.searchTerm.trim()) return [];

    const term = args.searchTerm.toLowerCase();

    // Get all active guides
    let guides = await ctx.db
      .query("helpGuides")
      .withIndex("by_active", (q) => q.eq("isActive", true))
      .collect();

    // Filter by book if specified
    if (args.book) {
      guides = guides.filter((g) => g.book === args.book);
    }

    // Search in title, summary, and content
    const results = guides.filter(
      (g) =>
        g.title.toLowerCase().includes(term) ||
        g.summary.toLowerCase().includes(term) ||
        g.content.toLowerCase().includes(term)
    );

    // Sort by relevance (title match first, then summary, then content)
    results.sort((a, b) => {
      const aTitle = a.title.toLowerCase().includes(term) ? 0 : 1;
      const bTitle = b.title.toLowerCase().includes(term) ? 0 : 1;
      if (aTitle !== bTitle) return aTitle - bTitle;
      
      const aSummary = a.summary.toLowerCase().includes(term) ? 0 : 1;
      const bSummary = b.summary.toLowerCase().includes(term) ? 0 : 1;
      return aSummary - bSummary;
    });

    return results.map((g) => ({
      _id: g._id,
      title: g.title,
      summary: g.summary,
      category: g.category,
      book: g.book,
      sortOrder: g.sortOrder,
      isPlaceholder: g.isPlaceholder || false,
    }));
  },
});

// Admin: List all guides
export const listAllGuides = query({
  args: {
    includeInactive: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user || user.role !== "admin") return [];

    let guides;
    if (args.includeInactive) {
      guides = await ctx.db.query("helpGuides").collect();
    } else {
      guides = await ctx.db
        .query("helpGuides")
        .withIndex("by_active", (q) => q.eq("isActive", true))
        .collect();
    }

    // Sort by category then sortOrder
    guides.sort((a, b) => {
      if (a.category !== b.category) {
        return a.category.localeCompare(b.category);
      }
      return a.sortOrder - b.sortOrder;
    });

    return guides;
  },
});

// Admin: Create guide
export const createGuide = mutation({
  args: {
    title: v.string(),
    summary: v.string(),
    content: v.string(),
    category: guideCategoryValidator,
    targetRoles: v.array(targetRoleValidator),
    book: v.optional(bookValidator),
    sortOrder: v.optional(v.number()),
    isPlaceholder: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);

    // Auto-assign sortOrder if not provided
    let sortOrder = args.sortOrder;
    if (sortOrder === undefined) {
      const existing = await ctx.db
        .query("helpGuides")
        .withIndex("by_category", (q) => q.eq("category", args.category))
        .collect();
      sortOrder = existing.length > 0 
        ? Math.max(...existing.map((g) => g.sortOrder)) + 1 
        : 0;
    }

    const now = Date.now();
    const guideId = await ctx.db.insert("helpGuides", {
      title: args.title,
      summary: args.summary,
      content: args.content,
      category: args.category,
      targetRoles: args.targetRoles,
      book: args.book,
      sortOrder,
      isActive: true,
      isPlaceholder: args.isPlaceholder || false,
      createdAt: now,
      updatedAt: now,
    });

    return { guideId };
  },
});

// Admin: Update guide
export const updateGuide = mutation({
  args: {
    guideId: v.id("helpGuides"),
    title: v.optional(v.string()),
    summary: v.optional(v.string()),
    content: v.optional(v.string()),
    category: v.optional(guideCategoryValidator),
    targetRoles: v.optional(v.array(targetRoleValidator)),
    book: v.optional(bookValidator),
    sortOrder: v.optional(v.number()),
    isActive: v.optional(v.boolean()),
    isPlaceholder: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);

    const { guideId, ...updates } = args;
    const filteredUpdates = Object.fromEntries(
      Object.entries(updates).filter(([_, v]) => v !== undefined)
    );

    await ctx.db.patch(guideId, {
      ...filteredUpdates,
      updatedAt: Date.now(),
    });

    return { success: true };
  },
});

// Admin: Delete guide
export const deleteGuide = mutation({
  args: {
    guideId: v.id("helpGuides"),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);

    await ctx.db.delete(args.guideId);
    return { success: true };
  },
});

// Admin: Reorder guides within a category
export const reorderGuides = mutation({
  args: {
    guideIds: v.array(v.id("helpGuides")),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);

    // Update sortOrder for each guide
    for (let i = 0; i < args.guideIds.length; i++) {
      await ctx.db.patch(args.guideIds[i], {
        sortOrder: i,
        updatedAt: Date.now(),
      });
    }

    return { success: true };
  },
});

// Seed initial help guides (admin only) - Legacy, kept for backward compat
export const seedHelpGuides = mutation({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);

    // Check if guides already exist
    const existing = await ctx.db.query("helpGuides").first();
    if (existing) {
      return { message: "Help guides already seeded. Use seedComprehensiveGuides to replace." };
    }

    // Redirect to comprehensive seed
    return { message: "Use seedComprehensiveGuides instead for the full documentation set." };
  },
});

// ============================================
// COMPREHENSIVE HELP GUIDE CONTENT
// ============================================

// Helper to create a placeholder guide body
function placeholderContent(title: string): string {
  return `# ${title}\n\nThis guide is coming soon. We're working on detailed step-by-step instructions for this feature.\n\nIn the meantime, if you need help, please reach out to our support team or check the Getting Started guides for an overview of the platform.`;
}

// Shared type for guide data
type GuideInput = {
  title: string;
  summary: string;
  content: string;
  category: "getting_started" | "vessels" | "work_orders" | "mechanics" | "equipment" | "billing" | "troubleshooting";
  targetRoles: ("owner" | "mechanic" | "admin" | "fleet_manager" | "captain")[];
  book: "owner" | "mechanic" | "fleet_manager";
  sortOrder: number;
  isPlaceholder: boolean;
};

// Shared function to get all guide data
function getComprehensiveGuides(): GuideInput[] {
  return [

      // ============================================
      // OWNER'S GUIDE - CHAPTER 1: GETTING STARTED
      // ============================================
      {
        title: "Welcome to QR Captain",
        summary: "An overview of QR Captain and what you can do as a boat owner.",
        content: `# Welcome to QR Captain

QR Captain is your all-in-one platform for managing vessel maintenance and connecting with qualified marine mechanics. Whether you have a single boat or an entire fleet, QR Captain helps you stay on top of every repair, service, and inspection.

## What You Can Do as an Owner

- **Manage Your Fleet**: Add all your vessels, track their details, and keep a comprehensive equipment manifest for each one.
- **QR Code Access**: Every vessel gets a unique QR code. Mechanics scan it to request access, view equipment details, and start work orders.
- **Find Trusted Mechanics**: Browse our directory of verified marine mechanics, read reviews, and build your preferred mechanics list.
- **Request Service**: Submit work order requests directly to your preferred mechanics with urgency levels and detailed descriptions.
- **Track Everything**: Follow work orders in real-time, review quotes, chat with mechanics, and view photos of work in progress.
- **Rate & Review**: After work is completed, rate your mechanic to help other owners find quality service.

## How It Works

1. **Set Up Your Profile** - Complete your owner profile with contact information.
2. **Add Your Vessels** - Register each vessel with its details and equipment.
3. **Connect with Mechanics** - Find mechanics in the directory or share your vessel's QR code.
4. **Request & Track Service** - Submit work requests, approve quotes, and monitor progress.
5. **Review & Repeat** - Rate your mechanic and keep your maintenance records organized.

## What's Next

Continue to the next guide to learn how to create your account and get started.`,
        category: "getting_started",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 0,
        isPlaceholder: false,
      },
      {
        title: "Creating Your Account",
        summary: "How to sign up for QR Captain and select your role as a boat owner.",
        content: `# Creating Your Account

Getting started with QR Captain takes just a few minutes. Here's how to create your owner account.

## Steps to Sign Up

1. **Go to QR Captain** - Open the app in your web browser.
2. **Click "Sign Up"** - On the sign-in page, you'll see a tab or link to create a new account.
3. **Enter Your Details**:
   - **First Name** - Your first name
   - **Last Name** - Your last name
   - **Email Address** - Use an email you check regularly; this is how you'll receive notifications.
   - **Password** - Choose a strong password (at least 8 characters recommended).
4. **Select Your Role** - Choose **"Boat Owner"** from the role selector. This determines what features you see in the app.
5. **Submit** - Click the sign-up button to create your account.

## After Signing Up

Once your account is created, you'll be automatically signed in and taken to the onboarding flow where you can:
- Complete your owner profile (name, phone, address, photo)
- Add your first vessel

> **Tip**: You can skip the onboarding and come back to it later, but completing it right away ensures you can use all features immediately.

## Signing In Later

To sign back in:
1. Go to QR Captain
2. Enter your email and password
3. Click "Sign In"

## What's Next

Continue to "Completing Your Owner Profile" to set up your personal information.`,
        category: "getting_started",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 1,
        isPlaceholder: false,
      },
      {
        title: "Completing Your Owner Profile",
        summary: "Step-by-step guide to filling out your owner profile with contact details and photo.",
        content: `# Completing Your Owner Profile

Your owner profile helps mechanics know who they're working with and how to reach you. Here's how to complete it.

## When You'll See This

After creating your account, the onboarding wizard will guide you through profile setup. You can also access your profile anytime from the **profile dropdown** in the top-right corner of the app.

## Step-by-Step: Profile Setup

### Step 1: Personal Information

Fill in the following required fields:

- **First Name** - Your first name (required)
- **Last Name** - Your last name (required)
- **Phone Number** - A phone number where mechanics can reach you (required)

### Step 2: Address

Enter your mailing address:

- **Street Address** (required)
- **City** (required)
- **State** (required)
- **ZIP Code** (required)

### Step 3: Profile Photo

Adding a profile photo helps mechanics recognize you:

1. Click the **camera icon** or **"Upload Photo"** button
2. Select an image from your device
3. **Crop your photo** - Use the cropping tool to adjust the frame. Drag to reposition, use the slider to zoom.
4. Click **"Save"** to confirm your cropped photo

> **Tip**: A clear headshot works best. This photo is visible to mechanics you work with.

## Editing Your Profile Later

1. Click your **profile avatar** in the top-right corner of any page
2. Select **"My Profile"** from the dropdown
3. Click **"Edit"** to modify your information
4. Make your changes and click **"Save"**

## Skipping Onboarding

If you're in a hurry, you can click **"Skip"** during onboarding. You'll see a reminder banner encouraging you to complete your profile. You can always come back to it later from your profile settings.

## What's Next

Continue to "Your First Vessel Setup" to learn how to add your first boat to QR Captain.`,
        category: "getting_started",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 2,
        isPlaceholder: false,
      },
      {
        title: "Your First Vessel Setup",
        summary: "How to add your first vessel including details, photos, and equipment using the onboarding wizard.",
        content: `# Your First Vessel Setup

After completing your profile, the onboarding wizard takes you to vessel setup. Here's how to register your first vessel in QR Captain.

## The Vessel Onboarding Wizard

The vessel setup has two steps: **Vessel Information** and **Equipment Setup**.

### Step 1: Vessel Information

Fill in your vessel's details:

**Required Fields:**
- **Vessel Name** - Give your boat a name (e.g., "Sea Breeze", "Lucky Star")
- **Make** - The manufacturer (e.g., "Boston Whaler", "Sea Ray")
- **Model** - The specific model (e.g., "Montauk 170", "Sundancer 320")
- **Year** - The model year

**Vessel Type** - Select from:
- Powerboat
- Sailboat
- Yacht
- Fishing Boat
- Pontoon
- Jet Ski
- Other

**Optional Fields:**
- **Registration Number** - Your vessel's registration/documentation number
- **Hull ID (HIN)** - The Hull Identification Number (found on the transom)
- **Vessel Photo** - Upload a photo of your vessel

> **Tip**: The more information you provide, the easier it is for mechanics to understand your vessel before starting work.

### Step 2: Equipment Setup

This step helps you catalog the major equipment on your vessel. You can add details for:

**Engine / Propulsion:**
- Engine type (Outboard, Inboard, Stern Drive, Jet)
- Make and model
- Horsepower

**Batteries:**
- Battery type (Lead Acid, AGM, Lithium)
- Number of batteries
- Brand

**Electronics** (select all that apply):
- GPS / Chartplotter
- VHF Radio
- Fishfinder / Depth Sounder
- Radar
- Autopilot
- Stereo System

> **Tip**: You can skip the equipment step and add equipment later from the Equipment Manifest on your dashboard. But adding it now saves time later.

## After Adding Your Vessel

Once saved, your vessel:
- Appears on your **dashboard** with its photo and details
- Gets a **unique QR code** that mechanics can scan
- Is ready for **work order requests**

## Adding More Vessels Later

From your dashboard:
1. Click the **"Add Vessel"** button
2. Fill in the vessel details
3. Optionally add equipment
4. Click **"Save"**

## What's Next

Continue to "Understanding the Dashboard" to learn how to navigate your main control center.`,
        category: "getting_started",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 3,
        isPlaceholder: false,
      },
      {
        title: "Understanding the Dashboard",
        summary: "Learn how to navigate the owner dashboard, view your fleet, and access quick actions.",
        content: `# Understanding the Dashboard

The dashboard is your central hub for managing vessels, work orders, mechanics, and more. Here's a tour of everything you'll find there.

## Accessing the Dashboard

- From the **Landing Page**, click **"View Dashboard"** in the Quick Actions section
- Or navigate directly by clicking on the dashboard option from the navigation

## Dashboard Layout

### Vessel Grid

The main area shows all your vessels in a card grid. Each vessel card displays:

- **Vessel Photo** (or a placeholder icon)
- **Vessel Name**
- **Make / Model / Year**
- **Registration Number** (if provided)
- **Active Work Order Badge** - Shows if there's work in progress

**Click a vessel card** to view its details, QR code, equipment manifest, and work order history.

### Stats Overview

At the top of the dashboard, you'll see quick stats:

- **Total Vessels** - How many vessels you've registered
- **Active Work Orders** - Work currently in progress
- **Pending Quotes** - Quotes waiting for your review
- **Completed Work Orders** - Total finished jobs

### Quick Actions

Buttons for common tasks:

- **Add Vessel** - Register a new vessel
- **Request Service** - Start a new work order request
- **Find Mechanic** - Open the mechanic directory

### Sections

The dashboard has tabbed sections:

- **My Vessels** - Your full fleet with vessel management
- **Work Orders** - All work orders organized by status (Pending Quotes, Pending Requests, Active, Completed)
- **My Mechanics** - Mechanics with access to your vessels, with per-vessel access controls

## Managing Vessels from the Dashboard

Click on any vessel to:
- View and edit vessel details
- See the vessel's **QR code** (share with mechanics)
- Open the **Equipment Manifest**
- View **Service History**
- Start a new **Work Order Request**

## What's Next

Continue to "Navigating the Landing Page" to learn about the home page and its features.`,
        category: "getting_started",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 4,
        isPlaceholder: false,
      },
      {
        title: "Navigating the Landing Page",
        summary: "Explore the landing page sections including stats, quick actions, announcements, and featured mechanics.",
        content: `# Navigating the Landing Page

The landing page is your personalized home screen when you sign in to QR Captain. It gives you a high-level overview and quick access to everything you need.

## Landing Page Sections

### Welcome Header

At the top, you'll see a personalized greeting with your name and role.

### Stats Cards

Quick-glance numbers showing:
- **Total Vessels** - Your fleet size
- **Active Work Orders** - Jobs in progress
- **Completed Work Orders** - Total finished jobs
- **Pending Quotes** - Quotes awaiting your review

### Quick Actions

Buttons for the most common tasks:
- **Request Service** - Jump to creating a work order request
- **Find a Mechanic** - Open the mechanic directory
- **My Vessels** - Go to your fleet on the dashboard
- **View Dashboard** - Switch to the full dashboard view

### Announcements

System-wide announcements from QR Captain. These may include:
- New feature announcements
- Maintenance notices
- Tips and seasonal reminders
- Important alerts

You can dismiss announcements after reading them.

### Upcoming Maintenance (Service Reminders)

If you've set up equipment with service intervals, this section shows:
- **Upcoming service** items nearing their next service date
- **Overdue service** items highlighted in red
- Equipment name and the vessel it belongs to

### Featured Mechanics

A carousel of top-rated mechanics in the system. Featured mechanics are selected based on:
- High ratings
- Quick response times
- Number of completed jobs
- Current availability

Click a mechanic card to view their full profile (Mechanic Spotlight).

### Recent Activity

A timeline of recent events:
- Work order status changes
- New messages
- Access request updates
- Rating activity

### Help & Guides

Quick access to help documentation (that's where you are now!). Shows the most relevant guides for your role.

## Navigation Header

At the top of every page, you'll find:
- **QR Captain Logo** - Click to return to the landing page
- **Help Button** - Opens the help center
- **Notification Bell** - Shows unread notification count; click to view all notifications
- **Profile Avatar** - Click for profile menu and sign out

## What's Next

You're all set with the basics! Explore the other chapters to learn about specific features like Vessel Management, Finding Mechanics, and Work Orders.`,
        category: "getting_started",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 5,
        isPlaceholder: false,
      },

      // ============================================
      // OWNER'S GUIDE - CHAPTER 2: VESSEL MANAGEMENT (Placeholders)
      // ============================================
      {
        title: "Adding a New Vessel",
        summary: "Step-by-step instructions for adding additional vessels to your fleet from the dashboard.",
        content: `# Adding a New Vessel

You can add as many vessels as your subscription plan allows. Here's how to register a new boat in QR Captain.

## From the Dashboard

1. Navigate to **My Dashboard** (\`/my-dashboard\`)
2. Click the **"Add Vessel"** button (top-right of the vessel grid)
3. The Add Vessel form opens

## From My Vessels

1. Navigate to **My Vessels** (\`/my-vessels\`)
2. Click **"Add Vessel"** at the top of the page

## Filling Out the Vessel Form

**Required fields:**
- **Vessel Name** — Give your boat a unique name (e.g., "Island Spirit", "Second Wind")
- **Make** — The manufacturer (e.g., "Boston Whaler", "Grady-White", "Pursuit")
- **Model** — The specific model (e.g., "330 Outrage", "305 Freedom", "S 268 Sport")
- **Year** — The model year (1900–current)
- **Vessel Type** — Select from: Powerboat, Sailboat, Yacht, Fishing Boat, Pontoon, Jet Ski, or Other

**Optional but recommended:**
- **Registration Number** — Your state registration (e.g., FL1234AB)
- **Hull ID (HIN)** — The 12-character number on the transom, used by mechanics to verify your vessel
- **Vessel Photo** — Upload a photo so mechanics can identify the boat

## After Saving

Your new vessel is immediately added to your fleet on the dashboard. It gets:
- A unique **QR code** (accessible from the vessel detail page)
- A blank **equipment manifest** ready for you to populate
- An empty **service history** log

## Tips

- If you have multiple similar boats (e.g., same make/model in different years), use descriptive names like "Sea Ray 2018 (Hull A)"
- You can always edit vessel details later from the vessel detail page
- The HIN is important — it lets mechanics look up recall notices and factory service bulletins`,
        category: "vessels",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 10,
        isPlaceholder: false,
      },
      {
        title: "Editing Vessel Details",
        summary: "How to update your vessel's information, change its photo, and manage details.",
        content: `# Editing Vessel Details

Keep your vessel information accurate so mechanics have the right details when they arrive for service.

## Opening a Vessel for Editing

1. Go to **My Dashboard** or **My Vessels**
2. Click the vessel card you want to edit
3. This opens the **Vessel Detail Page** (\`/vessel/[vesselId]\`)
4. Click the **"Edit"** button (pencil icon) near the vessel name

## What You Can Edit

**Basic Information:**
- Vessel Name
- Make, Model, and Year
- Vessel Type
- Registration Number
- Hull ID (HIN)

**Vessel Photo:**
1. Click on the existing photo (or the photo placeholder)
2. Select a new image from your device
3. Use the crop tool to frame the shot
4. Click **"Save Photo"**

**Engine Hours:**
- Update the current engine hours whenever a mechanic services your vessel
- Accurate hours help the maintenance predictor calculate service intervals correctly

## Saving Changes

After editing, click **"Save Changes"**. Updates take effect immediately and are visible to mechanics who have access to your vessel.

## Things You Cannot Change

- **Vessel ID** — The internal ID assigned at creation (this is permanent)
- **QR Code** — Each vessel's QR code is permanent and tied to the vessel ID

## Deleting a Vessel

To remove a vessel from your fleet:
1. Open the Vessel Detail Page
2. Scroll to the bottom
3. Click **"Delete Vessel"**
4. Confirm the deletion

> **Warning**: Deleting a vessel permanently removes it and all associated work orders, service history, and equipment data. This cannot be undone.`,
        category: "vessels",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 11,
        isPlaceholder: false,
      },
      {
        title: "Understanding QR Codes",
        summary: "Learn how QR codes work in QR Captain and how to share them with mechanics.",
        content: `# Understanding QR Codes

Every vessel in QR Captain has a unique QR code. This is the bridge between the physical world and your vessel's digital record.

## What the QR Code Does

When a mechanic scans your vessel's QR code, they can:
- View the vessel's basic details (make, model, year, type)
- See the full equipment manifest
- Request access to view service history and start work orders
- Link directly to any active work orders

The QR code never expires and always points to the current vessel data.

## Finding Your QR Code

1. Go to **My Dashboard** or **My Vessels**
2. Click your vessel to open the **Vessel Detail Page**
3. Navigate to the **QR Code** tab

## What You Can Do With the QR Code

### Download as PDF
1. Click **"Download PDF"**
2. A print-ready 6×6 inch PDF is generated
3. Print it at home or at a print shop

### Download as Image
1. Click **"Download PNG"**
2. Save the image to share digitally

### Email to Yourself
1. Click **"Email QR Code"**
2. The QR code is emailed to your registered email address

### Print Directly
1. Click **"Print"**
2. Your browser's print dialog opens with the QR code formatted for printing

## Where to Display Your QR Code

Good locations for mounting your QR code:
- On the helm station (laminated and weatherproofed)
- Inside the engine hatch
- On the dock box
- On the trailer (for trailerable boats)
- In the documentation folder kept on board

## Laminating Your QR Code

For marine use, we strongly recommend laminating your printed QR code. It protects against:
- Water and spray
- UV fading
- Wear and fingerprints

A standard home laminator works fine. Use a 5-mil or thicker pouch for best durability.

## Privacy & Security

Your QR code does not expose personal information when scanned by a stranger. It only shows the vessel's basic details. Full service history is only visible to mechanics you've granted access to.`,
        category: "vessels",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 12,
        isPlaceholder: false,
      },
      {
        title: "Managing Your Fleet",
        summary: "Navigate between vessels, view your fleet overview, and keep everything organized.",
        content: `# Managing Your Fleet

If you own multiple vessels, QR Captain's fleet view makes it easy to track the status of all your boats from a single screen.

## The My Vessels Page

Navigate to **My Vessels** (\`/my-vessels\`) to see all your registered boats in a grid layout.

Each vessel card shows:
- **Vessel photo** (or placeholder if no photo uploaded)
- **Vessel name, make, model, and year**
- **Active work order badge** — if there's work in progress
- **Service overdue badge** — if any maintenance is overdue (red warning)
- **Quick actions**: View Details, Request Service

## Dashboard Overview

The **My Dashboard** (\`/my-dashboard\`) gives you an at-a-glance status across your fleet:

| Stat Card | What It Shows |
|---|---|
| Total Vessels | Number of registered boats |
| Active Work Orders | Jobs currently in progress |
| Pending Quotes | Quotes awaiting your review |
| Completed | Total finished jobs |

## Filtering Work Orders by Vessel

From **My Work Orders** (\`/my-work-orders\`), use the vessel filter at the top to view work orders for a specific boat:
1. Click the **"All Vessels"** dropdown
2. Select the vessel you want to filter by
3. The list updates to show only that vessel's work orders

## Maintenance Calendar

The **Calendar** (\`/calendar\`) shows predicted service dates for all your vessels in a monthly view. Color coding shows:
- **Blue**: Upcoming service
- **Yellow**: Due soon
- **Red**: Overdue

## Keeping Fleet Information Current

Best practices for a well-organized fleet:
- Update **engine hours** after every service
- Keep **registration numbers** current if they change annually
- Upload a **vessel photo** for each boat to make them easy to identify
- Complete the **equipment manifest** for each vessel so service predictions are accurate`,
        category: "vessels",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 13,
        isPlaceholder: false,
      },

      // ============================================
      // OWNER'S GUIDE - CHAPTER 3: EQUIPMENT & MAINTENANCE (Placeholders)
      // ============================================
      {
        title: "Equipment Manifest Overview",
        summary: "What the equipment manifest is and how it organizes your vessel's equipment across 15 categories.",
        content: `# Equipment Manifest Overview

The equipment manifest is a structured catalog of every major system and component on your vessel. It serves as the central reference point for mechanics working on your boat and powers the maintenance tracking features.

## Why the Manifest Matters

- **Mechanics know what they're working with before they arrive** — engine specs, part numbers, serial numbers
- **Maintenance predictions are powered by equipment data** — service intervals are calculated based on what you've entered
- **Warranty tracking** — record purchase dates and warranty expiration dates for each item
- **Parts history** — parts used in work orders are linked back to the equipment item they were installed on

## Equipment Categories

The manifest organizes equipment into these categories:

| Category | Examples |
|---|---|
| **Engine / Propulsion** | Outboard, inboard, stern drive, jet pump |
| **Electronics** | GPS/chartplotter, VHF radio, AIS, depth finder |
| **Electrical** | Battery bank, shore power, inverter |
| **Safety Equipment** | EPIRB, flares, life raft, fire extinguisher |
| **Plumbing** | Bilge pump, freshwater system, holding tank |
| **HVAC** | Air conditioning, heating system |
| **Steering** | Hydraulic steering, autopilot |
| **Anchoring** | Windlass, anchor, rode |
| **Fuel System** | Fuel tanks, fuel filters, water separator |
| **Lighting** | Running lights, underwater lights, interior |
| **Accessories** | Outriggers, bimini top, dinghy davits |
| **Canvas & Covers** | Enclosure, boat cover |
| **Ground Tackle** | Anchors, chain, dock lines |
| **Trailer** | Trailer make, model, brakes, lights |
| **Other** | Anything that doesn't fit above |

## Accessing the Equipment Manifest

1. Open a vessel's **Vessel Detail Page**
2. Click the **"Equipment"** tab
3. Browse by category or use the search to find a specific item

## What's Next

Continue to "Adding Equipment" to learn how to populate your manifest.`,
        category: "equipment",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 20,
        isPlaceholder: false,
      },
      {
        title: "Adding Equipment",
        summary: "How to add equipment items with details like manufacturer, serial number, warranty, and service intervals.",
        content: `# Adding Equipment

Adding equipment to your vessel's manifest gives mechanics the technical details they need and unlocks maintenance tracking features.

## How to Add an Equipment Item

1. Open the **Vessel Detail Page** for your vessel
2. Click the **"Equipment"** tab
3. Click **"Add Equipment"** (the + button)
4. The equipment form opens

## Equipment Form Fields

### Required
- **Equipment Name** — A descriptive name (e.g., "Port Engine", "Main VHF Radio", "Bilge Pump")
- **Category** — Select from the 15 available categories (see Equipment Manifest Overview)

### Recommended
- **Make / Manufacturer** — The brand (e.g., "Yamaha", "Garmin", "Rule")
- **Model** — The specific model (e.g., "F300", "GPSMAP 923xsv", "1500 GPH")
- **Year** — The year the item was manufactured or installed
- **Serial Number** — Unique identifier for warranty claims and parts orders
- **Part Number** — Useful for ordering exact replacement parts

### Warranty Information
- **Warranty Expiration Date** — When the warranty ends
- **Purchase Date** — When you bought or had the item installed
- **Warranty Notes** — Any specific warranty terms (e.g., "Labor 1 year / Parts 3 years")

### Service Intervals
See the "Service Intervals & Reminders" guide for details on setting up maintenance predictions.

### Notes
Free-form text for anything else mechanics should know about this equipment.

## Tips for Good Records

- **Be specific with engine items** — List each engine separately (e.g., "Starboard Engine" and "Port Engine"), not just "Twin Engines"
- **Include serial numbers** — Critical for warranty claims and factory support
- **Add photos** — Attach a photo of the item (the data plate, model sticker, or the equipment itself)

## Editing and Deleting Equipment

To update an equipment item:
1. Find it in the equipment list
2. Click the item to expand it
3. Click **"Edit"** to modify fields
4. Click **"Delete"** to remove it

> **Note**: Deleting an equipment item does not delete the work order records associated with it, but parts logged against it will lose the equipment association.`,
        category: "equipment",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 21,
        isPlaceholder: false,
      },
      {
        title: "Service Intervals & Reminders",
        summary: "Set up date-based and hours-based service tracking to get notified before maintenance is due.",
        content: `# Service Intervals & Reminders

QR Captain can automatically track when maintenance is due for each piece of equipment on your vessel. Set up service intervals and the system will alert you before things go overdue.

## Types of Service Intervals

### Date-Based Intervals
Tracks service by calendar time regardless of usage. Best for:
- Annual inspections
- Safety equipment (flares, fire extinguishers)
- Zincs and anodes
- Fuel filter changes at scheduled intervals

**Example:** Change fuel filter every 12 months

### Hours-Based Intervals
Tracks service based on engine hours. Best for:
- Engine oil and filter changes
- Impeller replacements
- Timing belt service
- Annual engine service

**Example:** Change engine oil every 100 hours

## Setting Up a Service Interval

1. Open an equipment item in the manifest
2. Click **"Edit"**
3. Find the **Service Intervals** section
4. Click **"Add Interval"**
5. Enter:
   - **Service Type** — What needs to be done (e.g., "Oil Change", "Annual Inspection")
   - **Interval Type** — Date-based or hours-based
   - **Frequency** — How often (e.g., 12 months, or 100 hours)
   - **Last Service Date** — When it was last done
   - **Last Service Hours** — Engine hours at last service (for hours-based)
6. Click **"Save"**

## How Reminders Work

The system calculates the next service date/hours based on:
- **Last service date + interval = next due date**
- **Last service hours + interval = next due hours**

Reminders appear:
- On your **Dashboard** in the Upcoming Maintenance section
- On the **Maintenance** page (\`/maintenance\`) with status indicators
- On the **Calendar** page as upcoming events
- As **notifications** when service is approaching (within ~20% of the interval)

## Maintenance Status Colors

- **Green (Current)** — Service is not due yet
- **Yellow (Due Soon)** — Approaching the service date/hours
- **Red (Overdue)** — Past the service date/hours

## Keeping Intervals Accurate

After service is completed:
1. The mechanic marks the work order complete
2. Update the **Last Service Date** and **Last Service Hours** on the equipment item
3. The system resets the countdown for the next interval

> **Tip**: The more accurate your engine hours and service dates, the better the predictions. Update hours after every trip if possible.`,
        category: "equipment",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 22,
        isPlaceholder: false,
      },
      {
        title: "Equipment Warranty Tracking",
        summary: "Keep track of warranty information and expiration dates for all your equipment.",
        content: `# Equipment Warranty Tracking

Marine equipment is expensive. QR Captain's warranty tracking helps you stay on top of expiration dates and ensures you don't pay for repairs that are still under warranty.

## Recording Warranty Information

For each equipment item in your manifest, you can record:

- **Purchase Date** — When the item was bought or installed
- **Warranty Expiration Date** — The date the warranty ends
- **Warranty Terms** — Free-form notes (e.g., "5-year corrosion warranty, 3-year parts, 1-year labor")
- **Dealer/Supplier** — Where you purchased it (useful for warranty claims)

## How to Add Warranty Info

1. Open the **Vessel Detail Page**
2. Go to the **Equipment** tab
3. Find the equipment item and click it to expand
4. Click **"Edit"**
5. Fill in the warranty fields
6. Click **"Save"**

## Warranty Status Indicators

The equipment list shows warranty status at a glance:

- **Green badge** — Warranty is active
- **Yellow badge** — Warranty expires within 60 days
- **Red badge** — Warranty has expired
- **No badge** — No warranty information recorded

## Why This Matters Before Requesting Service

Before submitting a work order, check if the failing equipment is still under warranty:
1. Open the **Equipment** tab on your vessel
2. Look for items with active warranty badges
3. Note the warranty terms in your work order request so the mechanic knows

> **Important**: Some warranties require factory-authorized mechanics. If your equipment is under warranty, ask the mechanic if they're authorized to perform warranty work before they begin.

## Manufacturer Warranty Contacts

When equipment fails under warranty, you'll typically need:
- **Serial number** — Required by most manufacturers
- **Purchase date/receipt** — Proof of purchase
- **Failure description** — What happened and when

All of this is stored in QR Captain. You can reference your equipment manifest when contacting the manufacturer.`,
        category: "equipment",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 23,
        isPlaceholder: false,
      },

      // ============================================
      // OWNER'S GUIDE - CHAPTER 4: FINDING & MANAGING MECHANICS (Placeholders)
      // ============================================
      {
        title: "Using the Mechanic Directory",
        summary: "How to browse the mechanic directory to find qualified marine mechanics.",
        content: `# Using the Mechanic Directory

The Mechanic Directory (\`/mechanics\`) is where you find qualified marine mechanics to work on your vessels. All mechanics listed have created verified accounts on QR Captain.

## Accessing the Directory

- Click **"Mechanics"** in the main navigation
- Or click **"Find a Mechanic"** from your dashboard quick actions
- Or click **"Find Mechanic"** from a work order request form

## What You'll See

Each mechanic is displayed on a card showing:

- **Profile photo or company logo**
- **Name and company name**
- **Star rating** (average across all owner ratings)
- **Number of reviews** completed jobs
- **Service types** (Outboard, Diesel, Electronics, etc.)
- **Service area** (cities or zip codes they serve)
- **Availability status** (Available, Limited, At Capacity, Unavailable)
- **Trust badges**: Insured, Bonded, Mobile Service
- **Response time** average

## Browsing Mechanics

The directory lists all mechanics sorted by:
- Availability (available mechanics first)
- Rating (higher-rated first within availability tier)

## Viewing a Mechanic's Full Profile

Click any mechanic card to open their **Mechanic Spotlight** — a full profile page showing:
- Detailed bio and business description
- Full list of certifications and specializations
- Complete work hours
- All reviews and ratings from past owners
- Link to their website (if set)

## Saving a Mechanic

If you find a mechanic you like, click **"Add to Preferred"** (the star icon) to save them to your preferred mechanics list for quick access later.

## Direct Contact

You can send a mechanic a message from their Spotlight profile before starting a work order. Use this to ask questions or confirm they're available for your type of job.`,
        category: "mechanics",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 30,
        isPlaceholder: false,
      },
      {
        title: "Searching & Filtering Mechanics",
        summary: "Use filters for availability, rating, specialization, and service area to find the right mechanic.",
        content: `# Searching & Filtering Mechanics

Finding the right mechanic is faster with QR Captain's search and filter tools.

## Search by Name or Company

Use the search bar at the top of the Mechanic Directory to search by:
- Mechanic's first or last name
- Company name

Results update in real-time as you type.

## Filter Options

Click **"Filters"** to open the filter panel:

### Availability
- **Available** — Currently accepting new work
- **Limited** — Taking select jobs
- **At Capacity** — Not taking new work
- **Unavailable** — Temporarily offline

> **Tip**: Filter to "Available" to only see mechanics who can take your job right now.

### Service Types
Select one or more service specializations:
- Outboard Engines
- Inboard / Stern Drive
- Diesel Systems
- Marine Electronics
- Electrical Systems
- Fiberglass & Hull Repair
- Plumbing & Bilge
- Rigging & Sails
- Painting & Detailing
- General Maintenance

### Certifications
Filter by specific certifications:
- ABYC Certified
- Yamaha Certified Technician
- Mercury Master Tech
- Honda Marine Authorized
- EPA 608 Certified

### Trust Indicators
- **Insured** — Only show mechanics with business insurance
- **Bonded** — Only show bonded mechanics
- **Mobile Service** — Only show mechanics who travel to the vessel

### Minimum Rating
Set a star threshold (e.g., 4+ stars) to filter out lower-rated mechanics.

## Sorting Results

Use the sort dropdown to change the order:
- **Best Match** (default) — Availability + rating combined
- **Highest Rated** — Sort by star rating descending
- **Most Reviews** — Sort by number of completed jobs
- **Fastest Response** — Sort by average response time

## Clearing Filters

Click **"Clear All"** to reset all filters and see the full directory.`,
        category: "mechanics",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 31,
        isPlaceholder: false,
      },
      {
        title: "Viewing Mechanic Profiles",
        summary: "Read mechanic ratings, certifications, response times, and reviews in the Mechanic Spotlight.",
        content: `# Viewing Mechanic Profiles

The Mechanic Spotlight is a mechanic's public profile page. Here's how to read and interpret everything you see.

## Opening a Mechanic's Profile

From the Mechanic Directory, click any mechanic card to open their full Spotlight profile.

## Profile Sections

### Header
- **Profile photo and company logo**
- **Mechanic name and company**
- **Availability status badge** — green (Available), yellow (Limited), red (At Capacity / Unavailable)
- **Trust badges** — Insured, Bonded, Mobile Service
- **Overall star rating** — Average across all ratings received

### Rating Breakdown
Ratings are given across four dimensions after each job:
- **Quality of Work** — How well the actual repairs were done
- **Communication** — How responsive and clear they were
- **Professionalism** — Punctuality, appearance, behavior
- **Value** — Whether the price was fair for the work done

Each dimension shows its own average. This helps you evaluate what matters most to you.

### About / Bio
The mechanic's written description of their business, experience, and what makes them stand out.

### Services Offered
A list of all service types the mechanic performs.

### Certifications & Specializations
Their professional credentials and areas of deep expertise.

### Service Area
The geographic areas they serve (cities, zip codes, or marina names).

### Working Hours
Days and hours they're available.

### Reviews
Individual reviews from past owners. Each review shows:
- **Star rating given**
- **Date of the review**
- **Written comment** (if the owner left one)
- **Job type** (what kind of work was done)

### Contact Options
- **Send Message** — Opens a direct message thread
- **Request Service** — Starts a work order request with this mechanic pre-selected

## Red Flags to Watch For
- Very few reviews but very high rating (could be new to the platform)
- Low rating in Communication (slow response times are common with this)
- No certifications listed for engine work you need done`,
        category: "mechanics",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 32,
        isPlaceholder: false,
      },
      {
        title: "Adding to Your Preferred List",
        summary: "Save your favorite mechanics for quick access when requesting service.",
        content: `# Adding to Your Preferred List

Your preferred mechanics list gives you quick access to mechanics you trust, so you don't have to search every time you need service.

## Adding a Mechanic to Your Preferred List

### From the Mechanic Directory
1. Find the mechanic in the directory
2. Click the **star icon** on their card
3. The star turns filled/gold — they're now saved to your preferred list

### From a Mechanic's Spotlight Profile
1. Open their full profile
2. Click **"Add to Preferred"** button
3. The mechanic is added to your list

### From a Completed Work Order
1. Open a completed work order
2. Find the mechanic section
3. Click **"Add to Preferred"**

## Viewing Your Preferred Mechanics

Your preferred mechanics appear in two places:

**On the Dashboard:**
- The **"My Mechanics"** section shows your preferred mechanics
- Each card shows their current availability status
- Quick actions: Message, Request Service

**On the Request Service Form:**
- When submitting a work order, your preferred mechanics appear at the top of the mechanic selector
- Makes it fast to send requests to your go-to mechanics

## Removing a Mechanic from Your Preferred List

1. Go to the **"My Mechanics"** section on your dashboard
2. Click the **star icon** on the mechanic's card
3. Or open their Spotlight profile and click **"Remove from Preferred"**

## Benefits of Using a Preferred List

- **Faster service requests** — Preferred mechanics appear first in the selector
- **Quick messaging** — Message shortcuts on the dashboard
- **History context** — When you view a preferred mechanic's card, you can see your past work orders with them`,
        category: "mechanics",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 33,
        isPlaceholder: false,
      },
      {
        title: "Managing Mechanic Vessel Access",
        summary: "Control which mechanics have access to each of your vessels.",
        content: `# Managing Mechanic Vessel Access

You have full control over which mechanics can view your vessel details and service history. Access is granted per-vessel, not globally.

## How Access Works

A mechanic must have access to your vessel before they can:
- View the vessel's service history and equipment manifest
- Be assigned to work orders on that vessel

There are two ways a mechanic gets access:
1. **You grant it** — From the dashboard mechanics section
2. **They request it** — By scanning your vessel's QR code

## Viewing Current Access

1. Go to **My Dashboard**
2. Scroll to the **"My Mechanics"** section
3. Each vessel is listed with the mechanics who have access to it

Or from a vessel's detail page:
1. Open the **Vessel Detail Page**
2. Click the **"Mechanics"** tab
3. See all mechanics with access

## Granting Access Directly

1. Go to the **"My Mechanics"** section on your dashboard
2. Click **"Add Mechanic"** next to the vessel
3. Search for the mechanic by name
4. Click **"Grant Access"**

The mechanic is immediately notified and can now view your vessel's details.

## Revoking Access

1. Go to **My Dashboard → My Mechanics**
2. Find the mechanic under the vessel you want to restrict
3. Click the **"X" (Revoke)** button next to their name
4. Confirm the revocation

> **Note**: Revoking access does not close any active work orders. Existing work orders continue to completion. The mechanic simply loses the ability to start new work orders on that vessel.

## Why You Might Revoke Access

- The mechanic moved out of your area
- You had a bad experience and switched to a different mechanic
- You no longer own the vessel (you're transferring it)
- The access was granted by mistake`,
        category: "mechanics",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 34,
        isPlaceholder: false,
      },
      {
        title: "Responding to Access Requests",
        summary: "Review, approve, or deny when a mechanic requests access to one of your vessels.",
        content: `# Responding to Access Requests

When a mechanic scans your vessel's QR code and doesn't already have access, they're prompted to submit an access request. You'll receive a notification and must review it before they can see your vessel's details.

## Getting Notified

When a mechanic requests access, you'll see:
- A notification badge on the **bell icon** in the top navigation
- An item in the **Alerts** page (\`/alerts\`) under "Access Requests"
- An email notification (if email alerts are enabled)

## Reviewing an Access Request

1. Go to **Alerts** (\`/alerts\`)
2. Find the access request notification
3. Click **"View Request"**

The request shows:
- **Mechanic's name and photo**
- **Their company name**
- **Their star rating and number of completed jobs**
- **Which vessel** they're requesting access to
- **A message** they may have included explaining why they need access

## Approving a Request

1. Click **"Approve"**
2. The mechanic is immediately notified
3. They can now view your vessel's details and be assigned to work orders

## Denying a Request

1. Click **"Deny"**
2. Optionally enter a reason (this is sent to the mechanic)
3. The mechanic is notified that the request was declined

## If You Don't Respond

Access requests don't expire automatically, but mechanics can see that their request is pending. If you don't respond within a few days, they may reach out through the messaging system to follow up.

## Tips for Evaluating Requests

Before approving, consider:
- Do you recognize this mechanic's name or company?
- Check their **star rating** and **number of completed jobs**
- Read their **reviews** from other owners (click their name to open their profile)
- Did they include a message explaining why they need access?

Approving access does not start any work or cost any money. It simply allows the mechanic to see your vessel's service history.`,
        category: "mechanics",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 35,
        isPlaceholder: false,
      },

      // ============================================
      // OWNER'S GUIDE - CHAPTER 5: WORK ORDERS (Placeholders)
      // ============================================
      {
        title: "Requesting Service",
        summary: "How to submit a work order request to a mechanic with vessel, description, and urgency.",
        content: `# Requesting Service

Submitting a service request is how you formally ask a mechanic to work on your vessel. Here's the full step-by-step process.

## Ways to Start a Request

**From the Dashboard:**
- Click **"Request Service"** in the Quick Actions section

**From My Work Orders:**
- Click **"+ New Request"** at the top of the page

**From a Vessel:**
- Open the vessel detail page
- Click **"Request Service"**

**From a Mechanic's Profile:**
- Click **"Request Service"** on their Spotlight page (they're pre-selected)

## Filling Out the Service Request Form

### Step 1: Select Your Vessel
Choose which vessel needs service from the dropdown. Only your registered vessels appear here.

### Step 2: Select a Mechanic
Choose the mechanic you want to handle the job. Options:
- **My Preferred Mechanics** (your saved mechanics appear first)
- **Search All Mechanics** — Browse the full directory
- **Leave Unassigned** — Post to multiple mechanics (if supported)

### Step 3: Describe the Work Needed

**Service Type** — What kind of work is needed:
- Engine Repair
- General Maintenance
- Electrical
- Electronics
- Plumbing
- Hull & Fiberglass
- Rigging
- Other

**Description** — Describe the issue or work needed in as much detail as possible. Good descriptions help mechanics quote accurately and arrive prepared. Include:
- Symptoms you've noticed
- When the problem started
- Any error codes or warning lights
- What you've already tried

### Step 4: Set Urgency Level
See "Understanding Urgency Levels" for guidance on which to choose.

### Step 5: Preferred Date (Optional)
If you have a specific date in mind or need work done before a certain date, enter it here.

## After Submitting

1. The mechanic receives a notification immediately
2. They review your vessel's details and service history
3. They respond with a **quote** (or questions) through the messaging system
4. You'll receive an alert when their quote arrives

## Tracking Your Request

Your new request appears in **My Work Orders** under the **"Quote Requested"** status tab.`,
        category: "work_orders",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 40,
        isPlaceholder: false,
      },
      {
        title: "Understanding Urgency Levels",
        summary: "Learn when to use Routine, Soon, and Urgent urgency levels for work requests.",
        content: `# Understanding Urgency Levels

When submitting a service request, you choose an urgency level. This helps mechanics prioritize their workload and set realistic response expectations.

## The Three Urgency Levels

### Routine
**Use for:** Scheduled maintenance, non-critical repairs, cosmetic work

Examples:
- Annual engine service
- Bottom paint
- Canvas repair
- Zincs replacement
- Pre-season checkout

**What to expect:** Mechanics may schedule this 1-2 weeks out. Response time is typically 24-48 hours.

### Soon
**Use for:** Issues that affect comfort or functionality but don't prevent safe operation

Examples:
- AC not working properly
- Minor electrical issues
- Bilge pump making noise
- Windlass is slow
- Minor fuel leak from a fitting (non-critical)

**What to expect:** Mechanics typically prioritize these within a few days. Response time is usually 12-24 hours.

### Urgent
**Use for:** Safety-critical issues, vessel is not operational, or the problem will get significantly worse if not addressed immediately

Examples:
- Engine won't start
- Significant fuel leak
- Bilge pump failure
- Loss of steering
- Major water intrusion
- Electrical fire risk

**What to expect:** Mechanics see urgent requests highlighted in red. Most experienced mechanics check for urgent requests frequently and respond within hours.

## How to Choose

If you're unsure, ask yourself:
- **Could this get significantly worse if I wait a week?** → Soon or Urgent
- **Is the vessel safe and operational as-is?** → Routine
- **Would I cancel a planned trip over this?** → Soon or Urgent
- **Is there a safety risk?** → Always Urgent

## Urgency Affects Pricing

Some mechanics charge higher rates for urgent work, especially if it requires rearranging their schedule. This will be clearly stated in their quote.

> **Note**: Setting everything to Urgent reduces the signal value. Use urgency levels accurately to get the best service prioritization.`,
        category: "work_orders",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 41,
        isPlaceholder: false,
      },
      {
        title: "Reviewing Quotes",
        summary: "How to read and understand a mechanic's quote including labor, parts, and timeline.",
        content: `# Reviewing Quotes

When a mechanic responds to your service request with a quote, you'll receive a notification to review it. Here's how to read and evaluate what they've sent.

## Getting Notified

You'll see:
- A **notification badge** on the bell icon
- An item in **Alerts** (\`/alerts\`) under "New Quote"
- An alert in the **Work Orders** section of your dashboard
- The work order status changes from "Quote Requested" to "Quoted"

## Opening the Quote

1. Go to **My Work Orders** (\`/my-work-orders\`)
2. Click the work order with status **"Quoted"**
3. The **Quote Viewer** opens

## Reading the Quote

A mechanic's quote includes:

### Labor
- **Hourly Rate** — What they charge per hour
- **Estimated Hours** — How long they think the job will take
- **Labor Subtotal** — Rate × hours

### Parts & Materials
- Estimated cost for parts needed
- Specific parts may or may not be listed (some mechanics list exact parts, others estimate)

### Additional Notes
- Conditions or caveats (e.g., "If the problem turns out to be X, the cost may increase")
- Timeline (when they can start, how long it will take)
- Anything they need from you to proceed

### Total Estimate
The combined total of labor + parts + any additional charges.

## Important: Estimates vs. Final Invoice

A quote is an **estimate** based on what the mechanic can determine before starting work. The final invoice may differ if:
- The job turns out to be more complex than initially assessed
- Additional problems are discovered during work
- Parts cost more or less than estimated

Mechanics should communicate any significant changes **before** doing extra work. Use the Chat tab on the work order to discuss any scope changes.

## What to Look For

- **Is the scope clear?** Does the quote specifically address what you asked for?
- **Are the rates reasonable?** Compare to other quotes if you have multiple options
- **Is there a timeline?** When can they start and when will they finish?
- **Are there conditions?** Make sure you understand any caveats before accepting`,
        category: "work_orders",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 42,
        isPlaceholder: false,
      },
      {
        title: "Accepting or Declining Quotes",
        summary: "How to approve a quote to start work or decline with feedback.",
        content: `# Accepting or Declining Quotes

After reviewing a mechanic's quote, you decide whether to approve the work or decline. Here's how each action works.

## Accepting a Quote

1. Open the work order with status **"Quoted"**
2. Review the quote details (see "Reviewing Quotes")
3. Click **"Accept Quote"**
4. A confirmation prompt appears — confirm to proceed

**What happens next:**
- The work order status changes to **"In Progress"**
- The mechanic receives an immediate notification that you've approved
- You can now track the work in real-time through the work order editor

> **Important**: Accepting a quote is an agreement to proceed with the work at the estimated cost. The final invoice may differ from the estimate — discuss any concerns with the mechanic via the Chat tab before accepting.

## Declining a Quote

1. Open the work order with status **"Quoted"**
2. Click **"Decline Quote"**
3. Optionally enter a reason for declining (this is sent to the mechanic)
4. Click **"Confirm Decline"**

**What happens next:**
- The work order returns to **"Quote Requested"** status
- The mechanic is notified with your reason
- You can request a revised quote or close the work order

**Common reasons to decline:**
- Price is higher than expected
- Timeline doesn't work
- You're going with a different mechanic
- The scope doesn't match what you asked for

## Requesting a Revised Quote

After declining, you can:
1. Use the **Chat** tab to discuss what you'd like changed
2. The mechanic can submit a new quote
3. The process repeats until you agree

## Closing the Work Order

If you decide not to proceed at all:
1. Click **"Close Work Order"**
2. Select a reason
3. The work order is archived

Closed work orders are still visible in your history under the "Completed" tab (filtered by "Cancelled").`,
        category: "work_orders",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 43,
        isPlaceholder: false,
      },
      {
        title: "Tracking Work in Progress",
        summary: "Monitor active work orders with diagnosis, parts, photos, and cost summaries.",
        content: `# Tracking Work in Progress

Once you've accepted a quote, the work order enters "In Progress" status. Here's how to follow along and stay informed.

## Opening an Active Work Order

1. Go to **My Work Orders** (\`/my-work-orders\`)
2. Click the **"In Progress"** status tab
3. Click on the work order you want to view

## Work Order Editor Tabs

The work order editor has five tabs:

### Details Tab
Shows the core information about the job:
- **Service description** — What was originally requested
- **Diagnosis** — What the mechanic found (they update this as they work)
- **Work performed** — Description of what's been done so far
- **Estimated completion** — Target date/time the mechanic has set
- **Labor hours logged** — How much time has been spent

### Parts Tab
Every part the mechanic has logged:
- Part name and part number
- Cost per unit and quantity
- Warranty information on installed parts
- Running parts subtotal

### Photos Tab
Visual documentation of the work:
- **Before photos** — Condition when they arrived
- **During photos** — Work in progress
- **After photos** — Completed work

You can see exactly what was done through photos even if you're not on-site.

### Chat Tab
Real-time messaging with your mechanic. See "Messaging Your Mechanic" for details.

### Rating Tab
This becomes active after the work order is marked complete. See "Rating a Mechanic" for details.

## Understanding the Cost Summary

As the mechanic works and logs parts, the work order shows a running cost estimate:
- **Labor** — Hours worked × rate
- **Parts** — Sum of all logged parts
- **Running Total** — Current estimate (not final)

The final cost is shown on the invoice after the work order is completed.

## Getting Updates

The mechanic can update the work order at any time. When they do, you can see changes in the work order editor. You'll also receive notifications for major status changes.`,
        category: "work_orders",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 44,
        isPlaceholder: false,
      },
      {
        title: "Messaging Your Mechanic",
        summary: "Use the built-in chat to communicate with your mechanic about ongoing work.",
        content: `# Messaging Your Mechanic

Every work order has a built-in chat thread. Use it to communicate with your mechanic about the job without exchanging personal phone numbers or emails.

## Opening the Chat

1. Open any active or completed work order
2. Click the **"Chat"** tab
3. The message thread appears with the full conversation history

## Sending a Message

1. Click the message input field at the bottom of the Chat tab
2. Type your message
3. Press **Enter** or click the **Send** button

Your message is immediately visible to the mechanic, who receives a notification.

## What to Use Chat For

**Good uses:**
- Asking for a status update
- Clarifying what work you want done
- Sharing additional information about the problem
- Discussing scope changes before they proceed
- Confirming you've received photos
- Coordinating access to the vessel (time, location, gate codes)

**Avoid using chat for:**
- Financial agreements (the quote system is the official record of pricing)
- Anything you'd want a formal record of outside the platform

## Notifications for New Messages

When your mechanic sends a message:
- You see a **notification badge** on the bell icon
- The alert appears in **Alerts** (\`/alerts\`)
- The work order shows a **"new message"** indicator on the Chat tab

## Direct Messaging (Outside Work Orders)

You can also message mechanics directly without a work order open:
1. Go to **My Dashboard → My Mechanics**
2. Click the **message icon** on a mechanic's card
3. A message thread opens (not tied to a specific work order)

This is useful for general questions or coordinating before submitting a formal request.

## Message History

All messages in a work order are preserved permanently in the work order's history. Even after the work order is completed, you can scroll back and read the full conversation.`,
        category: "work_orders",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 45,
        isPlaceholder: false,
      },
      {
        title: "Viewing Completed Work Orders",
        summary: "Review finished work including final costs, parts used, and work photos.",
        content: `# Viewing Completed Work Orders

Completed work orders are your vessel's permanent service record. Here's how to access and use this history.

## Finding Completed Work Orders

1. Go to **My Work Orders** (\`/my-work-orders\`)
2. Click the **"Completed"** status tab
3. Work orders are sorted by completion date (most recent first)

## What's in a Completed Work Order

### Details Tab
- **Final description** of what was done
- **Completion date** and time
- **Total labor hours** that were logged
- **Final cost summary**

### Parts Tab
- Complete list of all parts installed
- Part names, numbers, costs, and quantities
- Installed parts become part of your vessel's service history

### Photos Tab
- All photos taken during the job
- Before, during, and after documentation
- These photos are part of your permanent vessel record

### Chat Tab
- Complete message history from the job

## Viewing Service History for a Vessel

The work order history for a vessel can also be accessed directly from the vessel:
1. Open the **Vessel Detail Page**
2. Click the **"Service History"** tab
3. See all completed work orders for that vessel in chronological order

This is what mechanics see when they scan your QR code and you've granted them access.

## Service Records for Resale

If you ever sell your vessel, your QR Captain service history is a valuable asset. You can:
1. Show the buyer your vessel's complete digital service record
2. Print or export individual work orders as needed
3. Transfer the vessel's QR code to the new owner

## Invoices for Completed Work

After a work order is completed, the mechanic sends a formal invoice through Stripe:
1. Go to **Invoices** (\`/invoices\`)
2. Find the invoice linked to the completed work order
3. Click **"View & Pay"** to open the Stripe-hosted payment page
4. Download the PDF receipt for your records`,
        category: "work_orders",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 46,
        isPlaceholder: false,
      },

      // ============================================
      // OWNER'S GUIDE - CHAPTER 6: RATINGS & REVIEWS (Placeholders - under billing for now)
      // ============================================
      {
        title: "Rating a Mechanic",
        summary: "Rate your mechanic on quality, communication, professionalism, and value after work is completed.",
        content: `# Rating a Mechanic

After a work order is marked complete, you can rate the mechanic's performance. Ratings help the community identify quality service providers.

## When to Rate

The rating becomes available as soon as the mechanic marks the work order **"Complete"**.

You'll receive a notification prompting you to leave a rating. You can also rate later by:
1. Opening the completed work order
2. Clicking the **"Rating"** tab

## The Rating System

You rate mechanics across four dimensions, each on a **1–5 star scale**:

| Dimension | What It Measures |
|---|---|
| **Quality of Work** | How well the repairs were done — did it fix the problem completely and correctly? |
| **Communication** | How responsive, clear, and proactive were they about keeping you informed? |
| **Professionalism** | Did they arrive on time, present themselves well, and treat your boat with care? |
| **Value** | Was the final cost reasonable for the work performed? |

**Overall Rating** = Average of all four dimensions (shown as the star rating on their profile)

## Leaving a Written Review

In addition to stars, you can write a short review:
- Describe what work was done
- Mention specific things they did well (or could improve)
- Note anything that surprised you (good or bad)
- Be honest — your review helps other owners make informed decisions

Reviews are public on the mechanic's profile.

## Tips for a Helpful Review

- **Be specific** — "Fixed the trim tabs on the first try" is more useful than "Great job!"
- **Be fair** — If something was outside their control (weather delay, parts availability), factor that in
- **Be honest** — Don't inflate or deflate. Future owners rely on accurate ratings

## Can You Change Your Rating?

You can update a rating within **48 hours** of submitting it. After that, ratings are final.

## What Happens After You Rate

The mechanic is notified of their new rating. They can see the star breakdown and your written review, but they cannot respond to or dispute individual reviews.`,
        category: "billing",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 50,
        isPlaceholder: false,
      },
      {
        title: "Understanding Your Owner Rating",
        summary: "How mechanics rate you and what the rating criteria mean.",
        content: `# Understanding Your Owner Rating

Just like you rate mechanics, they rate you after completing work. This creates a two-sided trust system that benefits everyone on the platform.

## Why You're Rated

Mechanics take on jobs sight-unseen. Owner ratings help them know:
- Whether past mechanics found the vessel accessible and in good condition
- Whether the owner communicated clearly and promptly
- Whether the payment process was smooth

## How You're Rated

Mechanics rate owners on **four dimensions** after each completed work order:

| Dimension | What It Measures |
|---|---|
| **Communication** | Did you respond to messages promptly? Were you clear about what you wanted? |
| **Preparedness** | Was the vessel accessible? Was it in the condition you described? Were needed items available? |
| **Payment** | Did you pay invoices promptly once sent? |
| **Respect** | Were you professional and courteous during the working relationship? |

## Viewing Your Rating

1. Go to **My Profile** (\`/profile\`)
2. Your owner rating is shown in the profile stats section
3. You can see the breakdown by dimension and read any written comments mechanics have left

## How Your Rating Affects You

Mechanics can see your rating before accepting a job. A high owner rating:
- Makes mechanics more willing to take urgent jobs for you
- May result in better pricing (some mechanics offer discounts to great clients)
- Builds trust when working with new mechanics

## Improving Your Rating

If your rating is lower than you'd like:
- **Respond to messages quickly** — Mechanics appreciate prompt communication
- **Be clear and specific** in your work requests
- **Pay invoices promptly** — Don't let invoices sit unpaid for long
- **Ensure vessel access** — Make sure the mechanic can easily get to the vessel and the areas they need to work
- **Be realistic about the vessel's condition** — Don't describe a problem as minor if it's not

## Privacy

Your owner rating is visible to mechanics you have or have had work orders with, and to mechanics you're considering hiring. It is not publicly visible to other boat owners.`,
        category: "billing",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 51,
        isPlaceholder: false,
      },

      // ============================================
      // OWNER'S GUIDE - CHAPTER 7: TROUBLESHOOTING (Placeholders)
      // ============================================
      {
        title: "Common Issues & Solutions",
        summary: "Answers to frequently asked questions and common problems for boat owners.",
        content: `# Common Issues & Solutions

Here are answers to the most common questions and problems boat owners encounter on QR Captain.

## Account & Login

**I forgot my password**
1. Go to the sign-in page
2. Click **"Forgot Password?"**
3. Enter your email address
4. Check your email for a reset link
5. Click the link and create a new password

**I can't log in with the right password**
- Make sure Caps Lock is off
- Try the password reset process to set a new one
- Check you're using the correct email address (some people have multiple accounts)

## Work Orders

**My mechanic hasn't responded to my request**
- Most mechanics respond within 24-48 hours
- Try sending them a message via the **Chat** tab on the work order
- If urgency is high, update the urgency level to "Urgent"
- Consider adding a different mechanic to the request

**I accepted a quote but nothing is happening**
- The mechanic was notified when you accepted
- Send them a message in the Chat tab to coordinate timing
- Check the work order status — it should show "In Progress"

**A work order is showing the wrong status**
- Refresh the page (the status updates in real-time)
- If the problem persists, contact support with the work order number

## Mechanics

**I can't find a mechanic in my area**
- Try widening your search area
- Check the "Mobile Service" filter — some mechanics travel long distances
- Lower the minimum rating filter to see more options

**A mechanic I want isn't in the directory**
- They may not be on QR Captain yet
- Ask them to sign up — it's free for mechanics to create a profile

## Vessel & Equipment

**My vessel's service history isn't showing up**
- Make sure the mechanic marked the work order as **"Complete"** (not just closed)
- Completed work orders automatically appear in service history
- Contact the mechanic to confirm the work order status

**Equipment service reminders are wrong**
- Update the **Last Service Date** and **Last Service Hours** on the equipment item
- Make sure the **Service Interval** is set correctly on the equipment
- Check that engine hours on the vessel are current

## Need More Help?

If you can't find the answer here, check the other help guides or contact our support team.`,
        category: "troubleshooting",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 60,
        isPlaceholder: false,
      },
      {
        title: "QR Code Issues",
        summary: "Troubleshooting QR codes that won't scan or display correctly.",
        content: `# QR Code Issues

If a mechanic can't scan your vessel's QR code, or if the QR code isn't displaying correctly, here's how to fix it.

## QR Code Won't Scan

**Check the print quality:**
- Low-resolution prints are hard for phone cameras to read
- Download the PDF version (not PNG) for the highest quality print
- Print at 100% scale — do not resize the PDF

**Check for damage:**
- A QR code needs about 20-30% of its area intact to still work
- If the printed code is damaged, generate and print a fresh one
- Always laminate to protect against water damage

**Lighting issues:**
- Avoid scanning in direct glare or very low light
- Tilt the phone slightly to reduce reflections off laminate
- Good lighting from the side works better than direct overhead

**Camera distance:**
- Hold the phone 6-10 inches from the code
- Don't get too close — the camera needs to see the whole code
- Steady the camera — blurry photos can't be decoded

## QR Code Not Loading in the App

If a mechanic scans the QR code and gets an error:

1. Have them check their internet connection
2. The QR code links to a URL — their phone needs internet to load it
3. If the page shows an error, the vessel may have been deleted
4. Contact support with the vessel ID if the problem continues

## Regenerating a QR Code

Each vessel has a permanent, unique QR code that cannot be regenerated — the QR code is tied to the vessel's permanent ID in the system. If the QR code "doesn't work" but it was working before, the issue is usually:

- The printed copy is damaged (print a fresh one)
- The scanner's camera or internet connection is the issue
- The vessel was deleted (the code becomes invalid)

## QR Code Not Displaying in the App

If the QR code won't display on the vessel detail page:
1. Refresh the page
2. Make sure you're on the **QR Code** tab of the vessel detail page
3. Check your internet connection
4. Try a different browser

If none of these work, contact support.

## Sharing the QR Code Digitally

If a mechanic is meeting you at the marina, you can:
- Take a screenshot of the QR code and text it to them
- Email the QR code from the vessel detail page
- Download the PNG and send it via any messaging app

The digital version works exactly the same as the printed version.`,
        category: "troubleshooting",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 61,
        isPlaceholder: false,
      },
      {
        title: "Notification Problems",
        summary: "What to do if you're not receiving notifications or alerts.",
        content: `# Notification Problems

If you're missing alerts for new quotes, messages, or work order updates, here's how to troubleshoot.

## In-App Notifications

In-app notifications appear in the **bell icon** at the top of every page. If you're not seeing them:

1. **Check the Alerts page directly** (\`/alerts\`) — notifications may be there even if the badge isn't showing
2. **Refresh the page** — real-time updates occasionally need a refresh if the connection was interrupted
3. **Sign out and back in** — clears any stale session state

## Email Notifications

QR Captain sends email alerts for:
- New quotes from mechanics
- Work order status changes
- New messages in work orders
- Access request approvals/denials
- Invoice sent notifications

**If you're not receiving emails:**

1. **Check your spam/junk folder** — Email from new senders often lands in spam
2. **Add QR Captain to your contacts** — This tells your email provider to trust messages from us
3. **Check the email address on your account** — Make sure it matches what you actually check
   1. Go to **My Profile** (\`/profile\`)
   2. Verify the email address shown is correct
4. **Wait a few minutes** — Email delivery can be delayed by up to 10 minutes

## Managing Notification Preferences

To review or change which notifications you receive:
1. Go to **My Profile** (\`/profile\`)
2. Click **"Notification Settings"**
3. Toggle individual notification types on or off

## Missing a Specific Notification

If you're waiting for a quote or response from a mechanic and haven't heard anything:

1. Check the **Alerts** page directly for any missed notifications
2. Open the work order and check the **status** — it may have been updated
3. Send the mechanic a message via the **Chat** tab to follow up
4. The mechanic may not have responded yet — most respond within 24-48 hours

## Browser Notification Permissions

QR Captain can send browser push notifications if you've granted permission. To enable:
1. Click the lock icon in your browser's address bar
2. Find "Notifications" in the permissions list
3. Set it to "Allow"
4. Refresh the page

Browser notifications work even when the QR Captain tab isn't active.`,
        category: "troubleshooting",
        targetRoles: ["owner"],
        book: "owner",
        sortOrder: 62,
        isPlaceholder: false,
      },

      // ============================================
      // MECHANIC'S GUIDE - CHAPTER 1: GETTING STARTED
      // ============================================
      {
        title: "Welcome to QR Captain for Mechanics",
        summary: "An overview of QR Captain and how it connects you with boat owners for marine service work.",
        content: `# Welcome to QR Captain for Mechanics

QR Captain connects marine mechanics with boat owners who need professional service. The platform streamlines everything from finding new clients to managing work orders, tracking parts, and getting paid.

## What You Can Do as a Mechanic

- **Build Your Profile**: Create a professional profile showcasing your certifications, specializations, service areas, and hours of operation.
- **Get Discovered**: Appear in the Mechanic Directory where boat owners search for qualified mechanics.
- **Receive Work Requests**: Owners send you service requests with descriptions and urgency levels. You respond with professional quotes.
- **Scan QR Codes**: Scan a vessel's QR code to request access, view equipment details, and start work orders.
- **Manage Work Orders**: Track all your jobs, add parts and photos, communicate with owners, and mark work complete.
- **Build Your Reputation**: Earn ratings and reviews from satisfied owners to grow your business.

## How It Works

1. **Complete Your Profile** - Set up your business information, services, and credentials.
2. **Set Your Availability** - Let owners know when you're open for new work.
3. **Get Connected** - Owners find you in the directory or you scan their vessel's QR code.
4. **Quote & Work** - Receive requests, submit quotes, do the work, and document everything.
5. **Get Rated** - Build your reputation with quality service and professionalism.

## What's Next

Continue to the next guide to learn how to create your mechanic account.`,
        category: "getting_started",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 100,
        isPlaceholder: false,
      },
      {
        title: "Creating Your Mechanic Account",
        summary: "How to sign up for QR Captain and select the mechanic role.",
        content: `# Creating Your Mechanic Account

Setting up your QR Captain mechanic account is quick and easy. Here's how to get started.

## Steps to Sign Up

1. **Go to QR Captain** - Open the app in your web browser.
2. **Click "Sign Up"** - On the sign-in page, find the sign-up tab or link.
3. **Enter Your Details**:
   - **First Name** - Your first name
   - **Last Name** - Your last name  
   - **Email Address** - Use your business email if you have one; this is where notifications go.
   - **Password** - Choose a strong password (at least 8 characters recommended).
4. **Select Your Role** - Choose **"Marine Mechanic"** from the role selector. This gives you access to mechanic-specific features like QR scanning, quoting, and work order management.
5. **Submit** - Click the sign-up button to create your account.

## After Signing Up

You'll be signed in and taken to the onboarding wizard. This is a 4-step process to set up your business profile:
- Step 1: Business Information
- Step 2: Services & Coverage
- Step 3: Hours of Operation
- Step 4: Optional Extras (Certifications, etc.)

> **Important**: You need to complete at least the required fields in onboarding before you can access features like the QR scanner and work order management. You can skip and come back, but some features will be limited.

## Signing In Later

To sign back in:
1. Go to QR Captain
2. Enter your email and password
3. Click "Sign In"

## What's Next

Continue to "Setting Up Your Business Profile" for a detailed walkthrough of the 4-step onboarding wizard.`,
        category: "getting_started",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 101,
        isPlaceholder: false,
      },
      {
        title: "Setting Up Your Business Profile",
        summary: "Detailed walkthrough of the 4-step onboarding wizard: business info, services, hours, and credentials.",
        content: `# Setting Up Your Business Profile

The onboarding wizard walks you through four steps to create your professional mechanic profile. A complete profile helps you appear in the Mechanic Directory and win more work.

## Step 1: Business Information

This step covers the basics of your business.

**Required Fields:**
- **Years in Operation** - How long your business has been running (number)
- **Business License Number** - Your business license or contractor number

**Business Address:**
- **Street Address** (required)
- **City** (required)
- **State** (required)
- **ZIP Code** (required)

> **Tip**: Your business address helps owners find mechanics in their area. Make sure it's accurate.

## Step 2: Services & Coverage

Tell owners what you do and where you do it.

**Service Areas:**
- Start typing a location and select from the suggestions
- Add multiple service areas (e.g., "Miami", "Fort Lauderdale", "Key West")
- Owners can filter the directory by service area, so add all areas you cover

**Service Types:**
- Select all the types of service you offer from the multi-select list
- Examples: Engine Repair, Electrical, Fiberglass, Bottom Paint, Electronics Installation, etc.

## Step 3: Hours of Operation

Set your weekly schedule so owners know when you're available.

For each day of the week (Monday through Sunday):
- **Open Time** - When you start accepting work
- **Close Time** - When you stop for the day
- **Closed** checkbox - Check if you don't work that day

> **Tip**: Even if your hours vary, set your typical schedule. You can always update it later.

## Step 4: Optional Extras

These fields aren't required but significantly improve your profile and directory listing.

**Certifications:**
- Add any certifications you hold (e.g., "Yamaha Certified", "Mercury Master Tech", "EPA 608", "ABYC Certified")
- Certifications appear on your directory card and build trust with owners

**Specializations:**
- List your areas of expertise (e.g., "Outboard Engines", "Marine Electronics", "Diesel Systems")

**Insurance & Bonding:**
- **Insured** - Toggle on if you carry business insurance
- **Bonded** - Toggle on if you're bonded
- These show as trust badges on your profile

**Mobile Service:**
- Toggle on if you can travel to the vessel (most marine mechanics do)
- Shows a "Mobile Service" badge on your profile

**Languages Spoken:**
- Add any languages you speak

**Bio:**
- Write a short description of your business (2-3 sentences)
- This appears on your Mechanic Spotlight profile

**Website & Google My Business:**
- **Website URL** - Link to your business website
- **Google My Business URL** - Link to your GMB listing

## Completing Onboarding

After filling in the required fields across all four steps, click **"Complete Setup"**. Your profile will be:
- Visible in the **Mechanic Directory**
- Available for owners to add to their **preferred mechanics list**
- Ready to receive **work order requests**

## Profile Completion Percentage

Your profile shows a completion percentage. The more fields you fill in, the higher it goes. A complete profile:
- Ranks higher in search results
- Shows more trust indicators
- Helps you win more business

## What's Next

Continue to "Completing Your Profile Photo & Logo" to add visual branding to your profile.`,
        category: "getting_started",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 102,
        isPlaceholder: false,
      },
      {
        title: "Completing Your Profile Photo & Logo",
        summary: "How to upload and crop your profile photo and company logo for your mechanic profile.",
        content: `# Completing Your Profile Photo & Logo

A professional photo and company logo help you stand out in the Mechanic Directory. Here's how to add them.

## Adding Your Profile Photo

Your profile photo appears next to your name throughout the app.

1. Go to your **Profile** (click your avatar in the top-right, then "My Profile")
2. Click the **camera icon** on your profile photo area
3. **Select an image** from your device
4. **Crop your photo**:
   - Drag the image to reposition it within the crop frame
   - Use the zoom slider to adjust the size
   - The preview shows how it will look as a circle
5. Click **"Save"** to upload your cropped photo

> **Tip**: Use a professional-looking headshot or a photo of you at work. This helps owners feel confident about who they're hiring.

## Adding Your Company Logo

Your company logo appears on your Mechanic Directory card and Spotlight profile.

1. Go to your **Profile**
2. Find the **Company Logo** section
3. Click **"Upload Logo"**
4. **Select your logo image** from your device
5. **Crop if needed** using the same crop tool
6. Click **"Save"**

> **Tip**: If you don't have a company logo, your profile photo will be used instead. A logo adds a professional touch.

## Image Requirements

- Supported formats: JPEG, PNG, WebP
- Images are automatically optimized for the web
- The crop tool lets you adjust any image to fit properly

## Updating Your Photos Later

You can change your profile photo or logo anytime:
1. Go to **My Profile**
2. Click the camera icon on the photo you want to change
3. Upload a new image and crop it
4. Save

## What's Next

Continue to "Understanding Your Dashboard" to learn how to navigate your main work hub.`,
        category: "getting_started",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 103,
        isPlaceholder: false,
      },
      {
        title: "Understanding Your Mechanic Dashboard",
        summary: "Navigate the mechanic dashboard: stats, authorized vessels, work orders, and QR scanner.",
        content: `# Understanding Your Mechanic Dashboard

The dashboard is your command center for managing jobs, vessels, and work orders. Here's what you'll find.

## Accessing the Dashboard

- From the **Landing Page**, click **"View Dashboard"** in Quick Actions
- The dashboard shows everything you need for day-to-day operations

## Dashboard Layout

### Stats Bar

At the top, you'll see your key numbers:
- **Active Jobs** - Work orders currently in progress
- **Pending Requests** - Owner requests waiting for your quote
- **Completed This Month** - Jobs finished in the current month

### Authorized Vessels

A grid of vessels you've been granted access to. Each vessel card shows:
- **Vessel Photo** and name
- **Owner Information** (name, contact)
- **Active Work Order Badge** (if applicable)
- **Quick Actions**: Start Work Order, View Equipment, View History

### Work Orders Section

Organized into tabs by status:

**Pending Requests:**
- Work order requests from owners waiting for your quote
- Shows urgency badges (Routine, Soon, Urgent)
- Click to review details and submit a quote

**Active Work Orders:**
- Jobs currently in progress
- Click to open the work order editor

**Completed:**
- Recently finished work orders
- Review and rate owners

### QR Scanner

A quick-access button to open the QR code scanner. Use this to:
- Scan a vessel's QR code
- Request access to a new vessel
- View vessel details for vessels you already have access to

### Profile Incomplete Banner

If you haven't completed onboarding, you'll see a banner at the top reminding you to finish your profile. Some features are limited until onboarding is complete.

## What's Next

Continue to "Understanding the Landing Page" to learn about your personalized home screen.`,
        category: "getting_started",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 104,
        isPlaceholder: false,
      },
      {
        title: "Understanding the Mechanic Landing Page",
        summary: "Explore the mechanic landing page: stats, quick actions, activity feed, and announcements.",
        content: `# Understanding the Mechanic Landing Page

The landing page is your personalized home screen with a quick overview of your business activity.

## Landing Page Sections

### Welcome Header

A personalized greeting showing your company name (or your name if no company is set).

### Stats Cards

At a glance, see:
- **Active Jobs** - Currently in-progress work orders
- **Completed Jobs** - Total jobs you've finished
- **Pending Requests** - Owner requests awaiting your response
- **Average Rating** - Your overall mechanic rating

### Quick Actions

Buttons for your most common tasks:
- **View Work Orders** - Jump to your work orders on the dashboard
- **Scan QR Code** - Open the QR scanner to access a vessel
- **Update Availability** - Change your availability status
- **View Dashboard** - Switch to the full dashboard view

### Announcements

System-wide announcements from QR Captain:
- New features and updates
- Maintenance notices
- Tips for growing your business
- Important alerts

### Recent Activity

A timeline of recent events in your account:
- New work order requests
- Quote acceptances/declines
- Work order status changes
- New ratings received
- Access approvals

### Help & Guides

Quick access to help documentation relevant to mechanics (you're reading these now!).

## Navigation Header

The top bar on every page includes:
- **QR Captain Logo** - Click to return to the landing page
- **Help Button** - Opens the help center
- **Notification Bell** - View and manage your notifications
- **Profile Avatar** - Access your profile and sign out

## What's Next

You're all set with the basics! Explore the other chapters to learn about Availability Management, Vessel Access, Work Orders, and more.`,
        category: "getting_started",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 105,
        isPlaceholder: false,
      },

      // ============================================
      // MECHANIC'S GUIDE - CHAPTER 2: AVAILABILITY & PROFILE (Placeholders)
      // ============================================
      {
        title: "Managing Your Availability Status",
        summary: "Set your availability to Available, Limited, At Capacity, or Unavailable to control incoming work.",
        content: `# Managing Your Availability Status

Your availability status tells boat owners whether you're taking new work. Keeping it accurate ensures you only receive requests you can actually handle.

## Availability Status Options

| Status | What It Means |
|---|---|
| **Available** | Actively accepting new work. You appear prominently in search results. |
| **Limited** | Selectively taking jobs — maybe only certain types or time slots. You still appear in search but with a "Limited" badge. |
| **At Capacity** | Fully booked. You appear in search with an "At Capacity" badge. Some owners still message ahead to book future slots. |
| **Unavailable** | Temporarily offline (vacation, illness, closed season). You appear at the bottom of search results with an "Unavailable" badge. |

## Changing Your Availability

1. Go to **My Profile** (\`/profile\`)
2. Find the **Availability** section
3. Click your current status to open the selector
4. Choose your new status
5. Changes are saved automatically and take effect immediately

## From the Landing Page

You can also change your status quickly:
1. On the landing page, find the **Quick Actions** section
2. Click **"Update Availability"**
3. Select your new status

## Availability and Incoming Requests

When your status is **At Capacity** or **Unavailable**, owners can still see your profile and send messages — but many will filter to "Available" mechanics first. Set your status accurately so you're only spending time on requests you can actually take.

## Seasonal Availability

If you work seasonally (e.g., only May–October):
1. Set status to **Unavailable** at the end of your season
2. Update it back to **Available** when you open for the new season
3. Consider adding seasonal notes to your bio (e.g., "Open for service April through October")`,
        category: "mechanics",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 110,
        isPlaceholder: false,
      },
      {
        title: "Setting Max Concurrent Jobs",
        summary: "Configure how many jobs you can handle at once and how it affects auto-availability suggestions.",
        content: `# Setting Max Concurrent Jobs

The Max Concurrent Jobs setting tells QR Captain how many active work orders you can handle at the same time. This powers smart suggestions for when to change your availability status.

## What It Does

When you set a maximum, QR Captain tracks how many work orders are currently in **"In Progress"** status. When you reach your maximum:
- You'll see a suggestion to change your status to **"At Capacity"**
- This helps prevent you from accidentally taking on more than you can handle

## Setting Your Maximum

1. Go to **My Profile** (\`/profile\`)
2. Find the **Business Settings** section
3. Set **"Max Concurrent Jobs"** to a number that reflects your capacity
4. Save changes

## Choosing the Right Number

Consider:
- **Solo mechanic, land-based**: 3-5 jobs is often a good ceiling
- **Solo mechanic, mobile**: 1-3 depending on job complexity
- **Small team (2-3 mechanics)**: 5-10 jobs
- **Larger shop**: Scale up accordingly

**Don't set it too high** — it's better to deliver excellent work on fewer jobs than to overcommit and damage your ratings.

## This Is Advisory, Not Enforced

QR Captain won't block you from accepting new work even if you're at your maximum. The number is used to:
- Surface suggestions to change your availability
- Help you stay self-aware about your capacity

You remain in control of accepting or declining each individual request.

## Works With Availability Status

For best results, use Max Concurrent Jobs alongside your Availability Status:
- When you hit your max → change to **At Capacity**
- When you complete jobs and open up → change back to **Available** or **Limited**`,
        category: "mechanics",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 111,
        isPlaceholder: false,
      },
      {
        title: "Updating Your Profile",
        summary: "Edit your business details, services, hours, and credentials section by section.",
        content: `# Updating Your Profile

Your mechanic profile is your business listing on QR Captain. Keep it up to date to attract the right clients and win more jobs.

## Accessing Your Profile

1. Click your **profile avatar** in the top-right corner
2. Select **"My Profile"**
3. The mechanic profile editor opens

## Profile Sections

### Business Information
- **Company Name** — Your business name (or your name if sole proprietor)
- **License Number** — Your marine technician license
- **Years in Operation** — How long you've been in business

### Services Offered
- Add or remove service types (Outboard, Inboard, Electronics, etc.)
- Specializations (more specific than service types)
- Certifications (manufacturer authorizations, ABYC, etc.)

### Service Areas
- Cities, regions, or zip codes you serve
- **Mobile Service toggle** — Turn on if you travel to vessels

### Business Hours
Set your hours for each day of the week. Mark days as "Closed" if you don't work them.

### Bio
Your personal description — 2-4 sentences about your background, what you specialize in, and what makes working with you great.

### Insurance & Bonding
Toggle switches for:
- **Insured** — Carry business liability insurance
- **Bonded** — Bonded for client protection

### Contact & Links
- **Website URL** — Your business website
- **Google My Business URL** — Your GMB listing

## Saving Changes

Changes auto-save as you edit each section, or click **"Save"** at the bottom of a section.

## Profile Completion Percentage

Your profile shows a completion percentage at the top. Fields that increase your completion score:
- Business info (company name, license, years)
- At least one service type
- At least one service area
- Bio text
- Profile photo
- Working hours

A higher completion percentage means better visibility in directory search results.`,
        category: "mechanics",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 112,
        isPlaceholder: false,
      },
      {
        title: "Your Public Profile (Mechanic Spotlight)",
        summary: "What boat owners see when they view your profile: ratings, credentials, reviews, and more.",
        content: `# Your Public Profile (Mechanic Spotlight)

The Mechanic Spotlight is your public-facing business profile that boat owners see when they browse the directory or view your card. Here's what it shows and how to make it shine.

## Previewing Your Spotlight

1. Go to **My Profile** (\`/profile\`)
2. Click **"View Public Profile"** or **"Preview Spotlight"**
3. This shows exactly what owners see

## What's Visible on Your Spotlight

### Header Section
- Your **profile photo** and company logo
- **Name** and company name
- **Availability status badge** (green/yellow/red)
- **Overall star rating** and total review count
- **Trust badges**: Insured, Bonded, Mobile Service
- **Response time** average

### Rating Breakdown
Four-dimension rating breakdown visible to owners:
- Quality of Work
- Communication
- Professionalism
- Value

### About Section
Your bio text. Keep this professional and specific — mention:
- Your experience and years in the trade
- What you specialize in
- What sets you apart from other mechanics
- Why owners can trust you with their vessel

### Services & Specializations
Listed as badge chips — easy to scan quickly. The more specific, the better.

### Certifications
Manufacturer authorizations and professional certifications displayed as icons with names.

### Service Area
Geographic area you cover.

### Working Hours
Displayed as a weekly schedule.

### Reviews
Individual owner reviews listed chronologically, most recent first.

## Making Your Profile Stand Out

**High-impact changes:**
1. Add a professional photo (or company logo)
2. Write a specific, genuine bio
3. Add certifications — these build trust and filter you into specialized searches
4. Mark yourself as Insured and Bonded if applicable
5. Enable Mobile Service if you travel to vessels

**Lower-impact but still worth doing:**
- Link your website
- Add your Google My Business URL
- Fill in all service areas precisely`,
        category: "mechanics",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 113,
        isPlaceholder: false,
      },

      // ============================================
      // MECHANIC'S GUIDE - CHAPTER 3: VESSEL ACCESS (Placeholders)
      // ============================================
      {
        title: "Scanning QR Codes",
        summary: "How to use the QR scanner to access vessel information, with camera and manual entry options.",
        content: `# Scanning QR Codes

Scanning a vessel's QR code is how you access its details and request service access in the field.

## Opening the QR Scanner

**From the Dashboard:**
1. Click the **QR Scanner** button (camera icon) on the dashboard
2. The scanner opens in your browser

**From the Landing Page:**
1. Click **"Scan QR Code"** in the Quick Actions section

## Scanning With Your Camera

1. Allow camera access when prompted (see "QR Scanner Problems" if this fails)
2. Point your phone's camera at the QR code
3. Hold steady about 6-10 inches from the code
4. The scanner automatically detects and reads the code
5. A result screen appears with the vessel information

## Manual Entry

If the QR code is damaged or you can't scan:
1. On the scanner screen, tap **"Enter Code Manually"**
2. Type in the vessel code (shown below the QR code on the printed copy)
3. Tap **"Look Up"**

## What Happens After a Scan

The result screen shows the vessel's basic information:
- Vessel name, make, model, year, type
- Owner's name (first name only for privacy)

If you **already have access** to the vessel:
- You'll see the full details and options to view equipment, service history, and open work orders

If you **don't have access** yet:
- You'll see a **"Request Access"** button
- Click it to submit an access request to the owner
- See "Requesting Vessel Access" for what happens next

## Best Scanning Conditions

- Good lighting — avoid direct sun glare on laminated codes
- Clean camera lens — wipe it off if images are blurry
- Stable hand — the scanner needs a moment to focus
- 6-10 inches from the code — not too close, not too far`,
        category: "vessels",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 120,
        isPlaceholder: false,
      },
      {
        title: "Requesting Vessel Access",
        summary: "How to request access to a vessel after scanning its QR code, and the approval process.",
        content: `# Requesting Vessel Access

To view a vessel's service history and be assigned work orders on it, you need the owner to grant you access. Here's the process.

## Step 1: Scan the Vessel QR Code

Scan the QR code on the vessel (or enter the code manually). After scanning, you'll see the vessel's basic information.

## Step 2: Submit an Access Request

If you don't already have access:
1. Tap **"Request Access"**
2. The access request form opens
3. Add an optional message explaining why you're requesting access (e.g., "I'm here to service the engine per our phone conversation")
4. Tap **"Send Request"**

The owner receives an immediate notification.

## Step 3: Wait for Approval

Access requests require owner approval. Most owners respond within a few hours if they're expecting you.

While waiting:
- You can see basic vessel information
- You cannot see service history or equipment details yet
- You can send the owner a message if needed

## Step 4: Access Granted

When the owner approves:
- You receive a notification
- The vessel appears in your **Authorized Vessels** list on the dashboard
- You can now view the full equipment manifest and service history
- You can be assigned to work orders on this vessel

## If the Request is Declined

You'll receive a notification with any reason the owner provided. If you believe this was a mistake:
- Send the owner a message explaining the situation
- They can grant you access manually from their dashboard

## Direct Grant by Owner

Owners can also grant you access directly from their dashboard without you scanning the QR code. This is common when:
- You've been hired before they've set up QR codes
- The owner can't find the printed QR code
- You're being added to manage an ongoing service relationship`,
        category: "vessels",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 121,
        isPlaceholder: false,
      },
      {
        title: "Your Authorized Vessels",
        summary: "View your list of authorized vessels, owner details, and quick actions for each.",
        content: `# Your Authorized Vessels

Your authorized vessels are the boats whose owners have given you access. This is your roster of clients in QR Captain.

## Viewing Your Authorized Vessels

**From the Dashboard:**
The main section of your mechanic dashboard shows all authorized vessels in a grid layout.

**From the Vessels section:**
Navigate to **My Dashboard** (\`/home\`) and scroll to the authorized vessels grid.

## What Each Vessel Card Shows

- **Vessel photo** (or placeholder if no photo)
- **Vessel name, make, model, year**
- **Owner's name** and contact info
- **Active Work Order badge** — if there's a job in progress
- **Service overdue badge** — if any maintenance is overdue (visible if you have full access)

## Quick Actions Per Vessel

Hover over or tap a vessel card to see quick actions:
- **View Details** — Open the full vessel profile
- **View Equipment** — Go straight to the equipment manifest
- **View History** — Open the service history
- **New Work Order** — Start a work order directly

## Understanding Your Access Level

When you're authorized on a vessel, you can see:
- Full equipment manifest with manufacturer specs, serial numbers, and service intervals
- Complete service history from all previous work orders
- Current work orders assigned to you
- Owner contact information

You cannot see:
- Other mechanics' private notes
- Financial/billing information beyond your own work orders

## When Access Is Revoked

If an owner removes your access:
- The vessel disappears from your authorized list
- You lose access to service history and equipment details
- Any active work orders assigned to you continue to completion
- You are notified when access is revoked`,
        category: "vessels",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 122,
        isPlaceholder: false,
      },
      {
        title: "Viewing Equipment Manifests",
        summary: "Browse a vessel's equipment catalog organized by category with full item details.",
        content: `# Viewing Equipment Manifests

The equipment manifest is your pre-job briefing — it tells you everything the owner has recorded about their vessel's systems before you arrive.

## Accessing the Equipment Manifest

**From your authorized vessels:**
1. Find the vessel on your dashboard
2. Click **"View Equipment"** on the vessel card

**From the vessel detail page:**
1. Open the vessel detail page
2. Click the **"Equipment"** tab

**After scanning a QR code:**
1. Scan the vessel's QR code
2. If you already have access, the manifest is in the vessel details

## What You'll Find

Equipment is organized into categories (up to 15, depending on what the owner has entered):
- Engine / Propulsion
- Electronics
- Electrical
- Safety Equipment
- Plumbing
- And more...

## Reading an Equipment Item

Each item shows:
- **Name and category**
- **Make, model, and year**
- **Serial number** — Use this for parts orders and warranty claims
- **Part number** — For exact replacement ordering
- **Warranty status** — Active (green), Expiring (yellow), Expired (red)
- **Service history** — Parts installed on this item from previous work orders
- **Notes** — Anything the owner has flagged (quirks, known issues, install notes)

## If the Manifest is Incomplete

Many owners add equipment gradually. If you need information that isn't listed:
- Ask the owner via the **Chat** in the work order
- Check the equipment physically on-site
- Document what you find as notes in the work order

## Service Intervals on Equipment

If the owner has set up service intervals, you'll see the last service date and next due date for each item. This helps you proactively mention upcoming maintenance while you're already on-site.`,
        category: "vessels",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 123,
        isPlaceholder: false,
      },
      {
        title: "Viewing Service History",
        summary: "Access past work orders and maintenance records for any authorized vessel.",
        content: `# Viewing Service History

Service history shows you every past work order on a vessel — what was done, when, and by which mechanic. This is invaluable for diagnosing issues and preventing repeat problems.

## Accessing Service History

**From your authorized vessels:**
1. Find the vessel on your dashboard
2. Click **"View History"** on the vessel card

**From the vessel detail page:**
1. Open the vessel detail page
2. Click the **"Service History"** tab

## What Service History Shows

Each entry in the history is a completed work order, showing:
- **Date completed**
- **Work description** — What the previous mechanic did
- **Parts installed** — Every part logged in the work order, with part numbers
- **Labor hours** logged
- **Mechanic** who did the work
- **Photos** taken during the job
- **Notes** left by the mechanic

## Using History Before Starting Work

Before beginning any job, review the history to:

1. **Check for recent relevant work** — Was this exact issue worked on recently? Who did it? What did they find?
2. **Know what's installed** — The history shows what parts were put in and when, so you know what you're working with
3. **Understand recurring issues** — If the same problem keeps coming back, the history will show it
4. **Check for open campaigns** — Some parts are linked to equipment items; you can see if something has been serviced repeatedly

## Privacy Between Mechanics

Each mechanic's private notes in a work order are visible only to them and the vessel owner. The public work description, parts list, and photos are part of the service record visible to all authorized mechanics.

## Engine Hours

The service history also reflects engine hours at each service, which helps you understand the usage pattern of the vessel and plan future maintenance.`,
        category: "vessels",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 124,
        isPlaceholder: false,
      },

      // ============================================
      // MECHANIC'S GUIDE - CHAPTER 4: WORK ORDERS (Placeholders)
      // ============================================
      {
        title: "Responding to Work Order Requests",
        summary: "How to view and respond to incoming work requests from boat owners.",
        content: `# Responding to Work Order Requests

When an owner submits a service request to you, you have the opportunity to review the job and respond with a quote, questions, or a decline.

## Getting Notified

You'll see:
- A **notification badge** on the bell icon in the top navigation
- An item in **Alerts** (\`/alerts\`) under "New Work Request"
- The request appears on your dashboard under "Pending Requests"

## Reviewing the Request

1. Click the notification or find the request in **My Work Orders** (\`/work-orders\`)
2. Click on the request to open the **Work Order Editor**

The request shows:
- **Vessel details** — Make, model, year (click to view full vessel profile)
- **Service description** — What the owner thinks is wrong or what they want done
- **Urgency level** — Routine, Soon, or Urgent
- **Preferred date** (if the owner specified one)

## Before Responding: Review the Vessel

Before quoting, it's worth reviewing:
- The vessel's **equipment manifest** — Know what you're working with
- The vessel's **service history** — Have others worked on this issue before?

This takes 2-3 minutes and results in more accurate quotes and fewer surprises on the job.

## Your Options

### Submit a Quote
See "Submitting a Quote" for the full guide. Briefly:
1. Click **"Submit Quote"**
2. Enter your labor rate and estimated hours
3. Add materials estimate and notes
4. Submit — the owner is notified immediately

### Ask Questions First
If you need more information before quoting:
1. Click the **"Chat"** tab
2. Send a message to the owner
3. Wait for their reply before submitting a quote

### Decline the Request
If you can't take the job, see "Declining a Request".

## Response Time Matters

Owners see your average response time on your profile. Fast responses lead to better ratings and more work. Aim to respond within 24 hours, even if just to say you're reviewing the request.`,
        category: "work_orders",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 130,
        isPlaceholder: false,
      },
      {
        title: "Submitting a Quote",
        summary: "Step-by-step guide to creating a professional quote with labor, parts, timeline, and notes.",
        content: `# Submitting a Quote

A professional quote shows the owner exactly what they're agreeing to before work begins. Here's how to create one in QR Captain.

## Opening the Quote Form

1. Open a work order with status **"Pending Request"**
2. Click **"Submit Quote"** (or **"Mechanic Quote"** tab)
3. The quote form opens

## Quote Form Fields

### Labor

**Hourly Rate**
Your rate in dollars per hour. This is typically your standard rate, but may vary for urgency or special work.

**Estimated Hours**
Your best estimate of how long the job will take. Be honest — underestimating damages trust.

*The form automatically calculates Labor Subtotal = Rate × Hours*

### Materials

**Materials Estimate**
An estimate of parts and consumables. Options:
- Enter a dollar estimate (e.g., "$150 for filters and fluids")
- List specific parts if known
- Note "TBD pending diagnosis" if you can't estimate without seeing the vessel

### Notes

A free-text field for:
- Conditions or caveats (e.g., "If the pump housing is corroded, additional labor may be required")
- Timeline (e.g., "I can start Thursday and complete same day")
- What's included vs. not included
- Any prerequisites (e.g., "Owner needs to drain holding tank before I can access the fitting")

### Timeline

**Start Date** — When you're available to begin
**Completion Estimate** — When you expect to finish

## Submitting

Click **"Submit Quote"**. The owner receives an immediate notification.

## Tips for a Great Quote

- **Be specific** — Vague quotes lead to scope disputes
- **Acknowledge their description** — Show you read their request
- **Mention if you need to see the boat first** — Diagnosis-first quotes are fine; say so
- **Include your timeline** — Owners appreciate knowing when to expect you
- **Be honest about uncertainty** — It's better to give a range than to underquote and disappoint`,
        category: "work_orders",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 131,
        isPlaceholder: false,
      },
      {
        title: "Declining a Request",
        summary: "How to professionally decline a work request with an optional reason.",
        content: `# Declining a Request

It's better to decline promptly and professionally than to leave an owner waiting or accept work you can't complete well. Here's how to decline a request the right way.

## When to Decline

Good reasons to decline:
- The job is outside your area of expertise
- You're at capacity and can't take on more work right now
- The timeline doesn't work with your schedule
- The vessel is too far outside your service area
- The described problem requires specialized equipment you don't have

## How to Decline

1. Open the work order with status **"Pending Request"**
2. Click **"Decline Request"**
3. The decline form appears
4. Select a reason (optional but recommended):
   - Not available at requested time
   - Outside my service area
   - Outside my specialization
   - At capacity
   - Other
5. Add a brief note to the owner (optional but appreciated)
6. Click **"Confirm Decline"**

The owner is notified immediately.

## Writing a Helpful Decline Message

A one-sentence explanation goes a long way:
- "I'm fully booked this week but could do it next Tuesday if that works."
- "Diesel engines aren't in my specialty — I'd recommend reaching out to [Service Type] specialists."
- "Your marina is about 30 miles outside my service area, sorry I can't help."

If you're declining because you're booked but want future work from this owner:
- Mention your availability timeline
- Suggest they add you to their preferred list for future requests

## Does Declining Affect My Rating?

No. Declining does not affect your star rating. Your average response time is tracked, so prompt declines are better than slow ones.

## Declining vs. Not Responding

Always decline rather than ignoring. Owners can see when their request was read. An unanswered request reflects poorly on your profile.`,
        category: "work_orders",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 132,
        isPlaceholder: false,
      },
      {
        title: "Creating a Direct Work Order",
        summary: "Start a work order directly on an authorized vessel without a quote request from the owner.",
        content: `# Creating a Direct Work Order

You can start a work order directly on an authorized vessel without waiting for the owner to submit a formal request. This is useful for planned service, recurring maintenance, or on-site work you've verbally agreed to.

## When to Use a Direct Work Order

- You have a standing service agreement with the owner
- You're at the marina doing routine maintenance on a schedule
- The owner called you and you've agreed to do the work (now documenting it in the system)
- You discovered an issue during other work and the owner approved you to fix it

## How to Create a Direct Work Order

**From the dashboard:**
1. Find the vessel in your **Authorized Vessels** list
2. Click **"New Work Order"** on the vessel card

**From the vessel detail page:**
1. Open the vessel's detail page
2. Click **"+ New Work Order"**

## Filling Out the Work Order

The form asks for:
- **Service Description** — What you're doing (be specific)
- **Service Type** — Category of work (Engine, Electrical, etc.)
- **Urgency** — Routine, Soon, or Urgent
- **Estimated Start Date**
- **Labor Rate** and **Estimated Hours** (if known at this point)
- **Notes** — Anything relevant the owner should know

## Owner Notification

When you create a direct work order:
- The owner receives an immediate notification
- The work order appears in their dashboard
- They can review, add notes, and communicate via the Chat tab

The owner does not need to "approve" a direct work order — it goes straight to **"In Progress"** status since there's no quote to accept.

## Closing the Loop

After creating a direct work order:
1. Document your work, parts, and photos as the job progresses
2. Mark it **Complete** when finished
3. Send the invoice through the invoicing system (see "Invoicing for Work")`,
        category: "work_orders",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 133,
        isPlaceholder: false,
      },
      {
        title: "Updating Work Orders",
        summary: "How to update diagnosis, work performed, labor, and estimated completion in the work order editor.",
        content: `# Updating Work Orders

As you work on a vessel, keep the work order updated. This gives the owner visibility into progress and creates a detailed service record.

## Opening the Work Order Editor

1. Go to **My Work Orders** (\`/work-orders\`)
2. Find the work order you're updating
3. Click on it to open the editor

## Details Tab: What to Update

The **Details** tab is where you document the actual work:

### Diagnosis
Write what you found when you investigated the problem. Update this as your diagnosis evolves:
- Initial observation
- Root cause determination
- Any related findings that weren't in the original request

### Work Performed
Document what you've done so far. Update this in progress, not just at the end:
- Each task you complete
- Procedures followed
- Results

### Labor Hours
Update the hours as you work. This feeds into the running cost summary the owner sees.

### Estimated Completion
If your estimate changes, update this so the owner knows what to expect.

### Internal Notes
Private notes only you can see. Good for:
- Reminders to yourself ("need to order Part X before finishing")
- Diagnostic observations not ready to share with owner
- Pricing considerations

## Why Updating Matters

- **Owner visibility** — Owners can see you're actively working on their vessel
- **Accurate records** — The final work order is the official service record
- **Dispute prevention** — Detailed notes prevent "I didn't authorize that" situations
- **Your reputation** — Thorough documentation signals professionalism

## Autosave

The work order editor autosaves as you type. You don't need to click a save button for most fields (photos and parts have their own save flows).`,
        category: "work_orders",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 134,
        isPlaceholder: false,
      },
      {
        title: "Adding Parts to Work Orders",
        summary: "Track parts with names, part numbers, costs, warranty info, and photos using the parts catalog.",
        content: `# Adding Parts to Work Orders

Logging parts in the work order creates an accurate record of what was installed and powers the owner's service history. Here's how to add parts as you work.

## Accessing the Parts Tab

1. Open the work order
2. Click the **"Parts"** tab

## Adding a Part

1. Click **"+ Add Part"**
2. Fill in the part form:

### Required Fields
- **Part Name** — Descriptive name (e.g., "Yamaha Impeller", "Racor Fuel Filter", "Zinc Anode - Transom")
- **Quantity** — How many units installed

### Strongly Recommended
- **Part Number** — The manufacturer's part number (e.g., "6E5-44352-00-00")
- **Unit Cost** — What the part cost (this feeds the invoice)
- **Manufacturer** — Who made it

### Optional
- **Installation Date** — Defaults to today; change if you're recording a past install
- **Warranty Info** — Duration and type (e.g., "1-year parts warranty")
- **Condition** — New, Remanufactured, or Used
- **Notes** — Anything specific about this part installation

3. Click **"Save Part"**

## Parts and the Invoice

Parts costs logged in the work order are automatically included in the invoice total when you send it. Keep costs accurate — this is what gets billed.

## Parts and the Equipment Manifest

When you log a part on a work order, you can optionally link it to an equipment item in the vessel's manifest:
1. In the part form, find **"Link to Equipment"**
2. Select the relevant equipment item (e.g., "Port Engine" or "Bilge Pump")
3. This part now appears in that equipment item's service history

This helps owners and future mechanics see exactly what parts have been installed on each piece of equipment.

## Editing or Removing Parts

To edit a logged part:
1. Find it in the parts list
2. Click the **edit icon**
3. Make changes and save

To remove a part:
1. Click the **delete icon** on the part
2. Confirm removal`,
        category: "work_orders",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 135,
        isPlaceholder: false,
      },
      {
        title: "Adding Work Photos",
        summary: "Document your work with before, during, and after photos with captions.",
        content: `# Adding Work Photos

Photos are your visual documentation of the work you've done. They protect you in disputes, build owner confidence, and create a valuable record for future mechanics.

## Accessing the Photos Tab

1. Open the work order
2. Click the **"Photos"** tab
3. Any existing photos appear here

## Uploading Photos

1. Click **"+ Add Photo"** (or the camera icon)
2. Select a photo from your device (or take one live on mobile)
3. The photo uploads automatically

## Photo Types

Tag each photo with its type:

| Type | Use For |
|---|---|
| **Before** | Condition when you arrived (before any work) |
| **During** | Work in progress, showing what you found |
| **After** | Completed work, clean and finished |
| **Diagram** | Wiring diagrams, schematics, or reference photos |
| **Other** | Anything else |

## Adding Captions

Each photo can have a caption. Good captions explain what the owner is seeing:
- "Corroded impeller housing before cleaning — 3 years of salt buildup"
- "New impeller installed — proper rotation verified"
- "Engine bay after service — belts and hoses inspected, all normal"
- "Before and after on the alternator terminals"

## Best Practices for Work Photos

**Always take a "before" photo** — This shows the original condition and protects you if the owner questions something.

**Show the problem clearly** — Get close enough that the issue is visible, with something for scale if helpful.

**Take "after" photos of everything you touched** — Finished work, connections made, anything you reassembled.

**Don't skip photos because it's "just routine"** — Even an oil change benefits from a photo of the new filter and clean oil.

## Who Sees Your Photos

Photos are visible to:
- The vessel owner (in their work order view and service history)
- Future mechanics who have access to the vessel (as part of the service history)

Photos are a permanent part of the vessel's record.`,
        category: "work_orders",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 136,
        isPlaceholder: false,
      },
      {
        title: "Completing a Work Order",
        summary: "How to mark work as complete with required descriptions and final cost summary.",
        content: `# Completing a Work Order

Marking a work order complete closes the job, notifies the owner, and unlocks the invoice and rating features.

## Before Marking Complete

Do a final check:
- [ ] Work description in **Details** tab is complete and accurate
- [ ] All **parts** are logged with correct costs
- [ ] **Photos** include at least one "after" photo
- [ ] **Labor hours** are finalized
- [ ] Any relevant notes are added

## How to Complete a Work Order

1. Open the work order
2. Click the **"Mark Complete"** button (usually at the bottom of the Details tab or in the header)
3. A completion summary appears showing:
   - Total labor hours and cost
   - Parts total
   - Overall job total
4. Add a **completion note** (required) — a brief summary of what was done and the vessel's condition when you left
5. Click **"Confirm Complete"**

## What Happens Next

**Immediately:**
- Work order status changes to **"Completed"**
- The owner receives a notification
- The job appears in the vessel's service history

**Within the next step:**
- The owner can now **rate** you on the work
- You can now send an **invoice** through Stripe

## After Completion: Sending the Invoice

1. The completed work order shows an **"Send Invoice"** button
2. Click it to open the invoice builder
3. Review the line items (populated from your parts and labor)
4. Add or adjust anything as needed
5. Click **"Send Invoice"**
6. The owner receives the invoice by email and in-app

See the invoicing guides for more detail on Stripe Connect setup.

## Can You Reopen a Completed Work Order?

Work orders cannot be reopened once marked complete. If additional work is needed:
1. Create a **new work order** for the follow-up work
2. Reference the previous work order number in the description`,
        category: "work_orders",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 137,
        isPlaceholder: false,
      },
      {
        title: "Cancelling a Work Order",
        summary: "When and how to cancel a work order that can't be completed.",
        content: `# Cancelling a Work Order

Sometimes a job can't be completed as planned. Here's how to properly cancel a work order and communicate with the owner.

## When to Cancel

- The owner cancelled the job (communicated via chat)
- The scope changed dramatically and it's better to start fresh
- You discovered the problem is covered under warranty and needs factory service
- Circumstances beyond either party's control prevented the work

## How to Cancel

1. Open the work order
2. Click the **"More Options"** menu (⋯) or look for the **"Cancel Work Order"** option
3. Select a cancellation reason:
   - Owner requested cancellation
   - Unable to complete — out of scope
   - Parts not available
   - Warranty service required
   - Other
4. Add a brief explanation for the owner
5. Click **"Confirm Cancellation"**

The owner is notified immediately.

## Document Before Cancelling

Before cancelling, make sure you've documented:
- What you found on the vessel
- Any diagnosis you performed
- Hours worked (if any — this affects billing)

If you performed any work before cancellation, complete an invoice for that work before or alongside the cancellation.

## Partial Work Before Cancellation

If you did some work before the job needed to be cancelled:
1. Log all parts installed and labor hours in the work order
2. Mark the work order as cancelled (not complete)
3. Discuss with the owner what charges (if any) apply for the partial work
4. Use the invoice builder to create an invoice for completed portions

## Who Can Cancel

Both you and the owner can cancel a work order at any stage before "Completed". Communicate through the Chat tab before taking action to avoid surprises.`,
        category: "work_orders",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 138,
        isPlaceholder: false,
      },

      // ============================================
      // MECHANIC'S GUIDE - CHAPTER 5: COMMUNICATION (Placeholders)
      // ============================================
      {
        title: "Work Order Messaging",
        summary: "Chat with boat owners in real-time within the work order editor.",
        content: `# Work Order Messaging

Every work order has a built-in chat thread for direct communication with the vessel owner. Use it to coordinate, share updates, and ask questions without leaving the platform.

## Accessing the Chat

1. Open any work order
2. Click the **"Chat"** tab
3. The message history appears with the oldest messages at the top

## Sending Messages

1. Click the text input at the bottom
2. Type your message
3. Press **Enter** or click **Send**

The owner sees your message immediately and receives a notification.

## What to Use Work Order Chat For

**Before work begins:**
- Clarifying exactly what the owner wants
- Confirming access arrangements (time, gate code, dock slip number)
- Asking about symptoms you need more detail on

**During work:**
- Sharing a diagnosis before proceeding with costly repairs
- Getting approval for scope changes: "Found the alternator is also failing — want me to replace it while I'm in here? Additional $X."
- Sending a photo with context ("Here's what I found — corroded connection is definitely the culprit")

**Completing work:**
- Letting the owner know you're done
- Explaining what you found and fixed
- Confirming the invoice will be sent

## Getting Approval for Extra Work

Best practice before doing anything beyond the original quote:
1. **Stop and message the owner** in the Chat tab
2. Describe what you found and the additional cost
3. Wait for explicit approval ("Go ahead" or similar)
4. Document their approval in the chat

This protects you and sets clear expectations for billing.

## Notifications for Incoming Messages

When the owner messages you:
- You see a notification badge on the bell icon
- The alert appears in Alerts (\`/alerts\`)
- The work order shows a "new message" badge on the Chat tab

## Direct Messaging vs. Work Order Chat

You can also message owners outside of specific work orders from the dashboard. Work order chat is best for job-specific communications; direct messages are for general coordination.`,
        category: "billing",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 140,
        isPlaceholder: false,
      },
      {
        title: "Access Request Messages",
        summary: "Communicate with owners during the vessel access request process.",
        content: `# Access Request Messages

When you request access to a vessel, you can send a message to the owner to introduce yourself and explain why you're requesting access. This significantly improves your approval rate.

## Including a Message With Your Request

When submitting an access request (after scanning a QR code):
1. The access request form has a **"Message to Owner"** field
2. Write a brief introduction (2-3 sentences is enough)
3. Submit the request with your message

## What to Write

A good access request message:
- States your name and company
- Explains why you're at their vessel / what you're there to do
- Shows you're professional

**Example:**
> "Hi, I'm Mike from Coastal Marine Service. Your boat has been assigned to me for the annual engine service. I've scanned your QR code to access the vessel details before we start work. Please approve when you have a chance — thanks!"

## If You Sent the Request Without a Message

You can follow up:
1. Find the access request in your **Alerts** page or **notifications**
2. The request shows a conversation thread
3. Send a message in that thread

## After Your Request is Approved

Once the owner approves:
- You'll receive a notification
- The vessel appears in your authorized list
- Any messages in the access request thread are archived (they don't become a work order chat)

## If Your Request is Declined

You'll receive a notification with any reason the owner provided. If you believe this is a mistake:
1. Try direct messaging the owner if you have contact information
2. Have whoever arranged the job (marina, service coordinator) confirm with the owner
3. The owner can grant you access manually from their dashboard

## Privacy of Access Messages

Access request messages are only visible to you and the vessel owner. They're not part of any public record or rating system.`,
        category: "billing",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 141,
        isPlaceholder: false,
      },

      // ============================================
      // MECHANIC'S GUIDE - CHAPTER 6: RATINGS & REVIEWS (Placeholders)
      // ============================================
      {
        title: "Rating an Owner",
        summary: "Rate boat owners on communication, preparedness, payment, and respect after completing work.",
        content: `# Rating an Owner

After marking a work order complete, you can rate the boat owner. Owner ratings help the mechanic community identify great clients to work with.

## When to Rate

Rating becomes available once a work order is marked **Complete**. You'll see a notification prompting you to rate the owner.

To rate later:
1. Open the completed work order
2. Click the **"Rating"** tab
3. Submit your rating

## The Rating Dimensions

Rate owners on a **1–5 star scale** across four areas:

| Dimension | What It Covers |
|---|---|
| **Communication** | Did they respond promptly to messages? Were they clear about what they wanted? |
| **Preparedness** | Was the vessel accessible? In the described condition? Were promised items available? |
| **Payment** | Did they pay invoices promptly? Any issues with payment? |
| **Respect** | Were they professional and courteous throughout the relationship? |

**Overall Rating** = Average of all four.

## Writing a Review

You can add a written comment visible to other mechanics:
- Mention specific positives (great communication, vessel was organized, quick payment)
- Note anything that made the job harder (access issues, vessel in worse condition than described)
- Keep it professional and factual

## Tips for Fair Ratings

- **Be objective** — Rate on the owner's actions, not on the vessel's condition
- **Distinguish control** — An old, complex vessel isn't the owner's "fault"; slow payment is
- **Be honest** — Your review helps fellow mechanics avoid difficult clients (and find great ones)
- **Don't retaliate** — Rate based on the actual experience, not because they gave you a low score

## Visibility

Owner ratings are visible to mechanics who have worked with that owner or who that owner contacts for new work. Owners can see their own rating breakdown but cannot dispute or remove reviews.`,
        category: "billing",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 150,
        isPlaceholder: false,
      },
      {
        title: "Understanding Your Mechanic Rating",
        summary: "How the wrench rating system works and how ratings affect your directory listing.",
        content: `# Understanding Your Mechanic Rating

Your rating is one of the most important things on your profile. Here's how it's calculated and how it affects your business on QR Captain.

## How Your Rating is Calculated

After each completed work order, the owner can rate you across four dimensions:
- Quality of Work (1–5 stars)
- Communication (1–5 stars)
- Professionalism (1–5 stars)
- Value (1–5 stars)

**Your overall rating** = Average of all individual dimension scores, across all ratings received.

## Viewing Your Ratings

1. Go to **My Profile** (\`/profile\`)
2. The rating section shows:
   - Your overall star average
   - Breakdown per dimension
   - Total number of ratings
   - All written reviews (most recent first)

## How Ratings Affect Your Directory Listing

Your rating directly affects:

**Search Ranking** — Higher-rated mechanics rank higher in directory results (within the same availability tier).

**Owner Confidence** — Owners read your reviews before making decisions. A detailed 5-star review is worth more than a generic one.

**Featured Status** — The landing page "Featured Mechanics" section highlights top-rated, available mechanics.

## Building a Strong Rating

The fastest ways to improve your rating:
1. **Communicate proactively** — Don't make owners chase you for updates
2. **Be on time** — Arrive when you said you would
3. **Finish the job right** — Don't leave unresolved issues
4. **Document your work** — Photos and detailed notes show professionalism
5. **Invoice promptly** — Owners rate "Payment" on how smooth the billing process was (yes, this affects them, but prompt invoicing helps)

## Early-Career Rating Building

New accounts start with no rating (shown as "New" rather than a star count). Your first few jobs set the foundation. Focus on:
- Communication above all
- Doing thorough, careful work
- Being professional in every interaction

## If You Receive a Low Rating

You cannot dispute or remove a rating. What you can do:
- Contact the owner via messaging to understand what went wrong
- Use it as feedback to improve
- Future positive ratings will gradually raise your average`,
        category: "billing",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 151,
        isPlaceholder: false,
      },

      // ============================================
      // MECHANIC'S GUIDE - CHAPTER 7: TROUBLESHOOTING (Placeholders)
      // ============================================
      {
        title: "Common Issues for Mechanics",
        summary: "Answers to frequently asked questions and common problems for mechanics.",
        content: `# Common Issues for Mechanics

Answers to the most common questions and problems mechanics encounter on QR Captain.

## Account & Profile

**My profile isn't showing in the directory**
See "Profile Not Showing in Directory" for the full checklist.

**My completion percentage isn't going up**
Make sure you've filled in all the high-impact fields: company name, at least one service type, at least one service area, a bio, and your profile photo.

**I completed onboarding but features are still locked**
Try signing out and back in to refresh your session. If that doesn't help, contact support.

## Work Orders

**An owner hasn't responded to my quote**
Most owners respond within 24-48 hours. Send a message in the Chat tab to follow up. If no response after 5 days, you can close the work order on your end.

**The owner accepted my quote but I need to change the scope**
Don't just do the extra work without asking first. Message the owner in the Chat tab, explain what you found, and get explicit approval before proceeding.

**A work order I completed is still showing as "In Progress"**
Check if you clicked "Mark Complete" and confirmed in the confirmation dialog. The status updates immediately after confirmation. If it's still wrong, contact support with the work order ID.

## Vessel Access

**I can't see the vessel equipment after getting access**
Refresh the page. The equipment manifest appears as soon as access is granted. If equipment sections are empty, the owner hasn't added equipment yet — ask them to.

**An owner revoked my access but I have an active work order**
Active work orders continue even after access is revoked. You can still update and complete them. You simply can't start new work orders on that vessel.

## Stripe & Invoicing

**I sent an invoice but the owner says they didn't receive it**
Check the Invoices page (\`/invoices\`) to confirm it was sent. The status should show "Open." Ask the owner to check their spam folder. You can resend from the invoice detail page.

**I can't send invoices**
You need to complete Stripe Connect setup first. Go to Profile → Stripe Connect and follow the setup steps.`,
        category: "troubleshooting",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 160,
        isPlaceholder: false,
      },
      {
        title: "QR Scanner Problems",
        summary: "Troubleshoot camera permissions, scanning issues, and the manual entry fallback.",
        content: `# QR Scanner Problems

If the QR scanner isn't working, here's how to diagnose and fix it.

## Camera Won't Open

**Browser permission denied:**
1. Look for a camera icon in your browser's address bar
2. Click it and select **"Allow"** for camera access
3. Refresh the page and try again

**On iPhone/Safari:**
1. Go to **Settings → Safari → Camera**
2. Set to **"Allow"**
3. Return to QR Captain and try the scanner

**On Android/Chrome:**
1. Go to **Settings → Apps → Chrome → Permissions → Camera**
2. Set to **"Allow"**
3. Return to QR Captain and try the scanner

**Using an older browser:**
The QR scanner requires a modern browser with camera API support. Try updating Chrome, Safari, or Firefox to the latest version.

## Camera Opens But Won't Scan

**Code not in frame:**
- Hold the phone still
- Make sure the entire QR code is visible in the frame
- The scanner looks for the code outline — be sure it fits completely

**Too close or too far:**
- Optimal distance is 6-10 inches (15-25cm)
- Getting too close blurs the code
- Getting too far reduces the resolution

**Low light:**
- The scanner needs decent lighting to read codes
- Use your phone's flashlight if scanning in a dark engine room
- Some scanner screens have a "flashlight" toggle

**Damaged or wet code:**
- Water on the code surface causes reflections
- Wipe the code dry with a cloth before scanning
- If the code is damaged, use manual entry

## Manual Entry Fallback

The printed QR code should have a short alphanumeric code printed below it. If scanning fails:
1. On the scanner screen, tap **"Enter Code Manually"**
2. Type in the code exactly as printed (case-sensitive)
3. Tap **"Look Up"**

## "QR Code Not Recognized"

If the scanner reads the code but shows an error:
- The code may belong to a vessel that's been deleted
- Confirm with the owner that the vessel is still active in QR Captain
- The code may be from a different platform (not all boat QR codes are QR Captain codes)

## Still Not Working?

Try a different device if one is available. If nothing works, ask the owner for the vessel's name and have them add you to their vessel's authorized mechanics list directly from their account.`,
        category: "troubleshooting",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 161,
        isPlaceholder: false,
      },
      {
        title: "Profile Not Showing in Directory",
        summary: "What to do if your profile doesn't appear in the Mechanic Directory.",
        content: `# Profile Not Showing in Directory

If you've created your mechanic account but can't find yourself in the Mechanic Directory, work through this checklist.

## Checklist: Common Reasons

### 1. Onboarding Not Completed

The most common reason. Your profile is not visible until you've completed Phase 1 onboarding (the initial setup wizard).

**Check:** Go to your **Profile** (\`/profile\`). Do you see a banner that says "Complete your profile setup"?

**Fix:** Click the banner and complete all required steps:
- Business information (company name, years in operation)
- Services and service areas
- Availability and working hours

### 2. Account Not Verified

If you signed up with email/password, your email must be verified.

**Check:** Look for an unread verification email from QR Captain.

**Fix:** Click the verification link in the email. If the link expired, go to your profile and request a new verification email.

### 3. Availability Set to Unavailable

If your status is **Unavailable**, your profile appears at the very bottom of search results and many owners filter it out.

**Fix:** Change your availability to **Available** in your profile.

### 4. No Service Areas Configured

The directory filters by service area. If you haven't added any service areas, you won't match any location-based searches.

**Fix:** Go to **My Profile → Service Areas** and add the cities or regions you serve.

### 5. No Service Types Configured

Owners often filter by service type. Without any selected, you won't appear in filtered searches.

**Fix:** Go to **My Profile → Services** and select at least one service type.

### 6. Recently Created Account

New profiles can take a few minutes to appear in search results after completing setup.

**Fix:** Wait 5-10 minutes after completing onboarding, then search for your name directly.

## Still Not Showing?

If you've completed all steps above and still can't find your profile:
1. Try searching for your exact company name in the directory
2. Sign out and back in to refresh your session
3. Contact support with your account email and we'll investigate`,
        category: "troubleshooting",
        targetRoles: ["mechanic"],
        book: "mechanic",
        sortOrder: 162,
        isPlaceholder: false,
      },

      // ============================================================
      // FLEET MANAGER'S GUIDE
      // ============================================================

      // Chapter 1: Getting Started
      {
        title: "Welcome to QR Captain — Fleet Managers",
        summary: "An introduction to fleet management on QR Captain: what the platform does, how the Command Center works, and what to set up first.",
        content: `# Welcome to QR Captain — Fleet Managers

QR Captain gives fleet managers a single command center to track service status, authorize mechanics, and manage work orders across every vessel in your fleet.

## What you can do
- **Multi-fleet management** — create and manage multiple named fleets, each with its own vessel roster
- **Fleet Health Score** — a live donut chart that scores your entire fleet's service status (green = current, yellow = due soon, red = overdue)
- **Authorize mechanics** — grant specific mechanics access to your fleet's vessels
- **Manage work orders** — submit service requests, review quotes, and track job progress fleet-wide
- **Documents & Reports** — maintain registration, insurance, and captain trip reports in one place

## First steps
1. Complete the setup wizard — add your company info, logo, and tax details
2. Create your first fleet from the Command Center
3. Add your vessels to the fleet
4. Authorize a mechanic to service your fleet

Your first login takes you through a guided setup wizard. You can restart it anytime from your Profile page.`,
        category: "getting_started",
        targetRoles: ["fleet_manager"],
        book: "fleet_manager",
        sortOrder: 200,
        isPlaceholder: false,
      },
      {
        title: "Setting Up Your Business Profile",
        summary: "How to complete your company profile, upload a logo, and configure tax exemption details.",
        content: `# Setting Up Your Business Profile

Your business profile is attached to every fleet you create. Complete it in the setup wizard or from Profile → Business Settings.

## Required fields
- **Company name** — appears on fleet listings and work order correspondence
- **Business address** — used for mechanic invoices and billing
- **Contact phone** — optional but recommended for mechanics to reach you

## Optional fields
- **Company logo** — upload a PNG or JPG (displayed on your fleet dashboard)
- **Tax-exempt status** — if your organization is tax-exempt, provide your exemption certificate number, effective date, expiration date, and category

## Updating your profile
Go to **Profile → Edit Profile** at any time. Changes take effect immediately on all fleets.`,
        category: "getting_started",
        targetRoles: ["fleet_manager"],
        book: "fleet_manager",
        sortOrder: 201,
        isPlaceholder: false,
      },
      {
        title: "Creating Your First Fleet",
        summary: "Step-by-step guide to creating a fleet, naming it, and setting a fleet type.",
        content: `# Creating Your First Fleet

Fleets are the top-level container for your vessels. Each fleet has its own vessel roster, mechanic authorizations, and health score.

## Steps
1. Go to **Command Center** (the \`/fleet\` route)
2. Click **+ Create Fleet**
3. Enter a fleet name (e.g., "Marina Del Rey Charter Fleet")
4. Select a fleet type: *Commercial*, *Charter*, *Private*, or *Government*
5. Optionally add a description
6. Click **Create**

## Managing multiple fleets
Use the fleet selector at the top of the Command Center to switch between fleets. Each fleet shows its own health score and vessel list.

## Renaming or deleting a fleet
Open **Fleet Settings** (gear icon on the fleet header) → **Info** tab to rename. The **Danger** tab has the delete option — this permanently removes the fleet and all its vessel assignments (the vessels themselves are not deleted).`,
        category: "getting_started",
        targetRoles: ["fleet_manager"],
        book: "fleet_manager",
        sortOrder: 202,
        isPlaceholder: false,
      },

      // Chapter 2: Vessels
      {
        title: "Adding Vessels to a Fleet",
        summary: "How to add existing vessels or create new vessels and attach them to a fleet.",
        content: `# Adding Vessels to a Fleet

## From the Command Center
1. Select the fleet you want to add to
2. Click **+ Add Vessel** in the fleet vessel table
3. Choose **Add existing vessel** (if already in the system) or **Create new vessel**
4. If creating new: enter the vessel name, type, make, model, year, registration number, and hull ID
5. Click **Add to Fleet**

## From the Vessels page
The **Vessels** page (\`/vessels\`) shows all vessels across all your fleets. Use the **+ Add Vessel** button at the top right.

## Vessel details you should complete
- Upload a vessel photo (makes the fleet dashboard much cleaner)
- Add equipment items so the maintenance tracker can predict service dates
- Upload registration and insurance documents

Each vessel gets a unique QR code that mechanics scan on-site to access service history.`,
        category: "vessels",
        targetRoles: ["fleet_manager"],
        book: "fleet_manager",
        sortOrder: 210,
        isPlaceholder: false,
      },
      {
        title: "Understanding the Fleet Health Score",
        summary: "What the donut score means, how it's calculated, and how to improve it.",
        content: `# Understanding the Fleet Health Score

The Fleet Health Score is the donut chart on your Command Center dashboard. It reflects the service status of every vessel in the selected fleet.

## How it's calculated
Each vessel has a service status per equipment item:
- **Current (green)** — all service is up to date
- **Due soon (yellow)** — a service interval is within 20% of its threshold
- **Overdue (red)** — a service interval has exceeded its threshold

The score is the percentage of vessels in the **Current** state.

## KPI tiles
Below the donut, four tiles show:
- Total vessels in the fleet
- Open work orders
- Overdue service items
- Authorized mechanics

## Improving your score
1. Add equipment items to each vessel (Profile → Vessel → Equipment)
2. Log completed work orders so service dates reset
3. Keep engine hours updated — the predictor uses hours + date

A score of 100% means every vessel's service is current. A new fleet with no equipment configured will show 0% — add equipment to unlock predictions.`,
        category: "vessels",
        targetRoles: ["fleet_manager"],
        book: "fleet_manager",
        sortOrder: 211,
        isPlaceholder: false,
      },

      // Chapter 3: Mechanics
      {
        title: "Authorizing Mechanics for Your Fleet",
        summary: "How to grant mechanics access to your fleet's vessels, set a primary mechanic, and revoke access.",
        content: `# Authorizing Mechanics for Your Fleet

Mechanics don't automatically have access to your vessels. You must authorize them per fleet.

## Steps
1. Open the **Command Center** and select your fleet
2. Click the **gear icon** to open Fleet Settings
3. Go to the **Mechanics** tab
4. Search for a mechanic by name or service area
5. Click **Authorize** next to the mechanic you want to add

## Primary mechanic
You can mark one mechanic as the fleet's **primary mechanic**. They appear on the fleet dashboard with a direct messaging shortcut.

## What authorized mechanics can do
- View vessel details and service history for fleet vessels
- Receive work order assignments on fleet vessels
- Submit quotes for fleet service requests

## Revoking access
Return to Fleet Settings → Mechanics tab and click **Revoke** next to the mechanic's name. Active work orders assigned to them are not affected.`,
        category: "mechanics",
        targetRoles: ["fleet_manager"],
        book: "fleet_manager",
        sortOrder: 220,
        isPlaceholder: false,
      },
      {
        title: "Messaging Your Mechanics",
        summary: "How to message assigned mechanics directly from the fleet dashboard.",
        content: `# Messaging Your Mechanics

You can message your primary mechanic directly from the Command Center without opening a specific work order.

## Fleet-level messaging
1. Go to the **Command Center**
2. Find the **Assigned Mechanic** widget on the fleet dashboard
3. Click the message icon next to the mechanic's name
4. The full message thread opens in a side panel

## Work-order messaging
Every work order has a **Chat** tab where you can message the assigned mechanic about that specific job. Messages are scoped to the work order and visible to both parties.

## Notifications
You receive in-app alerts (and email if enabled) when a mechanic replies. Check the **Alerts** page for all unread messages.`,
        category: "mechanics",
        targetRoles: ["fleet_manager"],
        book: "fleet_manager",
        sortOrder: 221,
        isPlaceholder: false,
      },

      // Chapter 4: Work Orders
      {
        title: "Requesting Service for a Fleet Vessel",
        summary: "How to submit a work order for a vessel in your fleet.",
        content: `# Requesting Service for a Fleet Vessel

## From the Command Center
1. Find the vessel in the fleet vessel table
2. Click **Request Service** (the wrench icon)
3. The work order request form opens pre-filled with the vessel
4. Describe the issue or service needed
5. Select the mechanic you want to assign (must be authorized for the fleet)
6. Submit

## From the Work Orders page
Go to **Work Orders** (\`/work-orders\`) and click **+ New Work Order**. Select the vessel, describe the job, and assign a mechanic.

## After submitting
The mechanic is notified immediately. They review the vessel's service history and equipment manifest, then submit a quote. You'll receive an alert when the quote arrives.`,
        category: "work_orders",
        targetRoles: ["fleet_manager"],
        book: "fleet_manager",
        sortOrder: 230,
        isPlaceholder: false,
      },
      {
        title: "Reviewing and Accepting Mechanic Quotes",
        summary: "How to read a quote, understand the line items, and accept or decline.",
        content: `# Reviewing and Accepting Mechanic Quotes

## Finding quotes
Quotes appear in **Work Orders** with the status **Quoted**. You'll also receive an alert in the **Alerts** page.

## Reading a quote
A quote contains:
- **Labor rate** — hourly rate × estimated hours
- **Materials** — parts and consumables estimate
- **Notes** — any conditions or caveats from the mechanic
- **Total** — combined estimate (actual invoice may vary based on parts used)

## Accepting
Click **Accept Quote** to approve the work. The work order status changes to **In Progress** and the mechanic is notified.

## Declining
Click **Decline** to reject the quote. You can add a reason. This reopens the work order for a new quote from the same or different mechanic.`,
        category: "work_orders",
        targetRoles: ["fleet_manager"],
        book: "fleet_manager",
        sortOrder: 231,
        isPlaceholder: false,
      },

      // Chapter 5: Maintenance & Reports
      {
        title: "Using the Maintenance Tracker",
        summary: "How to read the fleet maintenance overview and understand overdue vs. current status.",
        content: `# Using the Maintenance Tracker

The **Maintenance** page (\`/maintenance\`) shows the service status of every vessel across your fleets.

## Status indicators
- 🔴 **Overdue** — a service item has exceeded its interval
- 🟡 **Due Soon** — a service item is within 20% of its threshold
- 🟢 **Current** — all service is up to date

## Drilling into a vessel
Click any vessel row to see the full service history with engine hours, parts used, and the date of each completed job.

## Why a vessel shows Overdue
Overdue status is calculated from the equipment manifest and completed work orders. If you've had work done but haven't logged it, the system won't know. Make sure mechanics mark work orders as **Complete** and log parts used so the predictor stays accurate.

## Calendar view
The **Calendar** (\`/calendar\`) shows predicted service dates for all fleet vessels in a monthly view alongside open work orders.`,
        category: "equipment",
        targetRoles: ["fleet_manager"],
        book: "fleet_manager",
        sortOrder: 240,
        isPlaceholder: false,
      },
      {
        title: "Reports & Distress Notices",
        summary: "How to view captain trip reports, respond to distress notices, and close resolved incidents.",
        content: `# Reports & Distress Notices

The **Reports** page (\`/reports\`) is where captains and vessel operators file trip reports and distress notices.

## Trip reports
Trip reports are filed by captains after a voyage. They include departure/arrival times, vessel condition notes, and any incidents. As fleet manager, you can view all reports for your fleet's vessels.

## Distress notices
Distress notices are urgent reports filed when a vessel has an emergency or critical failure. When one comes in:
1. You receive a high-priority alert in the **Alerts** page
2. The notice appears at the top of the **Reports** page with a red badge
3. Coordinate with the captain and mechanic to address the situation
4. Click **Resolve & Close** once the situation is handled — this archives the notice

## Exporting reports
Reports can be exported as PDF from the detail view. This is useful for insurance claims and regulatory compliance.`,
        category: "equipment",
        targetRoles: ["fleet_manager"],
        book: "fleet_manager",
        sortOrder: 241,
        isPlaceholder: false,
      },

      // Chapter 6: Invoices & Billing
      {
        title: "Managing Invoices for Fleet Services",
        summary: "How fleet managers receive, review, and pay mechanic invoices for fleet work.",
        content: `# Managing Invoices for Fleet Services

When a mechanic completes a work order on a fleet vessel, they send an invoice via Stripe.

## Finding invoices
Go to **Invoices** (\`/invoices\`). All invoices for fleet vessels appear here with their status: *Open*, *Paid*, or *Void*.

## Paying an invoice
Click **View & Pay** on any open invoice. This opens the Stripe-hosted invoice page where you can pay by card. Payment confirmation is sent to both you and the mechanic.

## Downloading invoices
Click **Download PDF** on any invoice for record-keeping. All invoice history is kept permanently.

## Your subscription
Your QR Captain subscription is managed separately from mechanic invoices. Go to **Profile → Billing** to view your plan, renewal date, and billing portal access.`,
        category: "billing",
        targetRoles: ["fleet_manager"],
        book: "fleet_manager",
        sortOrder: 250,
        isPlaceholder: false,
      },

      // Chapter 7: Troubleshooting
      {
        title: "Common Issues for Fleet Managers",
        summary: "Fixes for the most common problems fleet managers encounter.",
        content: `# Common Issues for Fleet Managers

## Vessel not showing in a fleet
Make sure you added the vessel to the fleet via **Command Center → + Add Vessel** or the **Vessels** page. A vessel can appear in the system but not be assigned to any fleet.

## Mechanic can't see a vessel
Mechanics must be **authorized** for the fleet before they can view or be assigned to its vessels. Go to Fleet Settings → Mechanics tab and authorize them.

## Health score stuck at 0%
Add equipment items to each vessel. The health predictor requires at least one equipment item with a service interval defined. Without equipment, the system has nothing to track.

## Work order not appearing for mechanic
Check that the work order was submitted with the mechanic assigned and the status is *Quote Requested* or later. If the mechanic is not authorized for the fleet, the assignment may have been blocked.

## Fleet deletion is permanent
Deleting a fleet removes the fleet and all vessel assignments. The vessels themselves remain in the system and can be assigned to another fleet. If you deleted a fleet by mistake, contact support — vessel data is preserved for 30 days.`,
        category: "troubleshooting",
        targetRoles: ["fleet_manager"],
        book: "fleet_manager",
        sortOrder: 260,
        isPlaceholder: false,
      },
    ];
}

// Seed comprehensive help guides (admin only)
export const seedComprehensiveGuides = mutation({
  args: {
    replace: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);

    if (args.replace) {
      const existing = await ctx.db.query("helpGuides").collect();
      for (const guide of existing) {
        await ctx.db.delete(guide._id);
      }
    } else {
      const existing = await ctx.db.query("helpGuides").first();
      if (existing) {
        return { message: "Help guides already exist. Pass replace: true to overwrite." };
      }
    }

    const now = Date.now();
    const allGuides = getComprehensiveGuides();

    let count = 0;
    for (const guide of allGuides) {
      await ctx.db.insert("helpGuides", {
        ...guide,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });
      count++;
    }

    return { message: `Seeded ${count} help guides (${allGuides.filter(g => !g.isPlaceholder).length} complete, ${allGuides.filter(g => g.isPlaceholder).length} placeholders)` };
  },
});

// Internal version for CLI seeding: npx convex run helpGuides:internalSeedGuides
export const internalSeedGuides = internalMutation({
  args: {},
  handler: async (ctx) => {
    // Delete existing guides first
    const existing = await ctx.db.query("helpGuides").collect();
    for (const guide of existing) {
      await ctx.db.delete(guide._id);
    }

    const now = Date.now();
    const allGuides = getComprehensiveGuides();

    let count = 0;
    for (const guide of allGuides) {
      await ctx.db.insert("helpGuides", {
        ...guide,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });
      count++;
    }

    return { message: `Seeded ${count} help guides (${allGuides.filter(g => !g.isPlaceholder).length} complete, ${allGuides.filter(g => g.isPlaceholder).length} placeholders)` };
  },
});
