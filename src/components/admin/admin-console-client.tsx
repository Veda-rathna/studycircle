"use client";

import React, { useState } from "react";
import {
  BarChart3,
  BookOpen,
  Layers,
  MessageSquare,
  Settings,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AdminOverviewData, AdminOverviewTab } from "./admin-overview-tab";
import { AdminUserRow, AdminUsersTab, InviteRow } from "./admin-users-tab";
import { AdminCurriculumSubject, AdminCurriculumTab } from "./admin-curriculum-tab";
import { AdminSettingsTab, SystemSettingsPayload } from "./admin-settings-tab";
import { AdminGroupsTab, StudyGroupRow } from "./admin-groups-tab";
import {
  AdminWhatsAppTab,
  WhatsAppBotStatus,
  WhatsAppConfigPayload,
  WhatsAppLogRow,
} from "./admin-whatsapp-tab";

type TabId = "overview" | "groups" | "users" | "curriculum" | "settings" | "whatsapp";

const TABS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "overview", label: "Overview", icon: BarChart3 },
  { id: "groups", label: "Groups", icon: Layers },
  { id: "users", label: "Users & Invites", icon: Users },
  { id: "curriculum", label: "Curriculum", icon: BookOpen },
  { id: "settings", label: "XP & System", icon: Settings },
  { id: "whatsapp", label: "WhatsApp Bot", icon: MessageSquare },
];

export function AdminConsoleClient({
  overview,
  groups: initialGroups,
  users,
  invites,
  curriculum,
  settings,
  achievements,
  whatsappConfig,
  whatsappStatus,
  whatsappLogs,
}: {
  overview: AdminOverviewData;
  groups: StudyGroupRow[];
  users: AdminUserRow[];
  invites: InviteRow[];
  curriculum: AdminCurriculumSubject[];
  settings: SystemSettingsPayload;
  achievements: Array<{
    id: string;
    name: string;
    description: string;
    criteriaType: string;
    criteriaValue: number;
    unlockedCount: number;
  }>;
  whatsappConfig: WhatsAppConfigPayload;
  whatsappStatus: WhatsAppBotStatus;
  whatsappLogs: WhatsAppLogRow[];
}) {
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [groups, setGroups] = useState<StudyGroupRow[]>(initialGroups);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Admin Console</h1>
        <p className="text-sm text-muted-foreground">
          Manage study groups, accounts, curriculum, gamification rules, WhatsApp reminders, and analytics.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 rounded-xl border border-border bg-card p-1.5">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors",
                activeTab === tab.id
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary/70"
              )}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "overview" && <AdminOverviewTab data={overview} />}
      {activeTab === "groups" && (
        <AdminGroupsTab initialGroups={groups} onGroupsChanged={setGroups} />
      )}
      {activeTab === "users" && (
        <AdminUsersTab initialUsers={users} initialInvites={invites} groups={groups} />
      )}
      {activeTab === "curriculum" && (
        <AdminCurriculumTab initialSubjects={curriculum} groups={groups} />
      )}
      {activeTab === "settings" && (
        <AdminSettingsTab
          initialSettings={settings}
          achievements={achievements}
        />
      )}
      {activeTab === "whatsapp" && (
        <AdminWhatsAppTab
          initialConfig={whatsappConfig}
          initialStatus={whatsappStatus}
          initialLogs={whatsappLogs}
        />
      )}
    </div>
  );
}
