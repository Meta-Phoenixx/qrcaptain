// @ts-nocheck
"use client";

import { useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { api } from "@convex/_generated/api";
import { HelpCenter } from "@/components/help-center";
import { ProfileDropdown } from "@/components/ui/profile-dropdown";
import { useTheme } from "@/components/providers/theme-provider";
import { useRouter } from "next/navigation";

function HelpPageContent() {
  const { signOut } = useAuthActions();
  const router = useRouter();
  const user = useQuery(api.users.currentUser);
  const profilePhotoUrl = useQuery(api.storage.getUserProfilePhotoUrl, {});
  const { mode } = useTheme();

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div
          className={`h-8 w-8 animate-spin rounded-full border-4 ${
            mode === "dark"
              ? "border-white/10 border-t-captain-500"
              : "border-gray-200 border-t-captain-600"
          }`}
        />
      </div>
    );
  }

  return (
    <>
      <div className="fixed top-3 right-4 z-[60] flex items-center gap-3">
        <ProfileDropdown
          user={user}
          profilePhotoUrl={profilePhotoUrl ?? null}
          onProfileClick={() => router.push("/profile")}
          onSignOut={() => signOut()}
        />
      </div>

      <HelpCenter />
    </>
  );
}

export default function HelpPage() {
  const { mode } = useTheme();
  return (
    <main
      className={`min-h-screen ${
        mode === "dark"
          ? "bg-[#0F0F17]"
          : "bg-gradient-to-br from-captain-50 to-captain-100"
      }`}
    >
      <HelpPageContent />
    </main>
  );
}
