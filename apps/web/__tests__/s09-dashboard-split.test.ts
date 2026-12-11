/**
 * Sprint 9 — Dashboard split verification tests
 * Verifies the structural integrity of the dashboard extraction.
 */

import fs from "fs";
import path from "path";

const ROOT = path.resolve(__dirname, "..");
const COMPONENTS = path.join(ROOT, "components");

function readFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf-8");
}

function fileExists(relPath: string): boolean {
  return fs.existsSync(path.join(ROOT, relPath));
}

describe("Sprint 9: Dashboard split", () => {
  it("OwnerDashboard.tsx exists in dashboard/ subdirectory", () => {
    expect(fileExists("components/dashboard/OwnerDashboard.tsx")).toBe(true);
  });

  it("MechanicDashboard.tsx exists in dashboard/ subdirectory", () => {
    expect(fileExists("components/dashboard/MechanicDashboard.tsx")).toBe(true);
  });

  it("AdminDashboard.tsx exists in dashboard/ subdirectory", () => {
    expect(fileExists("components/dashboard/AdminDashboard.tsx")).toBe(true);
  });

  it("OwnerDashboard.tsx exports OwnerDashboard and VesselDetailModal", () => {
    const src = readFile("components/dashboard/OwnerDashboard.tsx");
    expect(src).toMatch(/export function OwnerDashboard/);
    expect(src).toMatch(/export function VesselDetailModal/);
  });

  it("MechanicDashboard.tsx exports MechanicDashboard", () => {
    const src = readFile("components/dashboard/MechanicDashboard.tsx");
    expect(src).toMatch(/export function MechanicDashboard/);
  });

  it("AdminDashboard.tsx exports AdminDashboard", () => {
    const src = readFile("components/dashboard/AdminDashboard.tsx");
    expect(src).toMatch(/export function AdminDashboard/);
  });

  it("dashboard.tsx imports from new sub-files", () => {
    const src = readFile("components/dashboard.tsx");
    expect(src).toContain("dashboard/OwnerDashboard");
    expect(src).toContain("dashboard/MechanicDashboard");
    expect(src).toContain("dashboard/AdminDashboard");
  });

  it("dashboard.tsx still exports Dashboard function", () => {
    const src = readFile("components/dashboard.tsx");
    expect(src).toMatch(/export function Dashboard/);
  });

  it("dashboard.tsx no longer contains OwnerMechanicsView inline definition", () => {
    const src = readFile("components/dashboard.tsx");
    expect(src).not.toMatch(/function OwnerMechanicsView/);
  });

  it("all three sub-files have use client directive", () => {
    const owner = readFile("components/dashboard/OwnerDashboard.tsx");
    const mechanic = readFile("components/dashboard/MechanicDashboard.tsx");
    const admin = readFile("components/dashboard/AdminDashboard.tsx");
    expect(owner).toMatch(/"use client"/);
    expect(mechanic).toMatch(/"use client"/);
    expect(admin).toMatch(/"use client"/);
  });
});
