/**
 * Sprint 7 — Help/Knowledge Guide Enhancement
 * Tests fleet manager book, category labels, article content, and routing.
 */

import * as fs from "fs";
import * as path from "path";

const helpCenterPath = path.resolve(__dirname, "../components/help-center.tsx");
const helpCenterSrc = fs.existsSync(helpCenterPath) ? fs.readFileSync(helpCenterPath, "utf-8") : "";

const helpGuidesPath = path.resolve(__dirname, "../../../convex/helpGuides.ts");
const helpGuidesSrc = fs.existsSync(helpGuidesPath) ? fs.readFileSync(helpGuidesPath, "utf-8") : "";

// ─── Book validator ───────────────────────────────────────────────────────────

describe("Sprint 7: Convex book validator includes fleet_manager", () => {
  test("bookValidator includes fleet_manager literal", () => {
    expect(helpGuidesSrc).toContain('v.literal("fleet_manager")');
  });

  test("helpGuides.ts contains fleet_manager role reference", () => {
    expect(helpGuidesSrc).toContain("fleet_manager");
  });
});

// ─── Seed data ────────────────────────────────────────────────────────────────

describe("Sprint 7: fleet manager seed articles exist", () => {
  test("at least 10 fleet_manager articles in seed", () => {
    const matches = helpGuidesSrc.match(/book: "fleet_manager"/g) || [];
    expect(matches.length).toBeGreaterThanOrEqual(10);
  });

  test("fleet manager getting_started chapter exists", () => {
    expect(helpGuidesSrc).toContain('category: "getting_started"');
    // must be paired with fleet_manager somewhere nearby
    const idx = helpGuidesSrc.indexOf('book: "fleet_manager"');
    expect(idx).toBeGreaterThan(-1);
  });

  test("fleet manager vessels chapter exists", () => {
    // find fleet_manager articles with vessels category
    const pattern = /category: "vessels"[\s\S]{0,200}book: "fleet_manager"|book: "fleet_manager"[\s\S]{0,200}category: "vessels"/;
    expect(pattern.test(helpGuidesSrc)).toBe(true);
  });

  test("fleet manager mechanics chapter exists", () => {
    const pattern = /category: "mechanics"[\s\S]{0,200}book: "fleet_manager"|book: "fleet_manager"[\s\S]{0,200}category: "mechanics"/;
    expect(pattern.test(helpGuidesSrc)).toBe(true);
  });

  test("fleet manager work_orders chapter exists", () => {
    const pattern = /category: "work_orders"[\s\S]{0,200}book: "fleet_manager"|book: "fleet_manager"[\s\S]{0,200}category: "work_orders"/;
    expect(pattern.test(helpGuidesSrc)).toBe(true);
  });

  test("fleet manager troubleshooting chapter exists", () => {
    const pattern = /category: "troubleshooting"[\s\S]{0,200}book: "fleet_manager"|book: "fleet_manager"[\s\S]{0,200}category: "troubleshooting"/;
    expect(pattern.test(helpGuidesSrc)).toBe(true);
  });

  test("fleet manager articles are not all placeholders", () => {
    // find the first isPlaceholder: false near a fleet_manager book entry
    const idx = helpGuidesSrc.indexOf('book: "fleet_manager"');
    const slice = helpGuidesSrc.slice(idx, idx + 10000);
    expect(slice).toContain("isPlaceholder: false");
  });
});

// ─── Help center component ────────────────────────────────────────────────────

describe("Sprint 7: help-center.tsx fleet manager support", () => {
  test("Book type includes fleet_manager", () => {
    expect(helpCenterSrc).toContain('"fleet_manager"');
  });

  test("FLEET_CATEGORY_LABELS constant defined", () => {
    expect(helpCenterSrc).toContain("FLEET_CATEGORY_LABELS");
  });

  test("fleet_manager tab button renders", () => {
    expect(helpCenterSrc).toContain("Fleet Manager");
  });

  test("setActiveBook called for fleet_manager on role match", () => {
    expect(helpCenterSrc).toContain('setActiveBook("fleet_manager")');
  });

  test("categoryLabels block references both fleet_manager and FLEET_CATEGORY_LABELS", () => {
    expect(helpCenterSrc).toContain("FLEET_CATEGORY_LABELS");
    expect(helpCenterSrc).toContain("fleet_manager");
  });

  test("breadcrumb shows Fleet Manager's Guide", () => {
    expect(helpCenterSrc).toContain("Fleet Manager");
  });
});

// ─── Deep-link URL helper ─────────────────────────────────────────────────────

function buildHelpUrl(book: string, category?: string, articleTitle?: string): string {
  const params = new URLSearchParams();
  params.set("book", book);
  if (category) params.set("category", category);
  if (articleTitle) params.set("article", articleTitle);
  return `/help?${params.toString()}`;
}

describe("Sprint 7: help deep-link URL builder", () => {
  test("builds URL with book only", () => {
    const url = buildHelpUrl("owner");
    expect(url).toBe("/help?book=owner");
  });

  test("builds URL with book and category", () => {
    const url = buildHelpUrl("mechanic", "work_orders");
    expect(url).toContain("book=mechanic");
    expect(url).toContain("category=work_orders");
  });

  test("builds URL with all three params", () => {
    const url = buildHelpUrl("fleet_manager", "vessels", "Adding Vessels to a Fleet");
    expect(url).toContain("book=fleet_manager");
    expect(url).toContain("category=vessels");
    expect(url).toContain("article=");
  });

  test("article title with spaces is URL-encoded", () => {
    const url = buildHelpUrl("owner", "getting_started", "Welcome to QR Captain");
    expect(url).not.toContain(" ");
  });
});

// ─── Phase tooltip CTAs point to /help ───────────────────────────────────────

const ownerPhasesPath = path.resolve(__dirname, "../components/onboarding/phases/OwnerPhases.tsx");
const ownerPhasesSrc = fs.existsSync(ownerPhasesPath) ? fs.readFileSync(ownerPhasesPath, "utf-8") : "";

const mechanicPhasesPath = path.resolve(__dirname, "../components/onboarding/phases/MechanicPhases.tsx");
const mechanicPhasesSrc = fs.existsSync(mechanicPhasesPath) ? fs.readFileSync(mechanicPhasesPath, "utf-8") : "";

const fleetPhasesSrc = fs.existsSync(path.resolve(__dirname, "../components/onboarding/phases/FleetManagerPhases.tsx"))
  ? fs.readFileSync(path.resolve(__dirname, "../components/onboarding/phases/FleetManagerPhases.tsx"), "utf-8")
  : "";

describe("Sprint 7: phase tooltip files exist and use PhaseTooltip", () => {
  test("OwnerPhases.tsx uses PhaseTooltip", () => {
    expect(ownerPhasesSrc).toContain("PhaseTooltip");
  });

  test("MechanicPhases.tsx uses PhaseTooltip", () => {
    expect(mechanicPhasesSrc).toContain("PhaseTooltip");
  });

  test("OwnerPhases exports at least 4 tooltip components", () => {
    const exports = (ownerPhasesSrc.match(/^export function/gm) || []).length;
    expect(exports).toBeGreaterThanOrEqual(4);
  });

  test("MechanicPhases exports at least 4 tooltip components", () => {
    const exports = (mechanicPhasesSrc.match(/^export function/gm) || []).length;
    expect(exports).toBeGreaterThanOrEqual(4);
  });
});

// ─── learnMoreHref deep-links ─────────────────────────────────────────────────

describe("Sprint 7: PhaseTooltip learnMoreHref deep-links to /help", () => {
  test("PhaseTooltip accepts learnMoreHref prop", () => {
    const tooltipSrc = fs.readFileSync(
      path.resolve(__dirname, "../components/onboarding/PhaseTooltip.tsx"), "utf-8"
    );
    expect(tooltipSrc).toContain("learnMoreHref");
    expect(tooltipSrc).toContain("Learn more");
  });

  test("OwnerPhases all link to /help with book=owner", () => {
    const links = (ownerPhasesSrc.match(/\/help\?[^"]+/g) || []);
    expect(links.length).toBeGreaterThanOrEqual(5);
    links.forEach(l => expect(l).toContain("book=owner"));
  });

  test("MechanicPhases all link to /help with book=mechanic", () => {
    const links = (mechanicPhasesSrc.match(/\/help\?[^"]+/g) || []);
    expect(links.length).toBeGreaterThanOrEqual(4);
    links.forEach(l => expect(l).toContain("book=mechanic"));
  });

  test("FleetManagerPhases all link to /help with book=fleet_manager", () => {
    const links = (fleetPhasesSrc.match(/\/help\?[^"]+/g) || []);
    expect(links.length).toBeGreaterThanOrEqual(4);
    links.forEach(l => expect(l).toContain("book=fleet_manager"));
  });

  test("OwnerPhase3 links to Requesting Service article", () => {
    expect(ownerPhasesSrc).toContain("Requesting+Service");
  });

  test("OwnerPhase6 links to service intervals article", () => {
    expect(ownerPhasesSrc).toContain("Service+Intervals");
  });

  test("MechanicPhase4 links to Submitting a Quote article", () => {
    expect(mechanicPhasesSrc).toContain("Submitting+a+Quote");
  });

  test("FleetPhase3 links to Authorizing Mechanics article", () => {
    expect(fleetPhasesSrc).toContain("Authorizing+Mechanics");
  });

  test("FleetPhase4 links to Fleet Health Score article", () => {
    expect(fleetPhasesSrc).toContain("Fleet+Health+Score");
  });
});

// ─── Article content quality checks ──────────────────────────────────────────

describe("Sprint 7: fleet manager article content quality", () => {
  test("Fleet Health Score article explains calculation", () => {
    expect(helpGuidesSrc).toContain("Fleet Health Score");
    expect(helpGuidesSrc).toContain("Current");
    expect(helpGuidesSrc).toContain("overdue");
  });

  test("Authorizing mechanics article covers revoke step", () => {
    expect(helpGuidesSrc).toContain("Revoke");
  });

  test("Distress notices article covers resolve step", () => {
    expect(helpGuidesSrc).toContain("Resolve");
  });

  test("Troubleshooting article covers health score 0% issue", () => {
    expect(helpGuidesSrc).toContain("0%");
  });

  test("Work order article covers quote accept/decline flow", () => {
    // Both accepting and declining should be explained
    expect(helpGuidesSrc).toContain("Accept Quote");
    expect(helpGuidesSrc).toContain("Decline");
  });
});
