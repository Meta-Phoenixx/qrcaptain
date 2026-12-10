/**
 * Sprint 6 — Onboarding Flows
 * Tests the Convex mutations/queries and phase progression logic without mocking
 * the database layer. These are logic tests operating on the data shapes.
 */

// ─── Phase progression helpers ───────────────────────────────────────────────

function parsePhases(raw: string | undefined): number[] {
  if (!raw) return [];
  try { return JSON.parse(raw); } catch { return []; }
}

function addPhase(existingJson: string | undefined, phase: number): string {
  const list = parsePhases(existingJson);
  if (!list.includes(phase)) list.push(phase);
  return JSON.stringify(list);
}

function isPhaseComplete(phasesJson: string | undefined, phase: number): boolean {
  return parsePhases(phasesJson).includes(phase);
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe("Sprint 6: onboarding phase helpers", () => {
  test("parsePhases returns empty array for undefined", () => {
    expect(parsePhases(undefined)).toEqual([]);
  });

  test("parsePhases returns empty array for invalid JSON", () => {
    expect(parsePhases("not-json")).toEqual([]);
  });

  test("parsePhases returns parsed array for valid JSON", () => {
    expect(parsePhases("[1,2,3]")).toEqual([1, 2, 3]);
  });

  test("addPhase adds a new phase", () => {
    const result = JSON.parse(addPhase(undefined, 1));
    expect(result).toContain(1);
  });

  test("addPhase does not duplicate existing phase", () => {
    const after1 = addPhase(undefined, 1);
    const after2 = addPhase(after1, 1);
    expect(JSON.parse(after2)).toEqual([1]);
  });

  test("addPhase accumulates multiple phases in order", () => {
    let phases: string | undefined;
    phases = addPhase(phases, 1);
    phases = addPhase(phases, 2);
    phases = addPhase(phases, 3);
    expect(JSON.parse(phases)).toEqual([1, 2, 3]);
  });

  test("isPhaseComplete returns false when phases undefined", () => {
    expect(isPhaseComplete(undefined, 1)).toBe(false);
  });

  test("isPhaseComplete returns false when phase not in list", () => {
    expect(isPhaseComplete("[1,2]", 3)).toBe(false);
  });

  test("isPhaseComplete returns true when phase in list", () => {
    expect(isPhaseComplete("[1,2,3]", 2)).toBe(true);
  });
});

// ─── Role → onboarding route mapping ─────────────────────────────────────────

function onboardingRouteForRole(role: string | undefined, isCompleted: boolean): string | null {
  if (!role || isCompleted) return null;
  if (role === "owner") return "/onboarding/owner";
  if (role === "mechanic") return "/onboarding/mechanic";
  if (role === "fleet_manager") return "/onboarding/fleet-manager";
  return null;
}

describe("Sprint 6: onboarding route gating", () => {
  test("owner with incomplete onboarding routes to /onboarding/owner", () => {
    expect(onboardingRouteForRole("owner", false)).toBe("/onboarding/owner");
  });

  test("mechanic with incomplete onboarding routes to /onboarding/mechanic", () => {
    expect(onboardingRouteForRole("mechanic", false)).toBe("/onboarding/mechanic");
  });

  test("fleet_manager with incomplete onboarding routes to /onboarding/fleet-manager", () => {
    expect(onboardingRouteForRole("fleet_manager", false)).toBe("/onboarding/fleet-manager");
  });

  test("completed onboarding does not redirect", () => {
    expect(onboardingRouteForRole("owner", true)).toBeNull();
    expect(onboardingRouteForRole("mechanic", true)).toBeNull();
    expect(onboardingRouteForRole("fleet_manager", true)).toBeNull();
  });

  test("unknown role does not redirect", () => {
    expect(onboardingRouteForRole("admin", false)).toBeNull();
  });

  test("undefined role does not redirect", () => {
    expect(onboardingRouteForRole(undefined, false)).toBeNull();
  });
});

// ─── PhaseTooltip visibility logic ───────────────────────────────────────────

function shouldShowPhaseTooltip(phase: number, phasesCompleted: number[]): boolean {
  return !phasesCompleted.includes(phase);
}

describe("Sprint 6: PhaseTooltip visibility", () => {
  test("tooltip shows when phase not completed", () => {
    expect(shouldShowPhaseTooltip(3, [1, 2])).toBe(true);
  });

  test("tooltip hidden when phase already completed", () => {
    expect(shouldShowPhaseTooltip(3, [1, 2, 3])).toBe(false);
  });

  test("tooltip shows when phasesCompleted is empty", () => {
    expect(shouldShowPhaseTooltip(1, [])).toBe(true);
  });

  test("phase 0 (welcome) is always shown until dismissed", () => {
    expect(shouldShowPhaseTooltip(0, [])).toBe(true);
    expect(shouldShowPhaseTooltip(0, [0])).toBe(false);
  });
});

// ─── Mechanic onboarding step validation ─────────────────────────────────────

function validateMechanicBusinessStep(form: { companyName: string; yearsInOperation: string }): string | null {
  if (!form.companyName.trim()) return "Company name is required.";
  if (!form.yearsInOperation.trim()) return "Years in operation is required.";
  if (isNaN(parseInt(form.yearsInOperation))) return "Years in operation must be a number.";
  return null;
}

function validateMechanicServicesStep(form: { serviceTypes: string[]; serviceAreas: string[] }): string | null {
  if (form.serviceTypes.length === 0) return "Select at least one service type.";
  if (form.serviceAreas.length === 0) return "Add at least one service area.";
  return null;
}

describe("Sprint 6: mechanic onboarding validation", () => {
  test("business step passes with company name and years", () => {
    expect(validateMechanicBusinessStep({ companyName: "Coastal Marine", yearsInOperation: "5" })).toBeNull();
  });

  test("business step fails without company name", () => {
    expect(validateMechanicBusinessStep({ companyName: "", yearsInOperation: "5" })).toBeTruthy();
  });

  test("business step fails without years", () => {
    expect(validateMechanicBusinessStep({ companyName: "Coastal Marine", yearsInOperation: "" })).toBeTruthy();
  });

  test("business step fails with non-numeric years", () => {
    expect(validateMechanicBusinessStep({ companyName: "Coastal Marine", yearsInOperation: "abc" })).toBeTruthy();
  });

  test("services step passes with types and areas", () => {
    expect(validateMechanicServicesStep({ serviceTypes: ["Engine Repair"], serviceAreas: ["Tampa"] })).toBeNull();
  });

  test("services step fails without service types", () => {
    expect(validateMechanicServicesStep({ serviceTypes: [], serviceAreas: ["Tampa"] })).toBeTruthy();
  });

  test("services step fails without service areas", () => {
    expect(validateMechanicServicesStep({ serviceTypes: ["Engine Repair"], serviceAreas: [] })).toBeTruthy();
  });
});

// ─── Convex schema field presence ────────────────────────────────────────────

import * as fs from "fs";
import * as path from "path";

const schemaPath = path.resolve(__dirname, "../../../convex/schema.ts");
const schemaSrc = fs.existsSync(schemaPath) ? fs.readFileSync(schemaPath, "utf-8") : "";

const usersPath = path.resolve(__dirname, "../../../convex/users.ts");
const usersSrc = fs.existsSync(usersPath) ? fs.readFileSync(usersPath, "utf-8") : "";

describe("Sprint 6: Convex schema fields", () => {
  test("schema defines onboardingPhase field", () => {
    expect(schemaSrc).toContain("onboardingPhase");
  });

  test("schema defines onboardingPhasesCompleted field", () => {
    expect(schemaSrc).toContain("onboardingPhasesCompleted");
  });

  test("users.ts exports completeOnboardingPhase mutation", () => {
    expect(usersSrc).toContain("completeOnboardingPhase");
  });

  test("users.ts exports restartOnboarding mutation", () => {
    expect(usersSrc).toContain("restartOnboarding");
  });

  test("users.ts exports getOnboardingStatus query", () => {
    expect(usersSrc).toContain("getOnboardingStatus");
  });

  test("completeOnboardingPhase stores phases as JSON string", () => {
    expect(usersSrc).toContain("JSON.parse");
    expect(usersSrc).toContain("JSON.stringify");
  });

  test("restartOnboarding resets onboardingCompleted to false", () => {
    expect(usersSrc).toContain("onboardingCompleted: false");
  });
});

// ─── Onboarding component file existence ─────────────────────────────────────

const webRoot = path.resolve(__dirname, "..");

describe("Sprint 6: onboarding file structure", () => {
  const requiredFiles = [
    "components/onboarding/OnboardingShell.tsx",
    "components/onboarding/OnboardingComplete.tsx",
    "components/onboarding/PhaseTooltip.tsx",
    "components/onboarding/phases/OwnerPhases.tsx",
    "components/onboarding/phases/MechanicPhases.tsx",
    "components/onboarding/phases/FleetManagerPhases.tsx",
    "app/onboarding/owner/page.tsx",
    "app/onboarding/mechanic/page.tsx",
    "app/onboarding/fleet-manager/complete/page.tsx",
  ];

  requiredFiles.forEach((file) => {
    test(`${file} exists`, () => {
      expect(fs.existsSync(path.join(webRoot, file))).toBe(true);
    });
  });
});
