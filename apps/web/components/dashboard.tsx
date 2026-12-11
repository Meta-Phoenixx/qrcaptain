"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { useState, useEffect } from "react";
import { Id } from "@convex/_generated/dataModel";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { OwnerWorkOrderViewer } from "./owner-work-order-viewer";
import { NotificationBell, NotificationsPanel } from "./notifications";
import { AccessRequestModal } from "./access-request-modal";
import { FleetManagerOnboarding } from "./fleet-manager-onboarding";
import { MechanicProfile } from "./mechanic-profile";
import { OwnerProfile } from "./owner-profile";
import { WorkOrderEditor } from "./work-order-editor";
import { MechanicQuoteForm } from "./mechanic-quote-form";
import { QuoteViewer } from "./quote-viewer";
import { GeneralMessaging } from "./general-messaging";
import { GlassCard, GlassButton } from "./ui/glass";
import { useTheme } from "./providers/theme-provider";
import { ProfileDropdown } from "./ui/profile-dropdown";
import { OwnerDashboard, VesselDetailModal } from "./dashboard/OwnerDashboard";
import { MechanicDashboard } from "./dashboard/MechanicDashboard";
import { AdminDashboard } from "./dashboard/AdminDashboard";
// ============================================
// MESSAGE NOTIFICATION VIEWER
// ============================================

function MessageNotificationViewer({ 
  messageId, 
  onClose 
}: { 
  messageId: Id<"messages">; 
  onClose: () => void; 
}) {
  const messageDetails = useQuery(api.messages.getMessageById, { messageId });

  if (messageDetails === undefined) {
    // Loading
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-white/10 border-t-blue-500"></div>
      </div>
    );
  }

  if (messageDetails === null) {
    // Message not found or not authorized
    onClose();
    return null;
  }

  return (
    <GeneralMessaging
      recipientId={messageDetails.otherUserId}
      recipientName={messageDetails.otherUserName}
      recipientCompany={messageDetails.otherUserCompany}
      vesselId={messageDetails.vesselId}
      onClose={onClose}
    />
  );
}

// ============================================
// PREFERRED MECHANIC NOTIFICATION VIEWER
// ============================================

function PreferredMechanicNotificationViewer({ 
  preferredId, 
  onClose 
}: { 
  preferredId: Id<"preferredMechanics">; 
  onClose: () => void; 
}) {
  const details = useQuery(api.preferredMechanics.getPreferredMechanicById, { preferredId });

  if (details === undefined) {
    // Loading
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-white/10 border-t-blue-500"></div>
      </div>
    );
  }

  if (details === null) {
    // Record not found or not authorized
    onClose();
    return null;
  }

  return (
    <GeneralMessaging
      recipientId={details.otherUserId}
      recipientName={details.otherUserName}
      recipientCompany={details.otherUserCompany}
      onClose={onClose}
    />
  );
}

// ============================================
// MAIN DASHBOARD COMPONENT
// ============================================

export function Dashboard() {
  const { signOut } = useAuthActions();
  const router = useRouter();
  const user = useQuery(api.users.currentUser);
  const profilePhotoUrl = useQuery(api.storage.getUserProfilePhotoUrl, {});
  const [showNotifications, setShowNotifications] = useState(false);
  const [selectedRequestId, setSelectedRequestId] = useState<Id<"accessRequests"> | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [openMechanicOnboarding, setOpenMechanicOnboarding] = useState(false);
  const { mode, toggleTheme } = useTheme();
  
  // Notification-linked states
  const [viewingQuoteId, setViewingQuoteId] = useState<Id<"workOrders"> | null>(null);
  const [viewingWorkOrderId, setViewingWorkOrderId] = useState<Id<"workOrders"> | null>(null);
  const [viewingOwnerWorkOrderId, setViewingOwnerWorkOrderId] = useState<Id<"workOrders"> | null>(null);
  const [viewingWorkOrderForRating, setViewingWorkOrderForRating] = useState<Id<"workOrders"> | null>(null);
  const [respondingToRequestId, setRespondingToRequestId] = useState<Id<"workOrders"> | null>(null);
  const [viewingVesselId, setViewingVesselId] = useState<Id<"vessels"> | null>(null);
  const [viewingMessageId, setViewingMessageId] = useState<Id<"messages"> | null>(null);
  const [viewingPreferredId, setViewingPreferredId] = useState<Id<"preferredMechanics"> | null>(null);

  // Handle URL params from landing page notification clicks
  useEffect(() => {
    if (typeof window === "undefined" || !user) return;
    const params = new URLSearchParams(window.location.search);
    
    const viewWorkOrder = params.get("viewWorkOrder");
    const viewQuote = params.get("viewQuote");
    const respondToRequest = params.get("respondToRequest");
    const viewRating = params.get("viewRating");

    if (viewWorkOrder) {
      if (user.role === "owner") {
        setViewingOwnerWorkOrderId(viewWorkOrder as Id<"workOrders">);
      } else {
        setViewingWorkOrderId(viewWorkOrder as Id<"workOrders">);
      }
    } else if (viewQuote) {
      setViewingQuoteId(viewQuote as Id<"workOrders">);
    } else if (respondToRequest) {
      setRespondingToRequestId(respondToRequest as Id<"workOrders">);
    } else if (viewRating) {
      setViewingWorkOrderForRating(viewRating as Id<"workOrders">);
    }

    // Clean up URL params after processing
    if (viewWorkOrder || viewQuote || respondToRequest || viewRating) {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete("viewWorkOrder");
      cleanUrl.searchParams.delete("viewQuote");
      cleanUrl.searchParams.delete("respondToRequest");
      cleanUrl.searchParams.delete("viewRating");
      window.history.replaceState({}, "", cleanUrl.toString());
    }
  }, [user]);

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className={`h-8 w-8 animate-spin rounded-full border-4 ${mode === 'dark' ? "border-white/10 border-t-blue-500" : "border-gray-200 border-t-blue-600"}`}></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className={`relative z-50 border-b backdrop-blur-md ${mode === 'dark' ? "bg-black/20 border-white/10" : "bg-white/80 border-gray-200"}`}>
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-4">
            <Link 
              href="/home"
              onClick={() => {
                // Clear dashboard preference so user returns to home on next login
                localStorage.removeItem("qr-captain-prefer-dashboard");
              }}
              className={`text-2xl font-bold transition-colors flex items-center gap-2 ${mode === 'dark' ? "text-white hover:text-gray-200" : "text-gray-900 hover:text-gray-700"}`}
            >
              <img src="/qr-captain-logo.png" alt="QR Captain" className={`h-8 w-8 ${mode === 'dark' ? '' : 'brightness-0'}`} />
              <span className="font-heading">QR Captain</span>
            </Link>
            {/* Breadcrumb indicator showing we're in Dashboard */}
            <div className={`hidden sm:flex items-center gap-2 ${mode === 'dark' ? "text-gray-500" : "text-gray-400"}`}>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
              <span className={`text-sm font-medium ${mode === 'dark' ? "text-gray-400" : "text-gray-600"}`}>Dashboard</span>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {/* Home Button */}
            <Link
              href="/home"
              onClick={() => {
                // Clear dashboard preference so user returns to home on next login
                localStorage.removeItem("qr-captain-prefer-dashboard");
              }}
              className={`flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors ${mode === 'dark' ? "text-gray-400 hover:text-white hover:bg-white/10" : "text-gray-600 hover:text-blue-600 hover:bg-blue-50"}`}
              title="Go to Home"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
              <span className="hidden sm:inline">Home</span>
            </Link>
            {/* Notifications */}
            <div className="relative">
              <NotificationBell onClick={() => setShowNotifications(!showNotifications)} />
              <NotificationsPanel 
                isOpen={showNotifications} 
                onClose={() => setShowNotifications(false)}
                onViewRequest={(requestId) => {
                  setShowNotifications(false);
                  setSelectedRequestId(requestId);
                }}
                onViewQuote={(workOrderId) => {
                  setShowNotifications(false);
                  setViewingQuoteId(workOrderId);
                }}
                onViewWorkOrder={(workOrderId) => {
                  setShowNotifications(false);
                  // Route to appropriate viewer based on user role
                  if (user.role === "owner") {
                    setViewingOwnerWorkOrderId(workOrderId);
                  } else {
                    setViewingWorkOrderId(workOrderId);
                  }
                }}
                onRespondToRequest={(workOrderId) => {
                  setShowNotifications(false);
                  setRespondingToRequestId(workOrderId);
                }}
                onViewVessel={(vesselId) => {
                  setShowNotifications(false);
                  setViewingVesselId(vesselId);
                }}
                onLeaveRating={(workOrderId) => {
                  setShowNotifications(false);
                  setViewingWorkOrderForRating(workOrderId);
                }}
                onViewAnnouncement={() => {
                  setShowNotifications(false);
                  router.push("/home");
                }}
                onViewMessage={(messageId) => {
                  setShowNotifications(false);
                  setViewingMessageId(messageId);
                }}
                onViewPreferredOwner={(preferredId) => {
                  setShowNotifications(false);
                  setViewingPreferredId(preferredId);
                }}
                onOpenOnboarding={() => {
                  setShowNotifications(false);
                  setOpenMechanicOnboarding(true);
                }}
              />
            </div>

            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              data-testid="theme-toggle"
              aria-label={mode === 'dark' ? "Switch to light mode" : "Switch to dark mode"}
              title={mode === 'dark' ? "Switch to light mode" : "Switch to dark mode"}
              className={`p-2 rounded-lg transition-colors ${
                mode === 'dark'
                  ? "text-gray-300 hover:text-yellow-400 hover:bg-white/10"
                  : "text-gray-600 hover:text-captain-600 hover:bg-captain-50"
              }`}
            >
              {mode === 'dark' ? (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                </svg>
              )}
            </button>
            
            {/* Profile Dropdown */}
            <ProfileDropdown
              user={user}
              profilePhotoUrl={profilePhotoUrl ?? null}
              onProfileClick={() => setShowProfile(true)}
              onSignOut={() => signOut()}
            />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-8">
        {user.role === "owner" && (
          <OwnerDashboard
            onViewRequest={setSelectedRequestId}
          />
        )}
        {user.role === "mechanic" && (
          <MechanicDashboard
            forceOpenOnboarding={openMechanicOnboarding}
            onForcedOnboardingHandled={() => setOpenMechanicOnboarding(false)}
          />
        )}
        {user.role === "admin" && <AdminDashboard />}
        {user.role === "fleet_manager" && !user.onboardingCompleted && (
          <FleetManagerOnboarding />
        )}
      </main>

      {/* Access Request Modal */}
      {selectedRequestId && (
        <AccessRequestModal
          requestId={selectedRequestId}
          onClose={() => setSelectedRequestId(null)}
        />
      )}

      {/* Profile Modal - Role-specific */}
      {showProfile && user.role === "owner" && (
        <OwnerProfile onClose={() => setShowProfile(false)} />
      )}
      {showProfile && user.role === "mechanic" && (
        <MechanicProfile onClose={() => setShowProfile(false)} />
      )}

      {/* Notification-linked modals */}
      {/* Quote Viewer - Owner viewing mechanic's quote */}
      {viewingQuoteId && (
        <QuoteViewer
          workOrderId={viewingQuoteId}
          onClose={() => setViewingQuoteId(null)}
        />
      )}

      {/* Work Order Editor - View work order details (Mechanic view) */}
      {viewingWorkOrderId && (
        <WorkOrderEditor
          workOrderId={viewingWorkOrderId}
          onClose={() => setViewingWorkOrderId(null)}
        />
      )}

      {/* Owner Work Order Viewer - View work order details (Owner view) */}
      {viewingOwnerWorkOrderId && (
        <OwnerWorkOrderViewer
          workOrderId={viewingOwnerWorkOrderId}
          onClose={() => setViewingOwnerWorkOrderId(null)}
        />
      )}

      {/* Work Order Editor - For leaving a rating (opens to rating tab) */}
      {viewingWorkOrderForRating && (
        <WorkOrderEditor
          workOrderId={viewingWorkOrderForRating}
          onClose={() => setViewingWorkOrderForRating(null)}
          initialTab="rating"
        />
      )}

      {/* Mechanic Quote Form - Mechanic responding to work order request */}
      {respondingToRequestId && (
        <MechanicQuoteForm
          workOrderId={respondingToRequestId}
          onClose={() => setRespondingToRequestId(null)}
          onSuccess={() => setRespondingToRequestId(null)}
        />
      )}

      {/* Vessel Detail Modal - View vessel (e.g., after access approved) */}
      {viewingVesselId && (
        <VesselDetailModal
          vesselId={viewingVesselId}
          onClose={() => setViewingVesselId(null)}
        />
      )}

      {/* Message Viewer - Opens GeneralMessaging from notification click */}
      {viewingMessageId && (
        <MessageNotificationViewer
          messageId={viewingMessageId}
          onClose={() => setViewingMessageId(null)}
        />
      )}

      {/* Preferred Mechanic Viewer - Opens messaging with the owner who added you */}
      {viewingPreferredId && (
        <PreferredMechanicNotificationViewer
          preferredId={viewingPreferredId}
          onClose={() => setViewingPreferredId(null)}
        />
      )}
    </div>
  );
}
