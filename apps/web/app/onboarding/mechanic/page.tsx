"use client";

import { useState, useRef, useEffect } from "react";
import { useMutation, useQuery } from "convex/react";
import { useRouter } from "next/navigation";
import { api } from "../../../../../convex/_generated/api";
import { OnboardingShell, OnboardingStep } from "../../../components/onboarding/OnboardingShell";
import { OnboardingComplete } from "../../../components/onboarding/OnboardingComplete";
import { useTheme } from "../../../components/providers/theme-provider";
import { GlassInput } from "../../../components/ui/glass";
import {
  Wrench, Clock, MapPin, Award, Camera, Check, ChevronDown, AlertCircle,
  CreditCard, Briefcase, User
} from "lucide-react";

const a = api as any;

const STEPS: OnboardingStep[] = [
  { id: "welcome",   title: "Welcome" },
  { id: "business",  title: "Business Info" },
  { id: "services",  title: "Services & Areas" },
  { id: "hours",     title: "Availability" },
  { id: "photo",     title: "Profile Photo" },
  { id: "stripe",    title: "Get Paid" },
  { id: "complete",  title: "All Set!" },
];

const SERVICE_TYPE_OPTIONS = [
  "Engine Repair & Maintenance", "Outboard Motors", "Inboard Motors", "Diesel Engines",
  "Electrical Systems", "Electronics & Navigation", "Fiberglass Repair", "Gel Coat Repair",
  "Bottom Paint & Anti-fouling", "Canvas & Upholstery", "Plumbing & Water Systems",
  "HVAC & Air Conditioning", "Hull Repair", "Propeller Service", "Trailer Service",
  "Winterization", "Detailing", "Rigging (Sailboats)", "Fuel Systems", "Steering Systems",
];

const CERTIFICATION_OPTIONS = [
  "EPA Section 608 Certified", "Yamaha Certified", "Mercury Certified",
  "Honda Marine Certified", "Suzuki Marine Certified", "Volvo Penta Certified",
  "MerCruiser Certified", "Cummins Certified", "ABYC Certified",
  "NMEA Certified", "ASE Certified", "Factory Trained",
];

const SERVICE_AREA_SUGGESTIONS = [
  "Tampa", "St. Petersburg", "Clearwater", "Miami", "Fort Lauderdale",
  "Naples", "Fort Myers", "Cape Coral", "Sarasota", "Jacksonville",
  "Key West", "Florida Keys", "Tampa Bay Area", "Gold Coast",
  "Annapolis, MD", "Charleston, SC", "Houston, TX", "Galveston, TX",
  "San Diego, CA", "Los Angeles, CA", "Seattle, WA", "Newport, RI",
  "New Orleans, LA", "Pensacola", "Destin", "Panama City Beach",
];

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
type Day = typeof DAYS[number];
interface DayHours { open: string; close: string; closed: boolean; }

const DEFAULT_HOURS: Record<Day, DayHours> = {
  monday:    { open: "08:00", close: "17:00", closed: false },
  tuesday:   { open: "08:00", close: "17:00", closed: false },
  wednesday: { open: "08:00", close: "17:00", closed: false },
  thursday:  { open: "08:00", close: "17:00", closed: false },
  friday:    { open: "08:00", close: "17:00", closed: false },
  saturday:  { open: "09:00", close: "14:00", closed: false },
  sunday:    { open: "09:00", close: "14:00", closed: true },
};

export default function MechanicOnboardingPage() {
  const router = useRouter();
  const { mode } = useTheme();
  const isDark = mode === "dark";
  const [step, setStep] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const completeOnboarding = useMutation(a.users.completeMechanicOnboarding);
  const skipMechanic = useMutation(a.users.skipMechanicOnboarding);
  const completePhase = useMutation(a.users.completeOnboardingPhase);
  const generateUploadUrl = useMutation(a.storage.generateUploadUrl);
  const saveProfilePhoto = useMutation(a.storage.saveUserProfilePhoto);
  const currentUser = useQuery(a.users.getCurrentUser);

  // Business info
  const [business, setBusiness] = useState({
    companyName: "", yearsInOperation: "", licenseNumber: "",
    street: "", city: "", state: "", zipCode: "",
    isInsured: false, isBonded: false, hasMobileCapabilities: true,
  });

  // Services
  const [services, setServices] = useState({
    serviceTypes: [] as string[],
    serviceAreas: [] as string[],
    serviceAreaInput: "",
    certifications: [] as string[],
    bio: "",
  });

  // Hours
  const [hours, setHours] = useState<Record<Day, DayHours>>(DEFAULT_HOURS);

  // Photo
  const photoRef = useRef<HTMLInputElement>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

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
    } catch {
      setError("Photo upload failed. You can add it later from your profile.");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const toggleService = (s: string) =>
    setServices((prev) => ({
      ...prev,
      serviceTypes: prev.serviceTypes.includes(s)
        ? prev.serviceTypes.filter((x) => x !== s)
        : [...prev.serviceTypes, s],
    }));

  const toggleCert = (c: string) =>
    setServices((prev) => ({
      ...prev,
      certifications: prev.certifications.includes(c)
        ? prev.certifications.filter((x) => x !== c)
        : [...prev.certifications, c],
    }));

  const addServiceArea = (area: string) => {
    const trimmed = area.trim();
    if (trimmed && !services.serviceAreas.includes(trimmed)) {
      setServices((p) => ({ ...p, serviceAreas: [...p.serviceAreas, trimmed], serviceAreaInput: "" }));
    }
  };

  const toggleDay = (day: Day) =>
    setHours((h) => ({ ...h, [day]: { ...h[day], closed: !h[day].closed } }));

  const handleNext = async () => {
    setError(null);

    if (step === 1) {
      if (!business.companyName || !business.yearsInOperation) {
        setError("Company name and years in operation are required.");
        return;
      }
    }
    if (step === 2) {
      if (services.serviceTypes.length === 0) {
        setError("Select at least one service type.");
        return;
      }
      if (services.serviceAreas.length === 0) {
        setError("Add at least one service area.");
        return;
      }
    }

    // Final submit before complete screen
    if (step === STEPS.length - 2) {
      setIsSubmitting(true);
      try {
        await completeOnboarding({
          companyName: business.companyName,
          businessYearsInOperation: parseInt(business.yearsInOperation) || 0,
          businessLicenseNumber: business.licenseNumber || undefined,
          businessAddress: business.street
            ? { street: business.street, city: business.city, state: business.state, zipCode: business.zipCode }
            : undefined,
          serviceTypes: services.serviceTypes,
          serviceAreas: services.serviceAreas,
          hoursOfOperation: hours,
          certifications: services.certifications.length ? services.certifications : undefined,
          bio: services.bio || undefined,
          isInsured: business.isInsured,
          isBonded: business.isBonded,
          hasMobileCapabilities: business.hasMobileCapabilities,
        });
        await completePhase({ phase: 1 });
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

  if (step === STEPS.length - 1) {
    return (
      <div className={`min-h-screen flex items-center justify-center px-6 ${isDark ? "bg-gray-950" : "bg-captain-50"}`}>
        <OnboardingComplete role="mechanic" />
      </div>
    );
  }

  return (
    <OnboardingShell
      steps={STEPS.slice(0, -1)}
      currentStep={step}
      onBack={step > 0 ? handleBack : undefined}
      onNext={handleNext}
      onSkip={step >= 4 ? handleSkip : undefined}
      isSubmitting={isSubmitting}
      role="mechanic"
      hideProgress={step === 0}
      nextDisabled={
        (step === 1 && (!business.companyName || !business.yearsInOperation)) ||
        (step === 2 && (services.serviceTypes.length === 0 || services.serviceAreas.length === 0))
      }
    >
      {error && (
        <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Step 0: Welcome */}
      {step === 0 && (
        <div className="flex flex-col items-center text-center gap-8 py-6">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-700 flex items-center justify-center shadow-2xl shadow-emerald-500/40">
            <Wrench size={40} className="text-white" strokeWidth={1.5} />
          </div>
          <div className="space-y-4 max-w-md">
            <h1 className={`font-heading text-3xl font-bold ${isDark ? "text-white" : "text-gray-900"}`}>
              Welcome to QR Captain
            </h1>
            <p className={`text-base leading-relaxed ${isDark ? "text-gray-300" : "text-gray-600"}`}>
              Set up your mechanic profile and get discovered by vessel owners in your area. The more complete your profile, the more jobs you'll win.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 w-full max-w-md">
            {[
              { icon: Briefcase, title: "Get discovered", desc: "Owners search for mechanics by service type and area" },
              { icon: Wrench, title: "Manage all your jobs", desc: "Track work orders, submit quotes, log parts and photos" },
              { icon: CreditCard, title: "Get paid via Stripe", desc: "Send professional invoices directly from the job" },
            ].map(({ icon: Icon, title, desc }) => (
              <div key={title} className={`flex items-start gap-3 p-4 rounded-xl text-left ${isDark ? "bg-white/5" : "bg-emerald-50"}`}>
                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-emerald-500 to-emerald-700 flex items-center justify-center flex-shrink-0">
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

      {/* Step 1: Business Info */}
      {step === 1 && (
        <div className="space-y-5">
          <div>
            <h2 className={`font-heading text-2xl font-bold ${isDark ? "text-white" : "text-gray-900"}`}>Business Information</h2>
            <p className={`text-sm mt-1 ${isDark ? "text-gray-400" : "text-gray-500"}`}>This appears on your public directory listing.</p>
          </div>
          <GlassInput
            label="Company / Business Name *"
            value={business.companyName}
            onChange={(e) => setBusiness((b) => ({ ...b, companyName: e.target.value }))}
            placeholder="Coastal Marine Services"
          />
          <div className="grid grid-cols-2 gap-4">
            <GlassInput
              label="Years in Operation *"
              value={business.yearsInOperation}
              onChange={(e) => setBusiness((b) => ({ ...b, yearsInOperation: e.target.value }))}
              type="number"
              placeholder="8"
            />
            <GlassInput
              label="Business License #"
              value={business.licenseNumber}
              onChange={(e) => setBusiness((b) => ({ ...b, licenseNumber: e.target.value }))}
              placeholder="BL-123456"
            />
          </div>
          <div className={`text-sm font-medium ${isDark ? "text-gray-300" : "text-gray-700"}`}>
            <div className="flex items-center gap-2 mb-3">
              <MapPin size={14} />
              <span>Business Address</span>
              <span className={`text-xs ${isDark ? "text-gray-500" : "text-gray-400"}`}>(optional)</span>
            </div>
            <div className="space-y-3">
              <GlassInput
                label="Street"
                value={business.street}
                onChange={(e) => setBusiness((b) => ({ ...b, street: e.target.value }))}
                placeholder="456 Dock Street"
              />
              <div className="grid grid-cols-3 gap-3">
                <GlassInput
                  label="City"
                  value={business.city}
                  onChange={(e) => setBusiness((b) => ({ ...b, city: e.target.value }))}
                  placeholder="Tampa"
                />
                <GlassInput
                  label="State"
                  value={business.state}
                  onChange={(e) => setBusiness((b) => ({ ...b, state: e.target.value }))}
                  placeholder="FL"
                />
                <GlassInput
                  label="ZIP"
                  value={business.zipCode}
                  onChange={(e) => setBusiness((b) => ({ ...b, zipCode: e.target.value }))}
                  placeholder="33602"
                />
              </div>
            </div>
          </div>
          <div className="space-y-3">
            {[
              { key: "isInsured", label: "Insured", desc: "I carry general liability insurance" },
              { key: "isBonded", label: "Bonded", desc: "I am bonded for marine work" },
              { key: "hasMobileCapabilities", label: "Mobile Service", desc: "I can travel to vessels at the marina or on the water" },
            ].map(({ key, label, desc }) => (
              <label key={key} className={`flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-all ${
                isDark ? "bg-white/5 hover:bg-white/8" : "bg-gray-50 hover:bg-gray-100"
              }`}>
                <input
                  type="checkbox"
                  checked={(business as any)[key]}
                  onChange={(e) => setBusiness((b) => ({ ...b, [key]: e.target.checked }))}
                  className="w-4 h-4 rounded accent-emerald-500"
                />
                <div>
                  <div className={`text-sm font-medium ${isDark ? "text-white" : "text-gray-800"}`}>{label}</div>
                  <div className={`text-xs ${isDark ? "text-gray-400" : "text-gray-500"}`}>{desc}</div>
                </div>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Step 2: Services & Areas */}
      {step === 2 && (
        <div className="space-y-6">
          <div>
            <h2 className={`font-heading text-2xl font-bold ${isDark ? "text-white" : "text-gray-900"}`}>Services & Areas</h2>
            <p className={`text-sm mt-1 ${isDark ? "text-gray-400" : "text-gray-500"}`}>This is how owners find you in the directory.</p>
          </div>

          <div>
            <div className={`text-sm font-semibold mb-3 ${isDark ? "text-gray-200" : "text-gray-800"}`}>
              Service Types * <span className={`text-xs font-normal ${isDark ? "text-gray-400" : "text-gray-500"}`}>({services.serviceTypes.length} selected)</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {SERVICE_TYPE_OPTIONS.map((s) => {
                const active = services.serviceTypes.includes(s);
                return (
                  <button
                    key={s}
                    onClick={() => toggleService(s)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      active
                        ? "bg-gradient-to-r from-emerald-500 to-emerald-700 text-white shadow-md"
                        : isDark ? "bg-white/8 text-gray-300 hover:bg-white/12" : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                    }`}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className={`text-sm font-semibold mb-3 ${isDark ? "text-gray-200" : "text-gray-800"}`}>
              Service Areas * <span className={`text-xs font-normal ${isDark ? "text-gray-400" : "text-gray-500"}`}>(city, region, or marina name)</span>
            </div>
            <div className="flex gap-2 mb-2">
              <input
                className={`flex-1 px-3 py-2 rounded-xl text-sm border outline-none transition-colors ${
                  isDark
                    ? "bg-white/5 border-white/10 text-white placeholder-gray-500 focus:border-emerald-500/50"
                    : "bg-white border-gray-200 text-gray-900 placeholder-gray-400 focus:border-emerald-500"
                }`}
                placeholder="Type a city or region…"
                value={services.serviceAreaInput}
                onChange={(e) => setServices((p) => ({ ...p, serviceAreaInput: e.target.value }))}
                onKeyDown={(e) => { if (e.key === "Enter") { addServiceArea(services.serviceAreaInput); } }}
              />
              <button
                onClick={() => addServiceArea(services.serviceAreaInput)}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-700 text-white text-sm font-medium hover:opacity-90"
              >
                Add
              </button>
            </div>
            {services.serviceAreas.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-3">
                {services.serviceAreas.map((area) => (
                  <span key={area} className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium ${
                    isDark ? "bg-emerald-500/20 text-emerald-300" : "bg-emerald-50 text-emerald-700"
                  }`}>
                    {area}
                    <button onClick={() => setServices((p) => ({ ...p, serviceAreas: p.serviceAreas.filter((a) => a !== area) }))} className="hover:opacity-70">×</button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-1.5">
              {SERVICE_AREA_SUGGESTIONS.filter((s) => !services.serviceAreas.includes(s)).slice(0, 12).map((s) => (
                <button key={s} onClick={() => addServiceArea(s)} className={`px-2.5 py-1 rounded-lg text-xs transition-colors ${
                  isDark ? "bg-white/5 text-gray-400 hover:bg-white/10" : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                }`}>{s}</button>
              ))}
            </div>
          </div>

          <div>
            <div className={`text-sm font-semibold mb-3 ${isDark ? "text-gray-200" : "text-gray-800"}`}>
              Certifications <span className={`text-xs font-normal ${isDark ? "text-gray-400" : "text-gray-500"}`}>(optional)</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {CERTIFICATION_OPTIONS.map((c) => {
                const active = services.certifications.includes(c);
                return (
                  <button key={c} onClick={() => toggleCert(c)} className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    active
                      ? "bg-gradient-to-r from-emerald-500 to-emerald-700 text-white"
                      : isDark ? "bg-white/5 text-gray-400 hover:bg-white/8" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}>
                    {c}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className={`text-sm font-semibold mb-2 ${isDark ? "text-gray-200" : "text-gray-800"}`}>
              Bio <span className={`text-xs font-normal ${isDark ? "text-gray-400" : "text-gray-500"}`}>(optional — shown on your directory listing)</span>
            </div>
            <textarea
              className={`w-full px-3 py-2.5 rounded-xl text-sm border outline-none resize-none transition-colors ${
                isDark
                  ? "bg-white/5 border-white/10 text-white placeholder-gray-500 focus:border-emerald-500/50"
                  : "bg-white border-gray-200 text-gray-900 placeholder-gray-400 focus:border-emerald-500"
              }`}
              rows={3}
              placeholder="Tell vessel owners about your experience, specialties, and approach…"
              value={services.bio}
              onChange={(e) => setServices((p) => ({ ...p, bio: e.target.value }))}
            />
          </div>
        </div>
      )}

      {/* Step 3: Hours */}
      {step === 3 && (
        <div className="space-y-5">
          <div>
            <h2 className={`font-heading text-2xl font-bold ${isDark ? "text-white" : "text-gray-900"}`}>Your Availability</h2>
            <p className={`text-sm mt-1 ${isDark ? "text-gray-400" : "text-gray-500"}`}>Set your typical working hours. You can update this anytime from your profile.</p>
          </div>
          <div className="space-y-2">
            {DAYS.map((day) => {
              const h = hours[day];
              return (
                <div key={day} className={`flex items-center gap-3 p-3 rounded-xl ${isDark ? "bg-white/5" : "bg-gray-50"}`}>
                  <div className={`w-24 text-sm font-medium capitalize flex-shrink-0 ${isDark ? "text-gray-200" : "text-gray-800"}`}>{day}</div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!h.closed}
                      onChange={() => toggleDay(day)}
                      className="w-4 h-4 rounded accent-emerald-500"
                    />
                    <span className={`text-xs ${isDark ? "text-gray-400" : "text-gray-500"}`}>{h.closed ? "Closed" : "Open"}</span>
                  </label>
                  {!h.closed && (
                    <div className="flex items-center gap-2 ml-auto">
                      <input
                        type="time"
                        value={h.open}
                        onChange={(e) => setHours((prev) => ({ ...prev, [day]: { ...prev[day], open: e.target.value } }))}
                        className={`text-xs rounded-lg px-2 py-1 border outline-none ${isDark ? "bg-white/5 border-white/10 text-white" : "bg-white border-gray-200 text-gray-900"}`}
                      />
                      <span className={`text-xs ${isDark ? "text-gray-500" : "text-gray-400"}`}>to</span>
                      <input
                        type="time"
                        value={h.close}
                        onChange={(e) => setHours((prev) => ({ ...prev, [day]: { ...prev[day], close: e.target.value } }))}
                        className={`text-xs rounded-lg px-2 py-1 border outline-none ${isDark ? "bg-white/5 border-white/10 text-white" : "bg-white border-gray-200 text-gray-900"}`}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Step 4: Profile Photo */}
      {step === 4 && (
        <div className="space-y-6">
          <div>
            <h2 className={`font-heading text-2xl font-bold ${isDark ? "text-white" : "text-gray-900"}`}>Add a Profile Photo</h2>
            <p className={`text-sm mt-1 ${isDark ? "text-gray-400" : "text-gray-500"}`}>
              Mechanics with photos get significantly more hire requests. Use a professional headshot or company logo.
            </p>
          </div>
          <div className="flex flex-col items-center gap-6">
            <button
              onClick={() => photoRef.current?.click()}
              className={`w-40 h-40 rounded-2xl flex items-center justify-center overflow-hidden border-2 border-dashed transition-all hover:scale-[1.02] ${
                isDark ? "border-white/20 hover:border-emerald-400" : "border-gray-300 hover:border-emerald-500"
              }`}
            >
              {photoPreview ? (
                <img src={photoPreview} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <Camera size={32} className={isDark ? "text-gray-500" : "text-gray-400"} />
                  <span className={`text-sm ${isDark ? "text-gray-500" : "text-gray-400"}`}>
                    {uploadingPhoto ? "Uploading…" : "Upload Photo"}
                  </span>
                </div>
              )}
            </button>
            <input ref={photoRef} type="file" accept="image/*" onChange={handlePhotoChange} className="hidden" />
            {photoPreview && (
              <div className={`flex items-center gap-2 text-sm ${isDark ? "text-emerald-400" : "text-emerald-600"}`}>
                <Check size={16} />
                Photo uploaded
              </div>
            )}
          </div>
        </div>
      )}

      {/* Step 5: Stripe Connect */}
      {step === 5 && (
        <div className="space-y-6">
          <div>
            <h2 className={`font-heading text-2xl font-bold ${isDark ? "text-white" : "text-gray-900"}`}>Set Up Payments</h2>
            <p className={`text-sm mt-1 ${isDark ? "text-gray-400" : "text-gray-500"}`}>
              Connect Stripe to send professional invoices and get paid directly from vessel owners.
            </p>
          </div>
          <div className={`p-6 rounded-2xl space-y-5 ${isDark ? "bg-white/5 border border-white/10" : "bg-emerald-50 border border-emerald-200"}`}>
            {[
              { title: "Professional invoices", desc: "Line-item invoices sent to owners automatically when you complete a job" },
              { title: "Direct bank deposits", desc: "Stripe deposits payments directly to your bank account" },
              { title: "Free to use", desc: "Standard Stripe processing fees apply — no additional QR Captain fees" },
            ].map(({ title, desc }) => (
              <div key={title} className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-gradient-to-br from-emerald-500 to-emerald-700 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Check size={12} className="text-white" />
                </div>
                <div>
                  <div className={`text-sm font-medium ${isDark ? "text-white" : "text-gray-900"}`}>{title}</div>
                  <div className={`text-xs mt-0.5 ${isDark ? "text-gray-400" : "text-gray-600"}`}>{desc}</div>
                </div>
              </div>
            ))}
          </div>
          <div className={`p-4 rounded-xl text-sm ${isDark ? "bg-amber-500/10 border border-amber-500/20" : "bg-amber-50 border border-amber-200"}`}>
            <div className={`flex items-start gap-2 ${isDark ? "text-amber-300" : "text-amber-800"}`}>
              <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
              <div>You can skip this now and set it up later from your profile. You'll need it active before you can send your first invoice.</div>
            </div>
          </div>
        </div>
      )}
    </OnboardingShell>
  );
}
