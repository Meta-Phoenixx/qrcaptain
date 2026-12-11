// @ts-nocheck
"use client";

import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import { useState, useRef, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { MechanicConnectOnboarding } from "@/components/MechanicConnectOnboarding";
import { AppSideNav } from "@/components/app-side-nav";
import { ChevronLeft, Camera, CreditCard, HelpCircle } from "lucide-react";

function ToggleSwitch({ checked, onChange }: { checked: boolean; onChange: () => void }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-captain-400 focus-visible:ring-offset-2 focus-visible:ring-offset-black ${
        checked ? "bg-captain-500" : "bg-white/15"
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-lg transition-transform duration-200 ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

function ProfileContent() {
  const a = api as any;
  const router = useRouter();
  const searchParams = useSearchParams();
  const connectSuccess = searchParams.get("connect") === "success";

  const me = useQuery(a.users.currentUser);
  const profilePhotoUrl = useQuery(a.storage.getUserProfilePhotoUrl, {});
  const onboardingStatus = useQuery(a.users.getOnboardingStatus);

  const updateProfile = useMutation(a.users.updateProfile);
  const restartOnboarding = useMutation(a.users.restartOnboarding);
  const setOnboardingCompleted = useMutation(a.users.setOnboardingCompleted);
  const generateUploadUrl = useMutation(a.storage.generateUploadUrl);
  const saveProfilePhoto = useMutation(a.storage.saveUserProfilePhoto);

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    phone: "",
    companyName: "",
    licenseNumber: "",
  });

  function startEdit() {
    setForm({
      firstName: me?.firstName ?? "",
      lastName: me?.lastName ?? "",
      phone: me?.phone ?? "",
      companyName: me?.companyName ?? "",
      licenseNumber: me?.licenseNumber ?? "",
    });
    setEditing(true);
  }

  async function saveEdit() {
    setSaving(true);
    try {
      await updateProfile({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        phone: form.phone.trim(),
        ...(me?.role === "mechanic" && {
          companyName: form.companyName.trim(),
          licenseNumber: form.licenseNumber.trim(),
        }),
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  async function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const uploadUrl = await generateUploadUrl();
      const res = await fetch(uploadUrl, { method: "POST", body: file, headers: { "Content-Type": file.type } });
      const { storageId } = await res.json();
      await saveProfilePhoto({ storageId });
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleOnboardingToggle() {
    const helpIsOn = !(me?.onboardingCompleted === true);
    if (helpIsOn) {
      // currently ON → turn OFF
      await setOnboardingCompleted({ completed: true });
    } else {
      // currently OFF → turn ON (restart), then route to dashboard to trigger flow
      await restartOnboarding({});
      const dashRoute = me?.role === "mechanic" ? "/home" : me?.role === "fleet_manager" ? "/fleet" : "/my-dashboard";
      router.push(dashRoute);
    }
  }

  if (me === undefined) {
    return (
      <div className="flex min-h-screen bg-[#0f1929]">
        <AppSideNav />
        <main className="flex-1 flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-captain-400 border-t-transparent animate-spin" />
        </main>
      </div>
    );
  }

  const initials = `${me?.firstName?.[0] ?? ""}${me?.lastName?.[0] ?? ""}`.toUpperCase() || "?";
  const fullName = `${me?.firstName ?? ""} ${me?.lastName ?? ""}`.trim() || me?.name || "User";
  const roleLabelMap: Record<string, string> = {
    owner: "Boat Owner",
    mechanic: "Marine Mechanic",
    fleet_manager: "Fleet Manager",
    admin: "Administrator",
  };
  const roleLabel = roleLabelMap[me?.role ?? ""] ?? me?.role ?? "User";
  const helpIsOn = !(me?.onboardingCompleted === true);

  const onboardingPct = (() => {
    if (!onboardingStatus) return 0;
    const phases = onboardingStatus.phasesCompleted ?? [];
    const total = me?.role === "mechanic" ? 6 : me?.role === "fleet_manager" ? 6 : 7;
    return Math.round((phases.length / total) * 100);
  })();

  const inputClass = "w-full px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.12] text-white text-sm focus:outline-none focus:border-captain-500/50 placeholder:text-white/30";
  const labelClass = "block text-xs font-semibold text-white/40 uppercase tracking-wider mb-1.5";

  return (
    <div className="flex min-h-screen bg-[#0f1929]">
      <AppSideNav />
      <main className="flex-1 min-w-0 overflow-x-hidden pb-16">
      {/* Top nav */}
      <div className="sticky top-0 z-10 backdrop-blur-xl bg-black/40 border-b border-white/[0.06] px-4 py-3 flex items-center gap-3">
        <button
          onClick={() => router.back()}
          className="p-2 rounded-xl hover:bg-white/[0.06] text-white/60 hover:text-white transition-colors"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-lg font-bold text-white font-heading">Profile</h1>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">

        {/* ── Header card ── */}
        <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] overflow-hidden">
          <div className="px-6 py-6 flex items-center gap-5">
            {/* Avatar */}
            <div className="relative flex-shrink-0">
              <div className="w-20 h-20 rounded-full bg-captain-500/20 border-2 border-captain-500/30 flex items-center justify-center overflow-hidden">
                {profilePhotoUrl ? (
                  <img src={profilePhotoUrl} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-2xl font-bold text-captain-300">{initials}</span>
                )}
              </div>
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingPhoto}
                className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-captain-500 hover:bg-captain-600 flex items-center justify-center transition-colors shadow-lg shadow-captain-500/30"
              >
                {uploadingPhoto ? (
                  <div className="w-3 h-3 rounded-full border border-white border-t-transparent animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5 text-white" />
                )}
              </button>
              <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoChange} />
            </div>

            {/* Name + role */}
            <div className="flex-1 min-w-0">
              <p className="text-xl font-bold text-white font-heading truncate">{fullName}</p>
              <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-captain-500/15 border border-captain-500/25 text-captain-300">
                {roleLabel}
              </span>
              {me?.email && <p className="text-sm text-white/40 mt-1.5 truncate">{me.email}</p>}

              {/* Mechanic onboarding progress */}
              {me?.role === "mechanic" && (
                <div className="mt-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs text-white/40">Profile completion</span>
                    <span className="text-xs font-semibold text-captain-300">{onboardingPct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-captain-500 transition-[width] duration-500"
                      style={{ width: `${onboardingPct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── Personal Info card ── */}
        <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.06] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white font-heading">Personal Information</h2>
            {!editing && (
              <button
                onClick={startEdit}
                className="text-xs font-semibold text-captain-400 hover:text-captain-300 transition-colors"
              >
                Edit
              </button>
            )}
          </div>

          <div className="px-6 py-5 space-y-4">
            {editing ? (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>First Name</label>
                    <input className={inputClass} value={form.firstName} onChange={e => setForm(f => ({ ...f, firstName: e.target.value }))} />
                  </div>
                  <div>
                    <label className={labelClass}>Last Name</label>
                    <input className={inputClass} value={form.lastName} onChange={e => setForm(f => ({ ...f, lastName: e.target.value }))} />
                  </div>
                </div>
                <div>
                  <label className={labelClass}>Phone</label>
                  <input className={inputClass} value={form.phone} placeholder="(555) 000-0000" onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
                </div>
                <div>
                  <label className={labelClass}>Email</label>
                  <input className={inputClass + " opacity-50 cursor-not-allowed"} value={me?.email ?? ""} readOnly />
                </div>
                {me?.role === "mechanic" && (
                  <>
                    <div>
                      <label className={labelClass}>Company Name</label>
                      <input className={inputClass} value={form.companyName} onChange={e => setForm(f => ({ ...f, companyName: e.target.value }))} />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className={labelClass}>Business License #</label>
                        <input className={inputClass} value={form.licenseNumber} onChange={e => setForm(f => ({ ...f, licenseNumber: e.target.value }))} />
                      </div>
                    </div>
                  </>
                )}
                <div className="flex gap-3 pt-1">
                  <button
                    onClick={saveEdit}
                    disabled={saving}
                    className="px-5 py-2 rounded-xl bg-captain-500 hover:bg-captain-600 text-white text-sm font-semibold transition-colors disabled:opacity-60"
                  >
                    {saving ? "Saving…" : "Save Changes"}
                  </button>
                  <button
                    onClick={() => setEditing(false)}
                    className="px-5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-white/70 text-sm font-medium transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className={labelClass}>First Name</p>
                    <p className="text-sm text-white">{me?.firstName || "—"}</p>
                  </div>
                  <div>
                    <p className={labelClass}>Last Name</p>
                    <p className="text-sm text-white">{me?.lastName || "—"}</p>
                  </div>
                </div>
                <div>
                  <p className={labelClass}>Phone</p>
                  <p className="text-sm text-white">{me?.phone || "—"}</p>
                </div>
                <div>
                  <p className={labelClass}>Email</p>
                  <p className="text-sm text-white">{me?.email || "—"}</p>
                </div>
                {me?.role === "mechanic" && (
                  <>
                    <div>
                      <p className={labelClass}>Company Name</p>
                      <p className="text-sm text-white">{me?.companyName || "—"}</p>
                    </div>
                    <div>
                      <p className={labelClass}>Business License #</p>
                      <p className="text-sm text-white">{me?.licenseNumber || "—"}</p>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── App Settings card ── */}
        <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.06]">
            <h2 className="text-sm font-semibold text-white font-heading">App Settings</h2>
          </div>
          <div className="px-6 py-5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 w-8 h-8 rounded-lg bg-captain-500/10 border border-captain-500/20 flex items-center justify-center flex-shrink-0">
                  <HelpCircle className="w-4 h-4 text-captain-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">Onboarding Help</p>
                  <p className="text-xs text-white/40 mt-0.5">Show guided tips as you explore each section</p>
                </div>
              </div>
              <ToggleSwitch checked={helpIsOn} onChange={handleOnboardingToggle} />
            </div>
          </div>
        </div>

        {/* ── Quick links ── */}
        <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.06]">
            <h2 className="text-sm font-semibold text-white font-heading">Account</h2>
          </div>
          <div className="divide-y divide-white/[0.04]">
            <a
              href="/profile/billing"
              className="flex items-center gap-4 px-6 py-4 hover:bg-white/[0.03] transition-colors group"
            >
              <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.08] flex items-center justify-center flex-shrink-0">
                <CreditCard className="w-4 h-4 text-white/50 group-hover:text-white/80 transition-colors" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-white">Billing &amp; Subscription</p>
                <p className="text-xs text-white/40">Manage your plan and payment method</p>
              </div>
              <ChevronLeft className="w-4 h-4 text-white/30 rotate-180 group-hover:text-white/60 transition-colors" />
            </a>
          </div>
        </div>

        {/* ── Mechanic: Stripe Connect ── */}
        {me?.role === "mechanic" && (
          <div>
            {connectSuccess && (
              <div className="mb-4 bg-green-500/10 border border-green-500/20 rounded-xl px-4 py-3">
                <p className="text-sm text-green-300 font-medium">
                  Stripe account connected! You can now send invoices to clients.
                </p>
              </div>
            )}
            <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] overflow-hidden">
              <div className="px-6 py-4 border-b border-white/[0.06]">
                <h2 className="text-sm font-semibold text-white font-heading">Payment Setup</h2>
              </div>
              <div className="px-6 py-5">
                <MechanicConnectOnboarding />
              </div>
            </div>
          </div>
        )}
      </div>
      </main>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense>
      <ProfileContent />
    </Suspense>
  );
}
