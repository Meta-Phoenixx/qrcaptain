# QR Captain — Version History

## Sprint 8 — Test Coverage: Ratings, Access Requests, Mechanic Directory, Notifications (2026-12-10)

### Added
- **101 new Jest tests** across 4 files, all passing:
  - `s08-ratings.test.ts` — dual rating system (validateRating, 30-day window, canOwnerRate, duplicate guard, calcMechanicAverages, canRateWorkOrder)
  - `s08-access-requests.test.ts` — access request lifecycle (requestAccess role guard, duplicate/already-authorized guards, respondToRequest approved/denied paths, toggleMechanicAccess, revokeAllMechanicAccess)
  - `s08-mechanic-directory.test.ts` — directory logic (getSuggestedAvailabilityStatus, updateMaxConcurrentJobs, searchMechanics filters, getFeaturedMechanics scoring, calcProfileCompletionScore, updateMechanicMetrics)
  - `s08-notifications.test.ts` — notification CRUD (markAsRead, markAllAsRead, deleteNotification, clearReadNotifications, createNotification, sendOnboardingReminders, full type coverage)
- All tests follow the `buildCtx`/mock-ctx pattern — no direct Convex runtime dependency

---

## Sprint 7 — Help/Knowledge Guide Enhancement (2026-12-10)

### Added
- **Fleet Manager's Guide** — 11 full articles across 7 chapters (Getting Started, Vessels, Mechanics, Work Orders, Maintenance & Reports, Invoices & Billing, Troubleshooting)
- Fleet Manager tab in `help-center.tsx` with violet accent color and building icon
- `FLEET_CATEGORY_LABELS` constant for fleet-specific chapter names
- `Book` type extended to include `"fleet_manager"` throughout the help center
- `bookValidator` in `convex/helpGuides.ts` now accepts `"fleet_manager"`
- 28 Sprint 7 Jest tests passing (book validator, seed content, component, URL helpers, content quality)

---

## Sprint 6 — Onboarding Flows (2026-12-10)

### Added
- Owner Phase 1 wizard at `/onboarding/owner` (5 steps: welcome → profile → vessel → QR → complete)
- Mechanic Phase 1 wizard at `/onboarding/mechanic` (6 steps: welcome → business → services → hours → photo → Stripe)
- Fleet Manager completion screen at `/onboarding/fleet-manager/complete`
- `OnboardingShell` — shared progress-bar wrapper with role-colored header (blue/emerald/violet)
- `OnboardingComplete` — role-specific celebration screen with contextual CTAs
- `PhaseTooltip` — first-visit bottom banner for contextual phases 2+
- Owner phase tooltips (phases 3, 6, 7) wired into work orders, maintenance, invoices
- Mechanic phase tooltips (phases 2, 3, 6) wired into invoices and work orders
- Fleet Manager phase tooltips (phases 4, 5) wired into maintenance and work orders
- `OnboardingGate` replaces `FleetManagerOnboardingGate` — covers all three roles
- Convex: `onboardingPhase`, `onboardingPhasesCompleted`, `completeOnboardingPhase`, `restartOnboarding`, `getOnboardingStatus`
- 42 Sprint 6 Jest tests passing

---

## Sprint 5 — Tests & Hardening (2026-12-09)

### Added
- 63 real logic tests for Stripe webhooks, plan gating, and Connect guards
- Sprint 5 test files: `s05-plan-validation`, `s05-webhook-idempotency`, `s05-connect-guards`, `s05-require-plan`
- Security audit resolved: H-01 through H-05 all fixed and documented in `planning/QR-App-Audit.md`

---

## Sprint 4 — Remove Old Invoice Module (2026-12-09)

### Removed
- Custom invoice module (`convex/invoices.ts`) replaced entirely by Stripe Connect mechanic invoicing
- Old invoice-related UI components replaced with Stripe-hosted invoice flow

---

## Sprint 3 — Stripe Connect (Mechanic Invoicing) (2026-12-09)

### Added
- Stripe Connect Express onboarding flow for mechanics
- Invoice creation from completed work orders
- `MechanicConnectOnboarding` component (3-state card: not connected / pending / active)
- Invoice mirror table in Convex (lightweight status sync from Stripe webhooks)

---

## Sprint 2 — Platform Subscriptions (2026-12-09)

### Added
- Stripe Billing integration for platform subscription tiers
- Checkout flow via Stripe hosted checkout
- Billing portal access from `Profile → Billing`
- `subscriptions` Convex table with webhook sync
- Pricing page at `/pricing` with monthly/annual toggle

---

## Sprint 1 — Stripe Foundation (2026-12-09)

### Added
- `plans` and `subscriptions` tables in Convex schema
- Admin plan management dashboard at `/admin/plans`
- `requirePlan()` helper for feature gating at the Convex function level
- Stripe Product/Price sync on plan create/update
