# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

QR Captain is a vessel maintenance tracking platform for boat owners and marine mechanics. Users scan QR codes on boats to access service history and document maintenance work with photos, parts, and warranty info.

**Current Phase: Pre-Launch Hardening + Stripe Integration**
Target: Production launch in ~1 week. Active work streams:
1. **Stripe Integration** — full plan in `planning/stripe-integration-plan.md`. Two tracks: (A) platform subscription tiers via Stripe Billing, (B) mechanic invoicing via Stripe Connect Express. The old custom invoice module (`convex/invoices.ts`) is being removed and replaced.
2. **Onboarding Flows** — per-role guided wizards (owner, mechanic, fleet manager), restartable from Profile.
3. **Help/Knowledge Guide** — searchable, role-aware knowledge base built on the existing help page.
4. **Test Suite Rebuild** — 254/256 existing tests are mocks; rebuilding with real Convex integration tests.

**Key planning docs:**
- `planning/stripe-integration-plan.md` — Stripe architecture, data model, sprint breakdown
- `planning/EXECUTIVE_SUMMARY.md` — project-wide status and roadmap
- `planning/QR-App-Audit.md` — security audit findings ledger (H-01 through H-05 all resolved)

## Architecture Framework

The active architecture standard lives at:

```
02_architecture/project-architecture-rules.md
```

Supporting reference material (Mike's system frameworks):

```
02_architecture/reference/mike-systems-beginner-guide.md
02_architecture/reference/mike-systems-breakdown.md
02_architecture/reference/mike-systems-extraction.md
```

**Before reviewing, planning, or building:** read `02_architecture/project-architecture-rules.md` as the source of truth for layer placement, service layer rules, security rules, and deployment standards.

## Architecture

Turborepo monorepo with three workspaces:

- **`apps/web/`** — Next.js 14 (App Router), Tailwind CSS, TypeScript
- **`apps/mobile/`** — React Native + Expo with expo-router
- **`convex/`** — Convex backend (real-time DB, auth, serverless functions, file storage)
- **`packages/shared/`** — Shared TypeScript types and Zod validations

Web and mobile share the same Convex backend. Auth uses `@convex-dev/auth` with password + OTP (via Resend). Three user roles: `admin`, `owner`, `mechanic` — all Convex functions enforce role-based access control.

## Commands

```bash
# Development (from repo root)
pnpm dev              # All apps via turbo
pnpm dev:web          # Web only (Next.js on localhost:3000)
pnpm dev:mobile       # Mobile only (Expo)
pnpm dev:convex       # Convex backend (cd convex && npx convex dev)

# Build, lint, type-check
pnpm build            # Build all apps
pnpm lint             # Lint all apps
pnpm type-check       # TypeScript checks across all apps

# Tests (web only, from apps/web/)
npm test              # Run Jest tests
npm test -- --testPathPattern=path/to/test  # Single test file

# Convex deployment — ALWAYS run from repo root
pnpm deploy:convex           # Deploy to dev
pnpm deploy:convex:prod      # Deploy to production (striped-greyhound-919)

# Cleanup
pnpm clean            # Remove turbo cache and node_modules
```

## Key Conventions

- **Package manager**: pnpm 9+ (do not use npm/yarn at the root)
- **Node version**: 18+
- **Web routing**: Next.js App Router (`apps/web/app/`)
  - `(auth)/` — auth routes, `(tabs)/` — tab-based dashboard routes
- **Convex functions**: Organized by domain — `users.ts`, `vessels.ts`, `workOrders.ts`, `ratings.ts`, `notifications.ts`, `mechanicDirectory.ts`, etc.
- **Convex auto-generated types**: `convex/_generated/` — never edit these manually
- **Brand colors**: Custom `captain` palette in `apps/web/tailwind.config.ts` (sky-blue family). Never use default Tailwind blue/indigo.
- **Fonts**: Ubuntu for headings (`font-heading`), Inter for body (`font-inter`)
- **Environment variables**: `NEXT_PUBLIC_CONVEX_URL` (web), `EXPO_PUBLIC_CONVEX_URL` (mobile), Convex backend vars set in Convex dashboard

## Always Do First
- **Invoke the `frontend-design` skill** before writing any frontend code, every session, no exceptions.
- **Invoke the `clean-code` skill** after writing code to verify it was properly structured, every session, no exceptions.
- **Invoke the `seo-optimizer` skill** after the page has been completed, run a verification check for SEO and modify where necessary, every session, no exceptions.

## Project Assets
- `photos/` — iOS photos (HEIC/JPG). Use these as real content instead of placeholders.
- `brand_assets/` — Check here first for logos, color guides, and style guides before designing.
- `logo/` — Brand logo files.
- `style-guide/` — Design guidelines.
- `references/` — Reference images for design matching.

## Screenshot Workflow
- Check if Puppeteer is installed (`node -e "require('puppeteer')"`) — if not, install it: `npm install puppeteer`
- **Always screenshot from localhost:** `node screenshot.mjs http://localhost:3000`
- Screenshots are saved to `./temporary screenshots/screenshot-N.png` (auto-incremented).
- Optional label: `node screenshot.mjs http://localhost:3000 label` → `screenshot-N-label.png`
- After screenshotting, read the PNG with the Read tool to analyze it.
- Check: spacing/padding, font size/weight/line-height, colors (exact hex), alignment, border-radius, shadows, image sizing.

## Anti-Generic Guardrails
- **Colors:** Never use default Tailwind palette. Use the `captain` brand palette.
- **Shadows:** Use layered, color-tinted shadows with low opacity. Never flat `shadow-md`.
- **Typography:** Pair Ubuntu (headings) with Inter (body). Tight tracking on large headings, generous line-height on body.
- **Gradients:** Layer multiple radial gradients. Add grain/texture via SVG noise filter.
- **Animations:** Only animate `transform` and `opacity`. Never `transition-all`. Spring-style easing.
- **Interactive states:** Every clickable element needs hover, focus-visible, and active states.
- **Images:** Add gradient overlay and color treatment layer with `mix-blend-multiply`.
- **Spacing:** Use intentional, consistent spacing tokens.
- **Depth:** Use a layering system (base → elevated → floating).

## GitHub & Deployment Rules
- **GitHub repo:** `https://github.com/Meta-Phoenixx/qrcaptain`
- **Branch protection:** Never push directly to `main`. All changes go through a PR.
- **Branch naming:** `feature/`, `fix/`, `refactor/`, `chore/` prefixes.
- **Convex deployments:** Always develop and test against the **dev** Convex deployment first. Never run `npx convex deploy` against production without explicit confirmation.
- **Convex deploy directory — CRITICAL:** ALWAYS run from the repo root. The `convex/` subdirectory's `package.json` is for dependencies only — deploying from inside it wipes all prod functions. Use `pnpm deploy:convex:prod` exclusively.
- **Secrets:** Never commit `.env`, `.env.local`, or any file containing API keys. All secrets live in GitHub repository secrets or Vercel environment variables.

## Hard Rules
- Do a full analysis of the directory to understand the project and update `version_history.md` every session.
- Do not add sections, features, or content not in a reference.
- Do not "improve" a reference design — match it.
- Do not stop after one screenshot pass — at least 2 rounds.
- Do not use `transition-all`.
- Do not use default Tailwind blue/indigo as primary color.
- **For every new feature, write a Jest test in `apps/web/__tests__/` that covers the core functionality before marking the feature complete. No exceptions.**
- **NEVER run `vercel`, `vercel link`, or any Vercel CLI deployment command.** Deployments happen exclusively via the Vercel GitHub Integration — it auto-deploys on every merge to `main`. Running CLI deploys corrupts the project linkage and pushes broken builds to production. If a deploy does not trigger automatically, instruct the user to trigger a redeploy from the Vercel dashboard.

## Role-Access Map

Full audit of every screen, route, and feature by role. Use this as the source of truth when building role-gated UI, onboarding flows, or new features.

### Navigation by Role

| Nav Item | Route | Owner | Mechanic | Fleet Manager |
|---|---|:---:|:---:|:---:|
| Dashboard | `/my-dashboard` | ✅ | ❌ | ❌ |
| My Dashboard | `/home` | ❌ | ✅ | ❌ |
| Command Center | `/fleet` | ❌ | ❌ | ✅ |
| Assigned Fleets | `/fleet` | ❌ | ✅ | ❌ |
| My Vessels | `/my-vessels` | ✅ | ❌ | ❌ |
| Vessels | `/vessels` | ❌ | ❌ | ✅ |
| Work Orders | `/my-work-orders` | ✅ | ❌ | ❌ |
| Work Orders | `/work-orders` | ❌ | ✅ | ✅ |
| Mechanics | `/mechanics` | ✅ | ✅ | ❌ |
| Maintenance | `/maintenance` | ✅ | ❌ | ✅ |
| Calendar | `/calendar` | ✅ | ❌ | ✅ |
| Parts & Inventory | `/parts` | ✅ | ✅ | ✅ |
| Documents | `/documents` | ✅ | ❌ | ✅ |
| Reports | `/reports` | ✅ | ✅ | ✅ |
| Invoices | `/invoices` | ✅ | ✅ | ✅ |
| Alerts | `/alerts` | ✅ | ✅ | ✅ |
| Help / Knowledge Base | `/help` | ✅ | ✅ | ✅ |
| Profile | `/profile` | ✅ | ✅ | ✅ |
| Billing | `/profile/billing` | ✅ | ✅ | ✅ |
| Pricing | `/pricing` | ✅ | ✅ | ✅ |

---

### Owner — Full Feature Map

| Feature | Route / Component | Description |
|---|---|---|
| Dashboard | `/my-dashboard` | Stats: vessels, pending quotes, in-progress jobs, completed jobs. Stat cards link to filtered work order views |
| Recent alerts strip | `/my-dashboard` | Inline preview of unread notifications |
| Request service CTA | `/my-dashboard` → `WorkOrderRequestForm` | Opens inline service request form |
| View vessel details | `/my-dashboard` → `VesselDetailModal` | Click stat card to view vessel inline |
| View mechanic quote | `/my-dashboard` → `QuoteViewer` | Review and accept/decline mechanic quotes |
| My Vessels list | `/my-vessels` | Grid of owned vessels with status, open WO count, service overdue badge |
| Add vessel | `/my-vessels` → `AddVesselModal` | Create new vessel (name, make, model, year, type, reg #, hull ID) |
| Vessel detail page | `/vessel/[vesselId]` | Full vessel profile: edit info, upload photo, service history, QR code, equipment, work orders, documents |
| QR code generate/download/print/email | `/vessel/[vesselId]` | Generate print-quality 6×6 in QR, email to self |
| Vessel onboarding wizard | `/vessel/[vesselId]` → `VesselOnboarding` | Step-by-step vessel setup (profile, equipment, photos, documents) |
| Service history viewer | `/vessel/[vesselId]` → `ServiceHistoryViewer` | Per-vessel service log with engine hours, parts, photos |
| Equipment manifest | `/vessel/[vesselId]` → `EquipmentManifest` | List/add equipment items and parts |
| Vessel documents | `/vessel/[vesselId]` → `VesselDocuments` | Upload registration, insurance, manuals |
| Work Orders list | `/my-work-orders` | All service requests with status tabs (all / quote requested / quoted / in progress / completed) |
| Request service | `/my-work-orders` → `WorkOrderRequestForm` | Submit new service request to a mechanic |
| View/accept quote | `/my-work-orders` → `QuoteViewer` | Review mechanic's quote, accept or decline |
| Work order detail | `/my-work-orders` → `WorkOrderEditor` | Tabs: Details, Parts, Photos, Chat, Rating |
| In-work-order messaging | `WorkOrderEditor` → Chat tab | Real-time message thread with assigned mechanic |
| Rate mechanic | `WorkOrderEditor` → Rating tab | Star rating + review after job completed |
| Mechanics directory | `/mechanics` | Browse/search all mechanics, view profiles, save as preferred |
| Preferred mechanics list | `/mechanics` / Dashboard | Saved mechanics for quick access, with messaging shortcut |
| Request mechanic access | QR scan → `AccessRequestModal` | Scan vessel QR, request mechanic access to vessel |
| Manage mechanic access | Dashboard mechanic section | View mechanics with vessel access, revoke access |
| Maintenance tracker | `/maintenance` | Per-vessel service status (overdue/due soon/current), drill into service history |
| Calendar | `/calendar` | Monthly calendar showing predicted service dates + open work orders by vessel |
| Parts & Inventory | `/parts` | Per-vessel equipment manifest and parts history |
| Documents | `/documents` | Per-vessel document storage (registration, insurance, manuals) |
| Reports | `/reports` | Captain trip reports and distress notices (read access) |
| Invoices | `/invoices` | Invoices received from mechanics (view, Stripe hosted link, download PDF) |
| Alerts / Notifications | `/alerts` | All notifications: work order status, quotes, messages, access requests, invoice events |
| In-alert messaging | `/alerts` → `GeneralMessaging` | Open full message thread from an alert |
| In-alert work order view | `/alerts` → `WorkOrderEditor` | Open work order directly from notification |
| Help center | `/help` | Role-aware knowledge base ("Owner's Guide" + "Mechanic's Guide" tabs) |
| Owner profile | `/profile` | Edit first/last name; view role, email |
| Billing & Subscription | `/profile/billing` | Active plan, renewal date, cancel at period end, billing portal |
| Pricing / upgrade | `/pricing` | Plan comparison, monthly/annual toggle, checkout flow |

---

### Mechanic — Full Feature Map

| Feature | Route / Component | Description |
|---|---|---|
| Dashboard | `/home` | Stats: active jobs, pending quote requests, completed this month, total completed |
| MechanicSpotlight widget | `/home` | Show featured/spotlight mechanic status (own public listing) |
| Notifications panel | `/home` | Real-time notification bell + slide-out panel |
| Work Orders list | `/work-orders` | All assigned jobs with status filters; click to open `WorkOrderEditor` |
| Work order detail | `/work-orders` → `WorkOrderEditor` | Tabs: Details, Parts, Photos, Chat, Rating |
| Submit/update quote | `WorkOrderEditor` → `MechanicQuoteForm` | Enter labor rate, hours, materials, notes to send quote to owner |
| Mark job complete | `WorkOrderEditor` footer | Complete work order, triggers owner notification |
| In-work-order messaging | `WorkOrderEditor` → Chat tab | Real-time thread with vessel owner |
| Rate owner | `WorkOrderEditor` → Rating tab | Star rating + review of owner after job completed |
| Add parts used | `WorkOrderEditor` → Parts tab | Log parts installed with cost |
| Add photos | `WorkOrderEditor` → Photos tab | Upload before/during/after photos |
| Invoice from work order | `/my-work-orders/[id]/invoice` | Line-item invoice builder; requires Stripe Connect active |
| Invoices sent | `/invoices` | View all invoices sent, status (draft/open/paid), Stripe hosted link |
| Stripe Connect setup | `/invoices`, `/profile` → `MechanicConnectOnboarding` | 3-state card: not connected / pending / active |
| Stripe Connect dashboard | `/profile` → Connect section | Link to Stripe Express dashboard once active |
| Assigned Fleets | `/fleet` | View fleets assigned to; see vessels, open work orders |
| Fleet vessel table | `/fleet` → `FleetVesselTable` | Per-fleet vessel list with status, work orders |
| Mechanics directory | `/mechanics` | Browse other mechanics, view profiles |
| Parts & Inventory | `/parts` | View equipment manifests for vessels they have access to |
| Reports | `/reports` | Captain trip reports for fleets they're assigned to |
| Alerts / Notifications | `/alerts` | All notifications: new job assignments, quote accepted/declined, messages, invoice paid |
| In-alert messaging | `/alerts` → `GeneralMessaging` | Open message thread from notification |
| In-alert work order view | `/alerts` → `WorkOrderEditor` | View/edit work order from notification |
| Help center | `/help` | "Mechanic's Guide" book |
| Mechanic profile | `/profile` → `MechanicProfile` | Edit availability status, service areas, service types, hours, bio, license |
| Onboarding progress bar | `MechanicProfile` | Shows completion % of required profile fields |
| Profile page | `/profile` | Edit first/last name; Stripe Connect card shown for mechanics |
| Billing & Subscription | `/profile/billing` | Active plan, billing portal |
| Pricing | `/pricing` | Plan comparison (mechanics can subscribe) |

---

### Fleet Manager — Full Feature Map

| Feature | Route / Component | Description |
|---|---|---|
| Command Center / Fleet Dashboard | `/fleet` → `FleetDashboard` | Multi-fleet selector; health donut score, KPI tiles (vessels, open WOs, overdue, mechanics), fleet vessel list |
| Create fleet | `/fleet` → `FleetCreateModal` | Create named fleet with type |
| Fleet settings | `/fleet` → `FleetSettingsPanel` | 3 tabs: Info (name, description, type), Mechanics (authorize/revoke per fleet), Danger (delete fleet) |
| Fleet vessel table | `/fleet` → `FleetVesselTable` | Per-fleet vessel list with status, work orders, service status |
| Add vessel to fleet | `/fleet` → `FleetAddVesselModal` | Attach existing or new vessel to fleet |
| Assigned mechanic widget | `/fleet` → `AssignedMechanicWidget` | Per-fleet primary mechanic with direct messaging |
| Fleet-level messaging | `/fleet` → `GeneralMessaging` | Message assigned mechanic from fleet dashboard |
| Request work (fleet WO) | `/fleet` → `WorkOrderRequestForm` | Submit service request for a fleet vessel |
| Work order view (fleet) | `/fleet` → `WorkOrderEditor` | Full work order detail from fleet dashboard |
| Vessels page | `/vessels` | Grid of all fleet vessels across all fleets with status and service indicators |
| Add vessel | `/vessels` → `FleetAddVesselModal` | Add new vessel to a fleet |
| Work Orders list | `/work-orders` | All work orders across all fleet vessels; status filters |
| Maintenance tracker | `/maintenance` | Fleet-level service status per vessel (overdue/approaching/OK) |
| Calendar | `/calendar` | Monthly view of predicted service dates and open work orders per fleet |
| Parts & Inventory | `/parts` | Equipment manifests for all fleet vessels |
| Documents | `/documents` | Document storage for all fleet vessels |
| Reports | `/reports` | Captain trip reports and distress notices; can resolve/close reports |
| Invoices | `/invoices` | Invoices received from mechanics for fleet vessels |
| Alerts / Notifications | `/alerts` | All notifications: service overdue, work order events, messages, invoice events, distress notices |
| In-alert messaging | `/alerts` → `GeneralMessaging` | Open message thread from alert |
| Help center | `/help` | Knowledge base |
| Profile page | `/profile` | Edit first/last name; role shown |
| Billing & Subscription | `/profile/billing` | Active plan, billing portal |
| Pricing | `/pricing` | Plan comparison, checkout |
| Onboarding wizard | `/onboarding/fleet-manager` | 4-5 step: logo, business info, tax status, (optional) tax exemption, create first fleet |
| Fleet profile page | `/fleet/profile` | Additional fleet profile view |

---

### Onboarding Phase Map

Each role's onboarding is split into phases. Phase 1 is blocking (required before accessing the app). Phases 2+ are contextual — triggered on first visit to a feature area, dismissible, and stored in Convex (`onboardingPhase` / `onboardingPhaseData` on the users table).

**Owner phases:** Account Setup → Vessel Setup → Requesting Service → Reading Quotes → Tracking Active Jobs → Maintenance & Calendar → Invoices & Billing

**Mechanic phases:** Business Profile → Stripe Connect → Getting First Job → Quoting Jobs → Completing Work Orders → Invoicing

**Fleet Manager phases:** Business & Fleet Setup → Adding Vessels → Authorizing Mechanics → Fleet Dashboard Tour → Work Orders & Service Requests → Reports & Distress Notices

Full phase details: `planning/onboarding-plan.md`

---

## Install Skills
```
npx claude-code-templates@latest --skill=creative-design/mobile-design --yes
npx claude-code-templates@latest --skill=creative-design/ui-ux-pro-max --yes
npx claude-code-templates@latest --skill media/image-enhancer
npx claude-code-templates@latest --skill=business-marketing/seo-optimizer --yes
npx claude-code-templates@latest --skill=business-marketing/content-creator --yes
npx claude-code-templates@latest --skill=development/clean-code --yes
```
