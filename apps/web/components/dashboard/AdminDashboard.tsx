// @ts-nocheck
"use client";

import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import { useState } from "react";
import Link from "next/link";
import { GlassCard, GlassButton } from "../ui/glass";
import { useTheme } from "../providers/theme-provider";

export function AdminDashboard() {
  const stats = useQuery(api.vessels.getAdminStats);
  const isPartsSeeded = useQuery(api.parts.isSeeded);
  const seedParts = useMutation(api.seedParts.seedInitialParts);
  const [isSeeding, setIsSeeding] = useState(false);
  const [seedResult, setSeedResult] = useState<{ success: boolean; message: string } | null>(null);
  const { mode } = useTheme();

  const handleSeedParts = async () => {
    setIsSeeding(true);
    setSeedResult(null);
    try {
      const result = await seedParts();
      setSeedResult(result);
    } catch (err) {
      setSeedResult({ success: false, message: err instanceof Error ? err.message : "Failed to seed parts" });
    } finally {
      setIsSeeding(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h2 className={`text-2xl font-semibold ${mode === 'dark' ? "text-white" : "text-gray-900"}`}>
          Admin Dashboard
        </h2>
        <Link href="/admin">
          <GlassButton className="flex items-center gap-2 text-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            Control Panel
          </GlassButton>
        </Link>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <GlassCard className="p-6">
          <h3 className={`text-lg font-semibold ${mode === 'dark' ? "text-gray-300" : "text-gray-900"}`}>Users</h3>
          <p className={`mt-2 text-3xl font-bold ${mode === 'dark' ? "text-blue-400" : "text-captain-600"}`}>
            {stats?.userCount ?? "--"}
          </p>
        </GlassCard>
        <GlassCard className="p-6">
          <h3 className={`text-lg font-semibold ${mode === 'dark' ? "text-gray-300" : "text-gray-900"}`}>Vessels</h3>
          <p className={`mt-2 text-3xl font-bold ${mode === 'dark' ? "text-blue-400" : "text-captain-600"}`}>
            {stats?.vesselCount ?? "--"}
          </p>
        </GlassCard>
        <GlassCard className="p-6">
          <h3 className={`text-lg font-semibold ${mode === 'dark' ? "text-gray-300" : "text-gray-900"}`}>Work Orders</h3>
          <p className={`mt-2 text-3xl font-bold ${mode === 'dark' ? "text-blue-400" : "text-captain-600"}`}>
            {stats?.workOrderCount ?? "--"}
          </p>
        </GlassCard>
      </div>

      <GlassCard className="p-6">
        <h3 className={`text-lg font-semibold mb-4 ${mode === 'dark' ? "text-gray-300" : "text-gray-900"}`}>Database Management</h3>

        <div className={`flex items-center justify-between p-4 rounded-lg ${mode === 'dark' ? "bg-white/5" : "bg-gray-50"}`}>
          <div>
            <h4 className={`font-medium ${mode === 'dark' ? "text-white" : "text-gray-900"}`}>Parts Database</h4>
            <p className={`text-sm mt-1 ${mode === 'dark' ? "text-gray-400" : "text-gray-500"}`}>
              {isPartsSeeded === undefined
                ? "Checking status..."
                : isPartsSeeded
                  ? "Database has been seeded with common marine parts"
                  : "Seed the database with ~25 common marine parts (oil filters, impellers, anodes, etc.)"}
            </p>
            {seedResult && (
              <p className={`text-sm mt-2 ${seedResult.success ? "text-green-500" : "text-red-500"}`}>
                {seedResult.message}
              </p>
            )}
          </div>
          <button
            onClick={handleSeedParts}
            disabled={isSeeding || isPartsSeeded === true}
            className={`px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-2 ${
              isPartsSeeded
                ? "bg-green-500/20 text-green-500 cursor-default"
                : (mode === 'dark' ? "bg-blue-600 hover:bg-blue-500 text-white" : "bg-captain-600 text-white hover:bg-captain-700")
            } disabled:opacity-50`}
          >
            {isSeeding ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                Seeding...
              </>
            ) : isPartsSeeded ? (
              <>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Seeded
              </>
            ) : (
              <>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4" />
                </svg>
                Seed Parts Database
              </>
            )}
          </button>
        </div>
      </GlassCard>

      <RecentActivityFeed />
    </div>
  );
}

function RecentActivityFeed() {
  const activities = useQuery(api.settings.getRecentActivity, { limit: 15 });
  const { mode } = useTheme();

  const getActivityIcon = (type: string) => {
    switch (type) {
      case "user_signup":
        return (
          <div className={`w-8 h-8 rounded-full flex items-center justify-center ${mode === 'dark' ? "bg-blue-500/20 text-blue-300" : "bg-blue-100 text-blue-600"}`}>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
            </svg>
          </div>
        );
      case "vessel_added":
        return (
          <div className={`w-8 h-8 rounded-full flex items-center justify-center ${mode === 'dark' ? "bg-cyan-500/20 text-cyan-300" : "bg-captain-100 text-captain-600"}`}>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
          </div>
        );
      case "work_order_created":
        return (
          <div className={`w-8 h-8 rounded-full flex items-center justify-center ${mode === 'dark' ? "bg-orange-500/20 text-orange-300" : "bg-orange-100 text-orange-600"}`}>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          </div>
        );
      case "work_order_completed":
        return (
          <div className={`w-8 h-8 rounded-full flex items-center justify-center ${mode === 'dark' ? "bg-green-500/20 text-green-300" : "bg-green-100 text-green-600"}`}>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
        );
      case "rating_submitted":
        return (
          <div className={`w-8 h-8 rounded-full flex items-center justify-center ${mode === 'dark' ? "bg-yellow-500/20 text-yellow-300" : "bg-yellow-100 text-yellow-600"}`}>
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
              <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
            </svg>
          </div>
        );
      case "access_request":
        return (
          <div className={`w-8 h-8 rounded-full flex items-center justify-center ${mode === 'dark' ? "bg-purple-500/20 text-purple-300" : "bg-purple-100 text-purple-600"}`}>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
            </svg>
          </div>
        );
      default:
        return (
          <div className={`w-8 h-8 rounded-full flex items-center justify-center ${mode === 'dark' ? "bg-white/10 text-gray-400" : "bg-gray-100 text-gray-600"}`}>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
        );
    }
  };

  const formatTimeAgo = (timestamp: number) => {
    const now = Date.now();
    const diff = now - timestamp;
    const seconds = Math.floor(diff / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 7) return new Date(timestamp).toLocaleDateString();
    if (days > 0) return `${days}d ago`;
    if (hours > 0) return `${hours}h ago`;
    if (minutes > 0) return `${minutes}m ago`;
    return "Just now";
  };

  return (
    <GlassCard className="p-6">
      <h3 className={`text-lg font-semibold mb-4 ${mode === 'dark' ? "text-gray-300" : "text-gray-900"}`}>Recent Activity</h3>

      {!activities && (
        <div className="flex items-center justify-center py-8">
          <div className={`w-6 h-6 border-2 border-t-transparent rounded-full animate-spin ${mode === 'dark' ? "border-blue-500" : "border-captain-600"}`}></div>
        </div>
      )}

      {activities && activities.length === 0 && (
        <p className={`text-center py-8 ${mode === 'dark' ? "text-gray-500" : "text-gray-500"}`}>No recent activity</p>
      )}

      {activities && activities.length > 0 && (
        <div className="space-y-4 max-h-[400px] overflow-y-auto">
          {activities.map((activity) => (
            <div key={activity.id} className="flex items-start gap-3">
              {getActivityIcon(activity.type)}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className={`text-sm font-medium truncate ${mode === 'dark' ? "text-white" : "text-gray-900"}`}>
                    {activity.title}
                  </p>
                  <span className={`text-xs whitespace-nowrap ${mode === 'dark' ? "text-gray-500" : "text-gray-400"}`}>
                    {formatTimeAgo(activity.timestamp)}
                  </span>
                </div>
                <p className={`text-sm truncate ${mode === 'dark' ? "text-gray-400" : "text-gray-500"}`}>
                  {activity.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </GlassCard>
  );
}
