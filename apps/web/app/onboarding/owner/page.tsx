// @ts-nocheck
"use client";

import { useState, useRef } from "react";
import { useMutation, useQuery } from "convex/react";
import { useRouter } from "next/navigation";
import { api } from "../../../../../convex/_generated/api";
import { OnboardingShell, OnboardingStep } from "../../../components/onboarding/OnboardingShell";
import { OnboardingComplete } from "../../../components/onboarding/OnboardingComplete";
import { useTheme } from "../../../components/providers/theme-provider";
import { GlassInput, GlassSelect } from "../../../components/ui/glass";
import {
  User, Phone, MapPin, Camera, Anchor, QrCode, Ship, Check, Star
} from "lucide-react";

const a = api as any;

const STEPS: OnboardingStep[] = [
  { id: "welcome",  title: "Welcome to QR Captain" },
  { id: "profile",  title: "Your Profile" },
  { id: "vessel",   title: "Add Your First Vessel" },
  { id: "qr",       title: "Your QR Code" },
  { id: "complete", title: "All Set!" },
];

const VESSEL_TYPES = [
  "Sailboat", "Powerboat", "Catamaran", "Trawler", "Yacht",
  "Pontoon", "Fishing Boat", "Jet Ski / PWC", "Dinghy", "Other",
];

export default function OwnerOnboardingPage() {
  const router = useRouter();
  const { mode } = useTheme();
  const isDark = mode === "dark";
  const [step, setStep] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [vesselId, setVesselId] = useState<string | null>(null);

  // Convex
  const completeOwnerOnboarding = useMutation(a.users.completeOwnerOnboarding);
  const completePhase = useMutation(a.users.completeOnboardingPhase);
  const addVessel = useMutation(a.vessels.createVessel);
  const generateUploadUrl = useMutation(a.storage.generateUploadUrl);
  const saveProfilePhoto = useMutation(a.storage.saveUserProfilePhoto);
  const currentUser = useQuery(a.users.getCurrentUser);

  // Profile step
  const [profile, setProfile] = useState({
    firstName: "", lastName: "", phone: "",
    street: "", city: "", state: "", zipCode: "",
  });
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoStorageId, setPhotoStorageId] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Vessel step
  const [vessel, setVessel] = useState({
    name: "", make: "", model: "", year: "",
    type: "", registrationNumber: "", hullId: "",
  });

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    const reader = new FileReader();
    reader.onload = (ev) => setPhotoPreview(ev.target?.result as string);
    reader.readAsDataURL(file);
    try {
      const uploadUrl = await generateUploadUrl();
      const res = await fetch(uploadUrl, { method: "POST", body: file, headers: { "Content-Type": file.type } });
      const { storageId } = await res.json();
      await saveProfilePhoto({ storageId });
      setPhotoStorageId(storageId);
    } catch {
      setError("Photo upload failed. You can add it later.");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleNext = async () => {
    setError(null);
    if (step === 1) {
      // Submit profile
      if (!profile.firstName || !profile.lastName) {
        setError("First and last name are required.");
        return;
      }
      setIsSubmitting(true);
      try {
        await completeOwnerOnboarding({
          firstName: profile.firstName,
          lastName: profile.lastName,
          phone: profile.phone || undefined,
          address: profile.street ? {
            street: profile.street, city: profile.city,
            state: profile.state, zipCode: profile.zipCode,
          } : undefined,
        });
        await completePhase({ phase: 1 });
      } catch (e: any) {
        setError(e.message);
        setIsSubmitting(false);
        return;
      }
      setIsSubmitting(false);
    }

    if (step === 2) {
      // Submit vessel
      if (!vessel.name || !vessel.type) {
        setError("Vessel name and type are required.");
        return;
      }
      setIsSubmitting(true);
      try {
        const id = await addVessel({
          name: vessel.name,
          type: vessel.type,
          make: vessel.make || undefined,
          model: vessel.model || undefined,
          year: vessel.year ? parseInt(vessel.year) : undefined,
          registrationNumber: vessel.registrationNumber || undefined,
          hullId: vessel.hullId || undefined,
        });
        setVesselId(id);
        await completePhase({ phase: 2 });
      } catch (e: any) {
        setError(e.message);
        setIsSubmitting(false);
        return;
      }
      setIsSubmitting(false);
    }

    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const handleSkip = () => setStep((s) => s + 1);
  const handleBack = () => setStep((s) => Math.max(s - 1, 0));

  const canProceed = () => {
    if (step === 1) return profile.firstName.length > 0 && profile.lastName.length > 0;
    if (step === 2) return vessel.name.length > 0 && vessel.type.length > 0;
    return true;
  };

  if (step === STEPS.length - 1) {
    return (
      <div className={`min-h-screen flex items-center justify-center px-6 ${isDark ? "bg-gray-950" : "bg-captain-50"}`}>
        <OnboardingComplete role="owner" />
      </div>
    );
  }

  return (
    <OnboardingShell
      steps={STEPS.slice(0, -1)}
      currentStep={step}
      onBack={step > 0 ? handleBack : undefined}
      onNext={handleNext}
      onSkip={step >= 2 ? handleSkip : undefined}
      nextDisabled={!canProceed()}
      isSubmitting={isSubmitting}
      role="owner"
      hideProgress={step === 0}
    >
      {error && (
        <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Step 0: Welcome */}
      {step === 0 && (
        <div className="flex flex-col items-center text-center gap-8 py-6">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-captain-500 to-captain-700 flex items-center justify-center shadow-2xl shadow-captain-500/40">
            <Anchor size={40} className="text-white" strokeWidth={1.5} />
          </div>
          <div className="space-y-4 max-w-md">
            <h1 className={`font-heading text-3xl font-bold ${isDark ? "text-white" : "text-gray-900"}`}>
              Welcome to QR Captain
            </h1>
            <p className={`text-base leading-relaxed ${isDark ? "text-gray-300" : "text-gray-600"}`}>
              The smart way to manage your vessel's maintenance, service history, and mechanic relationships — all from a single QR code on your boat.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 w-full max-w-md">
            {[
              { icon: QrCode, title: "QR Code on your boat", desc: "Generate and print a unique QR code for each vessel" },
              { icon: Ship, title: "Complete service history", desc: "Every job, part, and photo — organized forever" },
              { icon: Star, title: "Trusted mechanics", desc: "Find, hire, and rate certified marine mechanics" },
            ].map(({ icon: Icon, title, desc }) => (
              <div key={title} className={`flex items-start gap-3 p-4 rounded-xl text-left ${isDark ? "bg-white/5" : "bg-captain-50"}`}>
                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-captain-500 to-captain-700 flex items-center justify-center flex-shrink-0">
                  <Icon size={18} className="text-white" />
                </div>
                <div>
                  <div className={`text-sm font-semibold ${isDark ? "text-white" : "text-gray-900"}`}>{title}</div>
                  <div className={`text-xs mt-0.5 ${isDark ? "text-gray-400" : "text-gray-500"}`}>{desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Step 1: Profile */}
      {step === 1 && (
        <div className="space-y-6">
          <div>
            <h2 className={`font-heading text-2xl font-bold ${isDark ? "text-white" : "text-gray-900"}`}>Your Profile</h2>
            <p className={`text-sm mt-1 ${isDark ? "text-gray-400" : "text-gray-500"}`}>Tell mechanics who they're working for.</p>
          </div>

          {/* Photo */}
          <div className="flex items-center gap-4">
            <button
              onClick={() => photoInputRef.current?.click()}
              className={`w-20 h-20 rounded-2xl flex items-center justify-center overflow-hidden border-2 border-dashed transition-all ${
                isDark ? "border-white/20 hover:border-captain-400" : "border-gray-300 hover:border-captain-500"
              }`}
            >
              {photoPreview ? (
                <img src={photoPreview} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <Camera size={24} className={isDark ? "text-gray-500" : "text-gray-400"} />
              )}
            </button>
            <input ref={photoInputRef} type="file" accept="image/*" onChange={handlePhotoChange} className="hidden" />
            <div>
              <div className={`text-sm font-medium ${isDark ? "text-white" : "text-gray-800"}`}>
                {uploadingPhoto ? "Uploading…" : "Add a profile photo"}
              </div>
              <div className={`text-xs mt-0.5 ${isDark ? "text-gray-400" : "text-gray-500"}`}>Optional — helps mechanics recognize you</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <GlassInput
              label="First Name *"
              value={profile.firstName}
              onChange={(e) => setProfile((p) => ({ ...p, firstName: e.target.value }))}
              placeholder="Maria"
            />
            <GlassInput
              label="Last Name *"
              value={profile.lastName}
              onChange={(e) => setProfile((p) => ({ ...p, lastName: e.target.value }))}
              placeholder="Santos"
            />
          </div>
          <GlassInput
            label="Phone"
            value={profile.phone}
            onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))}
            placeholder="+1 (555) 000-0000"
            type="tel"
          />
          <div className={`text-sm font-medium ${isDark ? "text-gray-300" : "text-gray-700"}`}>
            <div className="flex items-center gap-2 mb-3">
              <MapPin size={14} />
              <span>Marina / Home Address</span>
              <span className={`text-xs ${isDark ? "text-gray-500" : "text-gray-400"}`}>(optional)</span>
            </div>
            <div className="space-y-3">
              <GlassInput
                label="Street"
                value={profile.street}
                onChange={(e) => setProfile((p) => ({ ...p, street: e.target.value }))}
                placeholder="123 Marina Blvd"
              />
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-1">
                  <GlassInput
                    label="City"
                    value={profile.city}
                    onChange={(e) => setProfile((p) => ({ ...p, city: e.target.value }))}
                    placeholder="Miami"
                  />
                </div>
                <GlassInput
                  label="State"
                  value={profile.state}
                  onChange={(e) => setProfile((p) => ({ ...p, state: e.target.value }))}
                  placeholder="FL"
                />
                <GlassInput
                  label="ZIP"
                  value={profile.zipCode}
                  onChange={(e) => setProfile((p) => ({ ...p, zipCode: e.target.value }))}
                  placeholder="33101"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Step 2: Add First Vessel */}
      {step === 2 && (
        <div className="space-y-6">
          <div>
            <h2 className={`font-heading text-2xl font-bold ${isDark ? "text-white" : "text-gray-900"}`}>Add Your First Vessel</h2>
            <p className={`text-sm mt-1 ${isDark ? "text-gray-400" : "text-gray-500"}`}>
              Everything in QR Captain is organized around your vessels. Add one now to get your QR code.
            </p>
          </div>

          <GlassInput
            label="Vessel Name *"
            value={vessel.name}
            onChange={(e) => setVessel((v) => ({ ...v, name: e.target.value }))}
            placeholder="Sea Wanderer"
          />

          <GlassSelect
            label="Vessel Type *"
            value={vessel.type}
            onChange={(e) => setVessel((v) => ({ ...v, type: e.target.value }))}
            options={VESSEL_TYPES.map((t) => ({ value: t, label: t }))}
            placeholder="Select type…"
          />

          <div className="grid grid-cols-2 gap-4">
            <GlassInput
              label="Make"
              value={vessel.make}
              onChange={(e) => setVessel((v) => ({ ...v, make: e.target.value }))}
              placeholder="Sea Ray"
            />
            <GlassInput
              label="Model"
              value={vessel.model}
              onChange={(e) => setVessel((v) => ({ ...v, model: e.target.value }))}
              placeholder="Sundancer 320"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <GlassInput
              label="Year"
              value={vessel.year}
              onChange={(e) => setVessel((v) => ({ ...v, year: e.target.value }))}
              placeholder="2019"
              type="number"
            />
            <GlassInput
              label="Registration #"
              value={vessel.registrationNumber}
              onChange={(e) => setVessel((v) => ({ ...v, registrationNumber: e.target.value }))}
              placeholder="FL1234AB"
            />
          </div>

          <GlassInput
            label="Hull ID (HIN)"
            value={vessel.hullId}
            onChange={(e) => setVessel((v) => ({ ...v, hullId: e.target.value }))}
            placeholder="ABCDE12345F6"
          />

          <div className={`p-4 rounded-xl text-sm ${isDark ? "bg-captain-500/10 border border-captain-500/20" : "bg-captain-50 border border-captain-200"}`}>
            <div className={`font-medium mb-1 ${isDark ? "text-captain-300" : "text-captain-700"}`}>Why add vessel details?</div>
            <div className={isDark ? "text-captain-400" : "text-captain-600"}>
              Mechanics see your vessel's make, model, and year before submitting a quote — so they can prepare the right tools and parts.
            </div>
          </div>
        </div>
      )}

      {/* Step 3: QR Code */}
      {step === 3 && (
        <div className="space-y-6">
          <div>
            <h2 className={`font-heading text-2xl font-bold ${isDark ? "text-white" : "text-gray-900"}`}>Your QR Code is Ready!</h2>
            <p className={`text-sm mt-1 ${isDark ? "text-gray-400" : "text-gray-500"}`}>
              Stick this on your vessel — anywhere a mechanic might scan it.
            </p>
          </div>

          <div className={`flex flex-col items-center gap-6 p-8 rounded-2xl ${isDark ? "bg-white/5 border border-white/10" : "bg-captain-50 border border-captain-200"}`}>
            <div className="w-40 h-40 bg-white rounded-2xl flex items-center justify-center shadow-xl">
              <QrCode size={96} className="text-gray-900" />
            </div>
            <div className="text-center">
              <div className={`font-semibold ${isDark ? "text-white" : "text-gray-900"}`}>
                {vessel.name || "Your Vessel"}
              </div>
              <div className={`text-xs mt-1 ${isDark ? "text-gray-400" : "text-gray-500"}`}>
                Scan to access service history & request work
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {vesselId && (
              <>
                <button
                  onClick={() => router.push(`/vessel/${vesselId}?action=download-qr`)}
                  className={`flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold transition-all bg-gradient-to-r from-captain-500 to-captain-700 text-white hover:opacity-90`}
                >
                  <QrCode size={16} />
                  Download QR Code
                </button>
                <button
                  onClick={() => router.push(`/vessel/${vesselId}?action=print-qr`)}
                  className={`flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold transition-all ${
                    isDark ? "bg-white/10 text-white hover:bg-white/15" : "bg-black/5 text-gray-800 hover:bg-black/8"
                  }`}
                >
                  Print QR Code
                </button>
              </>
            )}
          </div>

          <div className="space-y-3">
            {[
              "Dashboard / helm station",
              "Engine compartment access hatch",
              "Inside the cabin door",
              "On the dock box",
            ].map((location) => (
              <div key={location} className={`flex items-center gap-3 text-sm ${isDark ? "text-gray-300" : "text-gray-700"}`}>
                <Check size={14} className="text-captain-500 flex-shrink-0" />
                {location}
              </div>
            ))}
          </div>
        </div>
      )}
    </OnboardingShell>
  );
}
