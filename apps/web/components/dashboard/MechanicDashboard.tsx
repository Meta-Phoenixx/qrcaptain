// @ts-nocheck
"use client";

import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { useState, useEffect } from "react";
import { Id } from "@convex/_generated/dataModel";
import { QRScanner } from "../qr-scanner";
import { VesselAccessModal } from "../vessel-access-modal";
import { AuthorizedVessels } from "../authorized-vessels";
import { MechanicOnboarding } from "../mechanic-onboarding";
import { WorkOrderEditor } from "../work-order-editor";
import { MechanicQuoteForm } from "../mechanic-quote-form";
import { GlassCard, GlassButton } from "../ui/glass";
import { useTheme } from "../providers/theme-provider";

export function MechanicDashboard({ forceOpenOnboarding, onForcedOnboardingHandled }: { forceOpenOnboarding?: boolean; onForcedOnboardingHandled?: () => void }) {
  const user = useQuery(api.users.currentUser);
  const onboardingStatus = useQuery(api.users.getMechanicOnboardingStatus);
  const workOrders = useQuery(api.workOrders.getMyWorkOrders, {});
  const pendingRequests = useQuery(api.workOrders.getPendingQuoteRequests);
  const [showScanner, setShowScanner] = useState(false);
  const [scannedVessel, setScannedVessel] = useState<any>(null);
  const [selectedVessel, setSelectedVessel] = useState<any>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    if (forceOpenOnboarding) {
      setShowOnboarding(true);
      onForcedOnboardingHandled?.();
    }
  }, [forceOpenOnboarding, onForcedOnboardingHandled]);

  const [editingWorkOrderId, setEditingWorkOrderId] = useState<Id<"workOrders"> | null>(null);
  const [selectedPendingRequestId, setSelectedPendingRequestId] = useState<Id<"workOrders"> | null>(null);
  const { mode } = useTheme();

  const shouldShowOnboarding = onboardingStatus &&
    !onboardingStatus.isCompleted &&
    !onboardingStatus.wasSkipped;

  const canAccessFeatures = onboardingStatus?.isCompleted === true;

  if (workOrders === undefined || onboardingStatus === undefined || user === undefined) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className={`h-8 w-8 animate-spin rounded-full border-4 ${mode === 'dark' ? "border-white/10 border-t-blue-500" : "border-gray-200 border-t-blue-600"}`}></div>
      </div>
    );
  }

  const activeOrders = workOrders.filter(o => o.status === 'in_progress');
  const completedOrders = workOrders.filter(o => o.status === 'completed');

  const handleSelectVessel = (vessel: any) => {
    if (!canAccessFeatures) {
      setShowOnboarding(true);
      return;
    }
    setSelectedVessel({
      _id: vessel._id,
      name: vessel.name,
      make: vessel.make,
      model: vessel.model,
      year: vessel.year,
      vesselType: vessel.vesselType,
      ownerName: vessel.owner?.name,
      ownerEmail: vessel.owner?.email,
      workOrderCount: vessel.stats?.totalWorkOrders || 0,
      qrCodeData: vessel.qrCodeData,
    });
  };

  const handleScanClick = () => {
    if (!canAccessFeatures) {
      setShowOnboarding(true);
      return;
    }
    setShowScanner(true);
  };

  return (
    <div className="space-y-8">
      {(shouldShowOnboarding || showOnboarding) && user && (
        <MechanicOnboarding
          userName={user.firstName && user.lastName ? `${user.firstName} ${user.lastName}` : user.name || ""}
          companyName={user.companyName || ""}
          onComplete={() => setShowOnboarding(false)}
          onSkip={() => setShowOnboarding(false)}
        />
      )}

      <>
        {onboardingStatus && !onboardingStatus.isCompleted && onboardingStatus.wasSkipped && (
          <div className={`p-4 rounded-xl border ${mode === 'dark' ? "bg-amber-500/10 border-amber-500/20" : "bg-amber-50 border-amber-200"}`}>
            <div className="flex items-start gap-3">
              <div className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${mode === 'dark' ? "bg-amber-500/20" : "bg-amber-100"}`}>
                <svg className={`w-5 h-5 ${mode === 'dark' ? "text-amber-400" : "text-amber-600"}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div className="flex-1">
                <h3 className={`font-semibold ${mode === 'dark' ? "text-amber-200" : "text-amber-800"}`}>Complete Your Profile</h3>
                <p className={`text-sm mt-1 ${mode === 'dark' ? "text-amber-200/70" : "text-amber-700"}`}>
                  Your profile is {onboardingStatus.progressPercent}% complete.
                  Complete your profile to scan QR codes, request access to vessels, and contact boat owners.
                </p>
                <button
                  onClick={() => setShowOnboarding(true)}
                  className={`mt-3 px-4 py-2 text-sm font-medium rounded-lg transition-colors ${mode === 'dark' ? "bg-amber-500/20 text-amber-200 hover:bg-amber-500/30" : "bg-amber-600 text-white hover:bg-amber-700"}`}
                >
                  Complete Profile Now
                </button>
              </div>
            </div>
          </div>
        )}

        <AuthorizedVessels onSelectVessel={handleSelectVessel} />

        <div className="flex items-center justify-between">
          <h2 className={`text-2xl font-semibold ${mode === 'dark' ? "text-white" : "text-gray-900"}`}>My Work Orders</h2>
          <GlassButton
            onClick={handleScanClick}
            disabled={!canAccessFeatures}
            className={`flex items-center gap-2 ${!canAccessFeatures ? "opacity-50 cursor-not-allowed" : ""}`}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
            </svg>
            Scan QR Code
            {!canAccessFeatures && (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            )}
          </GlassButton>
        </div>

        {pendingRequests && pendingRequests.length > 0 && (
          <div className="mb-8">
            <h3 className={`text-lg font-medium mb-4 flex items-center gap-2 ${mode === 'dark' ? "text-gray-300" : "text-gray-700"}`}>
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-orange-500"></span>
              </span>
              Pending Requests ({pendingRequests.length})
            </h3>
            <div className="space-y-3">
              {pendingRequests.map((request) => (
                <GlassCard
                  key={request._id}
                  className={`p-4 border-2 transition-all ${mode === 'dark' ? "border-orange-500/20 bg-orange-500/5 hover:border-orange-500/40" : "border-orange-200 bg-orange-50 hover:border-orange-300"}`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <p className={`font-semibold ${mode === 'dark' ? "text-white" : "text-gray-900"}`}>{request.vesselName}</p>
                        <span className="text-gray-400">•</span>
                        <span className={`text-sm ${mode === 'dark' ? "text-gray-400" : "text-gray-500"}`}>{request.ownerName || "Owner"}</span>
                      </div>
                      <p className={`text-sm mt-1 line-clamp-2 ${mode === 'dark' ? "text-gray-400" : "text-gray-600"}`}>{request.description}</p>
                      <div className="flex items-center gap-3 mt-2">
                        <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                          request.urgency === "urgent"
                            ? (mode === 'dark' ? "bg-red-500/20 text-red-300" : "bg-red-100 text-red-700")
                            : request.urgency === "soon"
                            ? (mode === 'dark' ? "bg-yellow-500/20 text-yellow-300" : "bg-yellow-100 text-yellow-700")
                            : (mode === 'dark' ? "bg-white/10 text-gray-400" : "bg-gray-100 text-gray-600")
                        }`}>
                          {request.urgency === "urgent" ? "Urgent" : request.urgency === "soon" ? "Soon" : "Routine"}
                        </span>
                        <span className={`text-xs ${mode === 'dark' ? "text-gray-500" : "text-gray-400"}`}>
                          Requested {new Date(request.startedAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-2 ml-4">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${mode === 'dark' ? "bg-orange-500/20 text-orange-300" : "bg-orange-100 text-orange-700"}`}>
                        Quote Requested
                      </span>
                      <GlassButton
                        onClick={() => setSelectedPendingRequestId(request._id as Id<"workOrders">)}
                        className="text-sm py-1.5 px-3"
                      >
                        Respond
                      </GlassButton>
                    </div>
                  </div>
                </GlassCard>
              ))}
            </div>
          </div>
        )}

        <div className="mb-8">
          <h3 className={`text-lg font-medium mb-4 ${mode === 'dark' ? "text-gray-300" : "text-gray-700"}`}>
            Active ({activeOrders.length})
          </h3>
          {activeOrders.length === 0 ? (
            <GlassCard className="p-6 text-center">
              <p className={mode === 'dark' ? "text-gray-400" : "text-gray-500"}>No active work orders</p>
              <p className={`text-sm mt-1 ${mode === 'dark' ? "text-gray-500" : "text-gray-400"}`}>Scan a vessel QR code or select from authorized vessels to start a work order</p>
            </GlassCard>
          ) : (
            <div className="space-y-3">
              {activeOrders.map((order) => (
                <GlassCard
                  key={order._id}
                  interactive
                  onClick={() => setEditingWorkOrderId(order._id as Id<"workOrders">)}
                  className="p-4 cursor-pointer"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <p className={`font-semibold ${mode === 'dark' ? "text-white" : "text-gray-900"}`}>{order.vesselName}</p>
                        <span className="text-gray-400">•</span>
                        <span className={`text-sm ${mode === 'dark' ? "text-gray-400" : "text-gray-500"}`}>{order.vesselMake} {order.vesselModel}</span>
                      </div>
                      <p className={`text-sm mt-1 line-clamp-2 ${mode === 'dark' ? "text-gray-400" : "text-gray-600"}`}>{order.description}</p>
                      <p className={`text-xs mt-2 ${mode === 'dark' ? "text-gray-500" : "text-gray-400"}`}>
                        Started {new Date(order.startedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-2 ml-4">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${mode === 'dark' ? "bg-yellow-500/20 text-yellow-300" : "bg-yellow-100 text-yellow-700"}`}>
                        In Progress
                      </span>
                      <button className={`text-sm font-medium flex items-center gap-1 ${mode === 'dark' ? "text-blue-400 hover:text-blue-300" : "text-captain-600 hover:text-captain-700"}`}>
                        Continue
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </GlassCard>
              ))}
            </div>
          )}
        </div>

        <div>
          <h3 className={`text-lg font-medium mb-4 ${mode === 'dark' ? "text-gray-300" : "text-gray-700"}`}>
            Completed ({completedOrders.length})
          </h3>
          {completedOrders.length === 0 ? (
            <GlassCard className="p-6 text-center">
              <p className={mode === 'dark' ? "text-gray-400" : "text-gray-500"}>No completed work orders</p>
            </GlassCard>
          ) : (
            <div className="space-y-3">
              {completedOrders.slice(0, 5).map((order) => (
                <GlassCard key={order._id} className="p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className={`font-semibold ${mode === 'dark' ? "text-white" : "text-gray-900"}`}>{order.vesselName}</p>
                      <p className={`text-sm ${mode === 'dark' ? "text-gray-400" : "text-gray-600"}`}>{order.description}</p>
                      <p className={`text-xs mt-1 ${mode === 'dark' ? "text-gray-500" : "text-gray-400"}`}>
                        Completed {order.completedAt ? new Date(order.completedAt).toLocaleDateString() : 'N/A'}
                      </p>
                    </div>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${mode === 'dark' ? "bg-green-500/20 text-green-300" : "bg-green-100 text-green-700"}`}>
                      Completed
                    </span>
                  </div>
                </GlassCard>
              ))}
            </div>
          )}
        </div>

        {showScanner && (
          <QRScanner
            onClose={() => setShowScanner(false)}
            onVesselFound={(vessel) => {
              setShowScanner(false);
              setScannedVessel(vessel);
            }}
          />
        )}

        {scannedVessel && (
          <VesselAccessModal
            vessel={scannedVessel}
            onClose={() => setScannedVessel(null)}
            onStartWorkOrder={() => setScannedVessel(null)}
          />
        )}

        {selectedVessel && (
          <VesselAccessModal
            vessel={selectedVessel}
            onClose={() => setSelectedVessel(null)}
            onStartWorkOrder={() => setSelectedVessel(null)}
          />
        )}

        {editingWorkOrderId && (
          <WorkOrderEditor
            workOrderId={editingWorkOrderId}
            onClose={() => setEditingWorkOrderId(null)}
            onCompleted={() => setEditingWorkOrderId(null)}
          />
        )}

        {selectedPendingRequestId && (
          <MechanicQuoteForm
            workOrderId={selectedPendingRequestId}
            onClose={() => setSelectedPendingRequestId(null)}
            onSuccess={() => setSelectedPendingRequestId(null)}
          />
        )}
      </>
    </div>
  );
}
