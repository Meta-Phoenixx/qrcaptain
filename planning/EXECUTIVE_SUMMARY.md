# QR Captain - Executive Summary
**Project Status: Pre-Launch — Sprint 9 Complete, Ready for Beta**
**Last Updated: December 11, 2026**

---

## 1. Project Overview

**QR Captain** is a comprehensive vessel maintenance tracking platform designed for boat owners and marine mechanics. The platform enables users to:
- Scan QR codes on vessels to access complete maintenance history
- Document maintenance work with photos, parts lists, and warranty information
- Track work order quotes and completion status
- Build mechanic directories and ratings
- Manage vessel equipment manifests and service schedules

**Target Users:**
- Boat owners (vessel managers)
- Professional marine mechanics
- Fleet operators
- Marine service businesses

**Partnership:** Walden Marine x QR Captain (co-branding on public-facing features)

---

## 2. Technology Stack

### Architecture
**Turborepo monorepo** with three integrated applications:
- **Web App:** Next.js 14 (App Router), Tailwind CSS, TypeScript
- **Mobile App:** React Native + Expo with native routing
- **Backend:** Convex (real-time database, authentication, serverless functions, file storage)
- **Shared:** TypeScript types and validation schemas

### Infrastructure
- **Authentication:** Convex Auth (@convex-dev/auth) with password + OTP via Resend
- **Email Service:** Resend API for transactional emails
- **Deployment:** Vercel (web), Expo (mobile), Convex Cloud (backend)
- **Domain:** theqrcaptain.com

### Brand Identity
- **Color Palette:** Custom "captain" palette (sky-blue family)
- **Typography:** Ubuntu (headings) + Inter (body)
- **Design System:** Glassmorphism UI with dark theme support

---

## 3. User Roles & Access Control

Three role-based user tiers with enforced permissions across all Convex functions:

| Role | Use Case | Key Permissions |
|------|----------|-----------------|
| **Admin** | Platform management & oversight | System stats, settings, announcements, user management, donations/raffle tracking |
| **Owner** | Boat owner/fleet manager | Create vessels, request work, view history, rate mechanics, manage access |
| **Mechanic** | Marine service professional | Submit quotes, track work orders, request vessel access, manage schedule, accept ratings |

---

## 4. Completed Features

### 4.1 Public-Facing Features
✅ **Marketing Landing Page**
- Dark glassmorphism design (reflect.app style)
- Hero section with animated gradients
- Feature showcase grid (QR scanning, real-time tracking, equipment manifest, verified history)
- Owner-specific features (6 cards)
- Mechanic-specific features (6 cards)
- Countdown timer to launch (June 11, 2026) with purple glow animation
- Beta program signup section
- Responsive mobile/desktop layouts

✅ **Waitlist Signup Page**
- Email collection with role interest (Owner / Mechanic / Both)
- Live waitlist count display
- Confirmation emails via Resend
- Admin tracking in control panel

✅ **Donation Page** (Cass Walden missionary aviation partnership)
- 4 preset donation tiers ($25, $50, $100, $250)
- Custom amount input
- Donor information form (name, email, phone, message)
- Live donation tally showing:
  - Total raised
  - Donor count
  - 90/10 cause split breakdown
- VIP access incentive messaging
- Partnership branding (Walden Marine + QR Captain)
- Confirmation emails with VIP promise
- Admin panel with edit/delete capabilities

✅ **Raffle Entry Page** (Safety Harbor Slam 50/50 raffle - kept unlinked)
- Ticket tier selection (single/popular/value/bigdog)
- Live pot tracking with 50/50 winner/cause split
- Participant registration
- Confirmation emails
- Admin panel with ticket count editing
- Partnership logos and flyer

### 4.2 Core Platform Features

✅ **Vessel Management**
- Create/register vessels
- Equipment manifest (15 equipment categories)
- QR code generation and scanning
- Vessel access permissions for mechanics

✅ **Work Order System**
- Create work order requests (owners)
- Quote request/submission workflow
- Work order lifecycle (quote_requested → quoted → in_progress → completed/declined/cancelled)
- Status tracking and updates
- Photo attachments (before/during/after)
- Parts list management
- Warranty tracking

✅ **Rating System**
- Mechanics rated by owners (⭐ star ratings)
- Owners rated by mechanics (🔧 wrench ratings)
- Rating history and metrics
- Mechanic performance dashboard

✅ **Mechanic Directory**
- Search and discovery
- Profile with ratings and service history
- Preferred mechanics list
- Access request workflow

✅ **Messaging System**
- Direct messaging between users
- Conversation history
- Real-time updates

✅ **Notifications**
- 15+ notification types
- Work order updates
- Rating notifications
- Message alerts
- Access requests
- Announcement broadcasts

✅ **Admin Control Panel**
- **Overview Tab:** System statistics (users, vessels, work orders)
- **Settings Tab:** Configurable system parameters (notifications, mechanics, owners, work orders)
- **Announcements Tab:** Broadcast messages to all users
- **Donations Tab:** Donation tracking with edit/delete & notification emails
- **Waitlist Tab:** Signup management and role analytics
- **Raffle Tab:** Entry tracking with ticket count editing & notification emails
- Moved from modal to dedicated `/admin` page

### 4.3 Authentication & Security
✅ **User Authentication**
- Password-based auth with OTP verification
- Email-based password reset
- Role-based access control (RBAC) on all backend functions
- Session management

✅ **Email Verification & Notifications**
- Confirmation emails for:
  - Account signup
  - Waitlist signup
  - Donations (with VIP access messaging)
  - Raffle entries
  - Donation/raffle changes (admin updates)
  - Donation/raffle deletion notifications

---

## 5. Features by User Role

### Boat Owners
- Register vessels with equipment
- Request maintenance work
- View service history
- Rate mechanics
- Manage mechanic access
- Track work order progress
- Direct messaging with mechanics

### Mechanics
- Browse available work
- Submit quotes
- Update work order status
- Request vessel access
- Build rating portfolio
- View performance metrics
- Accept/decline jobs

### Admins
- Monitor system health (users, vessels, work orders)
- Configure system settings
- Broadcast announcements
- Track fundraising (donations, raffle)
- Manage waitlist signups
- Edit/delete fundraising entries with notification emails

---

## 6. Marketing & Fundraising Integration

✅ **Public Landing Page** (theqrcaptain.com/)
- Glassmorphic design with animated hero
- Feature education
- Call-to-action: "Join Waitlist" button
- "Donate" button (gold) with heart icon
- Countdown timer (Q2 2026 launch)

✅ **Waitlist System**
- Pre-launch interest capture
- Role segmentation (owner/mechanic/both)
- Email confirmation
- Real-time count display on landing page

✅ **Donation Program** (theqrcaptain.com/donate)
- Supporting Cass Walden's missionary aviation training
- 90% to cause, 10% operational
- VIP platform access as incentive
- Email confirmation with VIP messaging

✅ **Raffle Program** (Safety Harbor Slam 50/50)
- Partnership with Walden Marine
- 50/50 winner/cause split
- Live pot tracking
- Ticket tier pricing system

---

## 7. Recent Updates (Sprint 9 — December 2026)

**Sprint 9 merged to `main` on December 11, 2026. All items below are live on production.**

**Stripe Integration — COMPLETE ✅**
- `plans` / `plansActions` — admin plan CRUD + Stripe Product/Price sync
- `subscriptions` / `subscriptionsActions` — Stripe Checkout + Billing Portal
- `stripeConnect` / `stripeConnectActions` — Stripe Connect Express onboarding + mechanic invoicing
- `stripeWebhook` / `stripeWebhookInternal` — both webhook endpoints live with Web Crypto HMAC verification
- Schema: `plans`, `subscriptions`, `invoices`, `stripeEvents` tables all in production
- Convex: all actions correctly split into Node.js runtime files

**Onboarding Flows — COMPLETE ✅**
- Phase 1 blocking wizard for all 3 roles (owner / mechanic / fleet manager)
- All contextual phase tooltips mounted on correct routes
- "Restart Onboarding" button on Profile page for all roles
- Convex backend: `completeOnboardingPhase`, `getOnboardingStatus`, `restartOnboarding` mutations live

**Dashboard Refactor — COMPLETE ✅**
- Split 2729-line `dashboard.tsx` into `OwnerDashboard`, `MechanicDashboard`, `AdminDashboard`
- `components/dashboard/index.ts` barrel export (VesselDetailModal, all dashboard components)
- TypeScript errors resolved across 30 UI components

**Earlier Sprints (5–8) — All Confirmed Live ✅**
- `helpGuides`, `mechanicDirectory`, `ratings`, `fleetDashboard`, `notifications` all deployed
- Auth, audit logs, announcements, security fixes (H-01 through H-05) all live

---

## 8. Deployment Status

| Environment | Status | URL |
|---|---|---|
| **Production Web** | ✅ Live | theqrcaptain.com |
| **Production Backend** | ✅ Live | Convex Cloud (striped-greyhound-919) |
| **Production Mobile** | 📋 Ready for submission | Expo (not yet in app stores) |
| **Admin Email** | ✅ Verified | admin@meta-phoenix.io |
| **Email Service** | ✅ Verified | Resend (theqrcaptain.com domain) |

**Latest Deployment:** Sprint 9 merged to `main` December 11, 2026 — Stripe integration, onboarding, dashboard refactor all live

---

## 9. Database Schema

**Core Tables:**
- `users` — Account records with role (admin/owner/mechanic)
- `vessels` — Registered boats with QR codes
- `vesselEquipment` — Equipment categories per vessel
- `workOrders` — Job requests and tracking
- `workOrderParts` — Parts used in jobs
- `workOrderPhotos` — Before/during/after images
- `mechanicRatings` — Owner ratings of mechanics
- `ownerRatings` — Mechanic ratings of owners
- `preferredMechanics` — Owner's mechanic directory
- `mechanicMetrics` — Cached performance stats
- `notifications` — User alerts (15 types)
- `messages` — Direct messaging
- `announcements` — Admin broadcasts
- `helpGuides` — In-app documentation
- `appSettings` — Configurable system parameters
- **`waitlistSignups`** — Pre-launch signups
- **`donationEntries`** — Donation records
- **`raffleEntries`** — Raffle participation
- **`plans`** — Subscription tier definitions (synced to Stripe)
- **`subscriptions`** — Per-user subscription state (synced from Stripe webhooks)
- **`invoices`** — Mechanic invoice mirror (Stripe Connect)
- **`stripeEvents`** — Webhook event log

---

## 10. Outstanding Items & Known Issues

### Minor
- Mobile app not yet submitted to app stores (ready for submission)
- Some CSS animations optimized but not extensively tested on older browsers
- Help guides not fully populated (placeholder structure exists)
- Jest tests for Stripe flows not yet written (CLAUDE.md hard rule — needed pre-launch)
- Stripe webhook end-to-end smoke test with real Stripe events not yet run

### None Critical ⚓
Platform is feature-complete. Stripe integration, onboarding, and dashboard refactor are all live on production.

---

## 11. Development Roadmap - Next Phase

### Immediate Post-Launch (Q2 2026)
- Mobile app store submissions (iOS App Store, Google Play)
- Beta user onboarding & support
- In-app help documentation completion
- Analytics dashboard for admins
- Push notifications for mobile

### Phase 2 (Q3 2026)
- Advanced search & filtering
- Scheduled maintenance reminders
- Parts inventory tracking
- Invoice/billing integration
- Payment processing for work orders
- API documentation for third-party integrations

### Phase 3 (Q4 2026+)
- Multi-vessel dashboard
- Fleet analytics
- Mechanic team management
- Warranty claim integration
- Document storage (repair records, certifications)
- Compliance reporting

### Future Considerations
- Vessel insurance integration
- Marine supply ordering
- Seasonal maintenance planning
- Fuel/performance tracking
- Environmental impact metrics

---

---

## 11b. Stripe Integration Plan (December 2026)

The custom invoice module is being removed and replaced entirely by Stripe. Full architecture detail: `planning/stripe-integration-plan.md`.

### Two tracks running in parallel

**Track A — Platform Subscriptions (Stripe Billing)**
QR Captain's own subscription tiers (Free / Pro / Enterprise or equivalent) are powered by Stripe Billing. Tier names, prices, feature lists, and limits are **not hard-coded** — they are managed dynamically by an admin via a new `/admin/plans` dashboard. Creating or editing a tier in that dashboard automatically creates/updates the corresponding Stripe Product and Prices. This means the client can define, rename, reprice, and restructure tiers at any time without a code deployment.

| Component | Description |
|---|---|
| `plans` Convex table | Source of truth for tier definitions; synced to Stripe on save |
| `subscriptions` Convex table | Per-user subscription state; synced from Stripe webhooks |
| Stripe Checkout | Hosted payment flow for new subscriptions |
| Stripe Billing Portal | Self-serve billing management (update card, cancel, view receipts) |
| Feature gating | `requirePlan()` helper enforced at the Convex function level |

**Track B — Mechanic Invoicing (Stripe Connect Express)**
Mechanics connect their own Stripe accounts via OAuth. They create invoices directly from completed work orders; Stripe sends the invoice and collects payment. QR Captain surfaces invoice status in-app for both the mechanic and the client.

| Component | Description |
|---|---|
| Stripe Connect Express | Each mechanic gets their own Stripe sub-account |
| `invoices` Convex table | Lightweight mirror of Stripe invoice state (IDs + status only) |
| Mechanic invoice flow | Create from work order → preview → send → Stripe emails client |
| Client invoice view | Owner/fleet manager sees invoice status and "View & Pay" link in dashboard |

### Open client decisions needed
- Tier names, feature lists, and prices (admin UI can be built first; pricing page waits)
- Platform fee model for mechanic invoices: commission per invoice vs. flat subscription?
- Free tier: does it exist, and what are its limits?

### Implementation sprints
1. ✅ Foundation: schema + admin plan management UI
2. ✅ Platform subscriptions: checkout, webhooks, feature gating, billing portal
3. ✅ Stripe Connect: mechanic onboarding, invoice creation, client view
4. ✅ Stripe webhook endpoints live (Web Crypto HMAC verification)
5. ⏳ Jest tests for Stripe flows (required by CLAUDE.md before marking complete)
6. ⏳ End-to-end Stripe smoke test with real Stripe test events

---

## 12. Client Action Items

### Required for Launch
1. ✅ Confirm countdown timer target date
2. ✅ Review and approve landing page messaging
3. ✅ Confirm donation page 90/10 split and VIP incentive
4. ✅ Admin email access (admin@meta-phoenix.io)
5. ✅ Domain DNS/email verification (complete)
6. ✅ Security audit complete (H-01 through H-05 all resolved and deployed)
7. ⏳ **Confirm subscription tier names, feature lists, and prices** — needed for pricing page (admin UI unblocked without this)
8. ⏳ **Confirm platform fee model** — commission per mechanic invoice vs. flat subscription fee?
9. ⏳ **Confirm free tier** — does one exist, and what are its limits?

### Recommended Before Beta
1. Define beta user cohort (how many? which mechanics?)
2. ✅ Onboarding flows complete
3. Plan community launch event
4. ✅ Help guide structure in place (content population still needed)
5. Review app store submission requirements for mobile
6. ⏳ Write Jest tests for Stripe flows
7. ⏳ Run Stripe webhook smoke test with test events

### Strategic Decisions
1. **Mobile Strategy:** Release web first, mobile in app stores after launch?
2. **Beta Incentives:** Offer free/discounted premium tier to beta users?
3. **Expansion:** Plan for boat types beyond saltwater fishing (powerboats, sailboats, etc.)?
4. **Partner Growth:** Walden Marine as primary launch partner, others to follow?
5. **Geographic Focus:** Launch region-specific first or nationwide?
6. **Annual Billing:** Offer annual discount at launch or monthly-only first?

---

## 13. Metrics to Track

**Awareness & Signup:**
- Waitlist signup rate
- Landing page traffic
- Conversion (visitors → waitlist)

**Fundraising:**
- Donation total & average gift
- Donor count
- Raffle revenue

**Engagement:**
- Active users (daily/weekly/monthly)
- Work orders created & completed
- Ratings submitted
- Messaging volume

**Quality:**
- App crashes/errors
- Support ticket volume
- User satisfaction (NPS)

---

## 14. Contact & Support

**Platform Admin:** admin@meta-phoenix.io  
**Email Support:** support@theqrcaptain.com (configure in Resend)  
**Repository:** https://github.com/Meta-Phoenixx/qrcaptain  
**Backend Deployment:** Convex Cloud (striped-greyhound-919)  

---

**Next Steps:** Schedule kickoff meeting to review roadmap, confirm beta launch strategy, and align on Phase 2 priorities.
