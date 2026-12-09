# Stripe Integration Plan
**QR Captain — Payment Infrastructure**
**Created: December 9, 2026**
**Status: Planned — Sprint 1 in progress**

---

## Overview

Stripe serves two distinct purposes in QR Captain:

1. **Platform Subscriptions (Track A)** — Stripe Billing powers QR Captain's own subscription tiers, allowing owners, fleet managers, and mechanics to pay for platform access.
2. **Mechanic Invoicing (Track B)** — Stripe Connect (Express) allows mechanics to connect their own Stripe accounts and issue invoices to clients, with payment collected directly through Stripe.

The existing custom invoice module (`convex/invoices.ts`) is being removed and replaced entirely by this integration.

---

## Core Principle

**Convex is the source of truth for the app. Stripe is the billing engine.**

Stripe stores billing state, payment history, and invoice PDFs. Convex stores everything the app needs to render, gate features, and audit. Webhooks keep them in sync. The admin dashboard is the control plane for creating and managing plans — Stripe Products and Prices are created programmatically when the admin saves a tier, so there is no manual Stripe dashboard work needed.

---

## Phase 0 — Admin Tier Management Dashboard

### Purpose

Before subscriptions can work, an admin needs a UI to define plans dynamically. No tier names, prices, or features are hard-coded anywhere in the application. All plan configuration lives in Convex and syncs to Stripe automatically.

### New Convex table: `plans`

```ts
plans: defineTable({
  name: v.string(),
  description: v.string(),
  features: v.array(v.string()),           // bullet list items for pricing page
  limits: v.object({
    maxVessels: v.union(v.number(), v.null()),
    maxMechanics: v.union(v.number(), v.null()),
    maxWorkOrders: v.union(v.number(), v.null()),
    qrScansPerMonth: v.union(v.number(), v.null()),
    storageGb: v.union(v.number(), v.null()),
  }),
  pricing: v.object({
    monthly: v.number(),                   // in cents
    annual: v.number(),                    // in cents
  }),
  stripe: v.object({
    productId: v.string(),                 // written on first save
    monthlyPriceId: v.string(),
    annualPriceId: v.string(),
  }),
  isActive: v.boolean(),                   // inactive = hidden from pricing page
  isDefault: v.boolean(),                  // assigned to new users on sign-up
  sortOrder: v.number(),
  applicableRoles: v.array(v.string()),    // ["owner", "fleet_manager"] or ["mechanic"]
  createdAt: v.number(),
  updatedAt: v.number(),
})
```

### Admin UI: `/admin/plans`

- **Plan list**: cards showing all plans with name, pricing, active/inactive toggle, and subscriber count
- **Create plan form**: name, description, features (dynamic list), limits, monthly/annual pricing, applicable roles
- **Edit plan**: same form; changing price creates a new Stripe Price (old price archived, existing subscribers grandfathered)
- **Delete plan**: blocked unless 0 subscribers OR admin selects a reassignment target tier first; modal shows affected user count and confirms reassignment before deletion; Stripe product is archived (not deleted)
- **Reorder**: drag-and-drop sort order for pricing page display

### Convex mutations

| Mutation | Behavior |
|---|---|
| `plans.createPlan` | Creates Stripe Product + 2 Prices (monthly, annual) → saves IDs back to Convex |
| `plans.updatePlan` | Updates non-price fields in-place; if price changed → creates new Stripe Prices, archives old |
| `plans.deletePlan` | Requires `reassignToId`; bulk-updates all subscription rows → archives Stripe product |
| `plans.toggleActive` | Flips `isActive`; does not touch Stripe |

---

## Phase 1 — Platform Subscriptions (Track A)

### Who this serves

Owners, fleet managers, and mechanics paying for QR Captain access.

### New Convex table: `subscriptions`

```ts
subscriptions: defineTable({
  userId: v.id("users"),
  planId: v.id("plans"),
  status: v.union(
    v.literal("active"),
    v.literal("trialing"),
    v.literal("past_due"),
    v.literal("cancelled"),
    v.literal("incomplete")
  ),
  interval: v.union(v.literal("monthly"), v.literal("annual")),
  stripe: v.object({
    customerId: v.string(),
    subscriptionId: v.string(),
    currentPeriodStart: v.number(),
    currentPeriodEnd: v.number(),
    cancelAtPeriodEnd: v.boolean(),
  }),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_user", ["userId"])
  .index("by_stripe_customer", ["stripe.customerId"])
  .index("by_stripe_subscription", ["stripe.subscriptionId"])
```

### Subscription flow

1. User hits a paywalled feature or visits `/pricing`
2. App reads their current plan from `subscriptions.getMyPlan`
3. User selects a plan + interval → Convex action creates a Stripe Checkout Session → returns URL → redirect to Stripe-hosted checkout
4. After payment: Stripe fires `checkout.session.completed` → Convex webhook handler writes subscription row
5. All subsequent billing (renewals, failures, upgrades) handled via webhooks only

### Webhook handlers

| Event | Action |
|---|---|
| `checkout.session.completed` | Create/update subscription row |
| `customer.subscription.updated` | Sync status, plan, interval |
| `customer.subscription.deleted` | Mark cancelled, downgrade to free tier |
| `invoice.payment_failed` | Set `past_due`, send notification to user |
| `invoice.payment_succeeded` | Reset to active, extend period |

### Feature gating

- Convex helper `requirePlan(ctx, minPlanLevel)` — reads subscription row, throws `Errors.PLAN_LIMIT_EXCEEDED` if below threshold
- Called at the top of every mutation that is plan-gated
- UI reads `subscriptions.getMyPlan` and renders upgrade prompts at paywall boundaries

### Billing portal

- User visits `/profile/billing` → Convex action creates Stripe Billing Portal Session → redirect
- Stripe portal handles: view receipts, update payment method, cancel, download invoices

---

## Phase 2 — Stripe Connect for Mechanics (Track B)

### Connect flavor: Express

Express is the right choice because:
- Stripe handles identity verification, payout scheduling, and 1099 compliance
- Mechanics get a Stripe-hosted dashboard for their payouts and history
- We don't need to build a custom payout UI
- Onboarding is a redirect flow, not an embedded form
- Standard gives too much control back to us (more compliance burden); Custom requires building everything from scratch

### New fields on `users` table (mechanic-specific)

```ts
stripeConnect: v.optional(v.object({
  accountId: v.string(),
  status: v.union(
    v.literal("pending"),
    v.literal("active"),
    v.literal("restricted"),
    v.literal("rejected")
  ),
  chargesEnabled: v.boolean(),
  payoutsEnabled: v.boolean(),
  detailsSubmitted: v.boolean(),
  connectedAt: v.number(),
}))
```

### Mechanic Connect onboarding flow

1. Mechanic visits `/profile/payments` (new tab, part of mechanic onboarding wizard)
2. No Connect account: "Connect Stripe" button → Convex action creates Express account → returns account link URL → redirect to Stripe-hosted onboarding
3. After onboarding: Stripe fires `account.updated` → Convex syncs `stripeConnect` status
4. Mechanic redirected back to `/profile/payments` with confirmation state
5. If not fully verified: banner with link to re-enter Stripe onboarding

### Mechanic invoicing flow

**Creating:**
1. Completed work order → "Create Invoice" button (gated: mechanic must have `chargesEnabled: true`)
2. Invoice form pre-populated from work order (line items, labor, parts)
3. Submit → Convex action calls Stripe Invoices API on mechanic's behalf using `accountId` → creates Stripe Invoice in draft
4. Mechanic previews (Stripe-hosted), then "Send to Client"
5. Stripe emails client directly from mechanic's account; returns hosted invoice URL

**Client viewing:**
- Client sees invoices in their dashboard via `invoices.getMyInvoices` (filtered by `clientEmail`)
- Each card: service description, amount, status, due date, "View & Pay" → Stripe-hosted invoice URL
- Status updates live via webhook: `invoice.paid` → "Paid ✓" badge

### New Convex table: `invoices` (lightweight mirror only)

```ts
invoices: defineTable({
  mechanicId: v.id("users"),
  clientId: v.optional(v.id("users")),
  clientEmail: v.string(),
  workOrderId: v.optional(v.id("workOrders")),
  stripe: v.object({
    invoiceId: v.string(),
    status: v.union(
      v.literal("draft"),
      v.literal("open"),
      v.literal("paid"),
      v.literal("void"),
      v.literal("uncollectible")
    ),
    hostedInvoiceUrl: v.string(),
    pdfUrl: v.string(),
    amountDue: v.number(),
    amountPaid: v.number(),
    dueDate: v.optional(v.number()),
  }),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_mechanic", ["mechanicId"])
  .index("by_client", ["clientId"])
  .index("by_client_email", ["clientEmail"])
  .index("by_work_order", ["workOrderId"])
  .index("by_stripe_invoice", ["stripe.invoiceId"])
```

### Connect webhook handlers

| Event | Action |
|---|---|
| `account.updated` | Sync `stripeConnect` fields on user record |
| `invoice.created` | Write to Convex invoice mirror |
| `invoice.sent` | Update status |
| `invoice.paid` | Update status, notify mechanic |
| `invoice.payment_failed` | Update status, notify mechanic |
| `invoice.voided` | Update status |

---

## Phase 3 — Webhook Infrastructure

### Single entry point

All Stripe webhooks hit one Convex HTTP action: `POST /api/stripe-webhook`

Two webhook endpoints registered in Stripe:
- **Platform endpoint** — subscription + billing events (account-level)
- **Connect endpoint** — Connect account events (fires for all connected mechanic accounts)

### Every handler must:

1. Verify Stripe signature (`stripe.webhooks.constructEvent`)
2. Be idempotent — check if Stripe event ID was already processed before writing
3. Write an audit log entry

### New Convex table: `stripeEvents` (idempotency log)

```ts
stripeEvents: defineTable({
  stripeEventId: v.string(),
  type: v.string(),
  processedAt: v.number(),
})
  .index("by_event_id", ["stripeEventId"])
```

---

## Implementation Sprints

### Sprint 1 — Foundation & Admin Plan Management
- Add `plans`, `subscriptions`, `invoices`, `stripeEvents` tables to Convex schema
- Install `stripe` npm package; configure `STRIPE_SECRET_KEY` env var
- Build webhook HTTP action endpoint + signature verification
- Build `/admin/plans` CRUD UI (create, edit, delete with reassignment, reorder, toggle active)
- Stripe Product + Price creation on plan save

### Sprint 2 — Platform Subscriptions
- Subscription checkout flow (Stripe Checkout Sessions)
- Webhook handlers for subscription lifecycle
- `requirePlan()` guard helper in Convex
- Billing portal integration at `/profile/billing`
- Dynamic pricing page reading from `plans` table
- Paywall prompt UI components

### Sprint 3 — Stripe Connect (Mechanic Invoicing)
- Express account creation + onboarding redirect
- `account.updated` webhook → user record sync
- Invoice creation flow from completed work order
- Invoice webhook handlers + Convex mirror writes
- Client invoice view in owner/fleet manager dashboard
- Mechanic Connect step in onboarding wizard

### Sprint 4 — Remove Old Invoice Module
- Delete `convex/invoices.ts`
- Remove invoice routes, navigation entries, UI components
- Migrate work order cross-references to new lightweight `invoices` mirror

### Sprint 5 — Tests + Hardening
- Webhook handler unit tests (signature verification, idempotency)
- Plan gating integration tests
- Connect onboarding flow tests
- Stripe event replay tests (ensure handlers are truly idempotent)

---

## Open Decisions Waiting on Client

| Decision | Blocks |
|---|---|
| Tier names, feature lists, prices | Pricing page content (admin UI unblocked) |
| Platform fee on mechanic invoices? (commission vs flat subscription) | Connect setup — application fee config |
| Is there a free tier? What are its limits? | Feature gating wiring |
| Payout schedule for mechanics (daily / weekly / monthly) | Express account configuration |
| Annual billing at launch or monthly-only first? | Small — schema supports both; can ship monthly-only |

---

## Environment Variables Required

```
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...             # platform endpoint
STRIPE_CONNECT_WEBHOOK_SECRET=whsec_...     # Connect endpoint
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_...
```

---

## Related Files

- `convex/schema.ts` — tables: `plans`, `subscriptions`, `invoices`, `stripeEvents`
- `convex/plans.ts` — plan CRUD mutations
- `convex/subscriptions.ts` — subscription queries + checkout action
- `convex/stripeWebhook.ts` — HTTP action webhook router
- `convex/stripeConnect.ts` — Connect account management
- `apps/web/app/(tabs)/admin/plans/` — admin plan management UI
- `apps/web/app/(tabs)/profile/billing/` — user billing portal
- `apps/web/app/pricing/` — public pricing page
