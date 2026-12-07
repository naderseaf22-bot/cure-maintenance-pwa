import React from "react";
import {
  Sun,
  Moon,
  Wifi,
  WifiOff,
  PlusCircle,
  ClipboardList,
  BarChart3,
  Settings,
  RefreshCw
} from "lucide-react";

export type AppTab = "intake" | "tracker" | "dashboard" | "settings";

interface HeaderProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  isOnline: boolean;
  pendingCount: number;
  onSyncNow: () => void;
  isSyncing: boolean;
}

const TABS: { id: AppTab; label: string; icon: React.ReactNode }[] = [
  { id: "intake", label: "تسجيل / تعديل بلاغ", icon: <PlusCircle className="w-4 h-4" /> },
  { id: "tracker", label: "متابعة البلاغات", icon: <ClipboardList className="w-4 h-4" /> },
  { id: "dashboard", label: "لوحة المؤشرات", icon: <BarChart3 className="w-4 h-4" /> },
  { id: "settings", label: "الإعدادات", icon: <Settings className="w-4 h-4" /> }
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onTabChange,
  theme,
  onToggleTheme,
  isOnline,
  pendingCount,
  onSyncNow,
  isSyncing
}) => {
  const isDark = theme === "dark";

  return (
    <header
      className={`sticky top-0 z-30 border-b transition-colors ${
        isDark
          ? "bg-[#0D0F14]/95 border-[#1F2430] text-white"
          : "bg-white/95 border-slate-200 text-slate-900"
      } backdrop-blur`}
    >
      <div className="max-w-5xl mx-auto px-3 sm:px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-bold text-lg">
            +
          </div>
          <div>
            <h1 className="text-sm sm:text-base font-bold leading-tight">
              نظام إدارة ومتابعة صيانة مستشفى كيور
            </h1>
            <div className="flex items-center gap-2 text-xs mt-0.5">
              <span
                className={`inline-flex items-center gap-1 ${
                  isOnline ? "text-emerald-400" : "text-amber-400"
                }`}
              >
                {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                {isOnline ? "متصل" : "وضع عدم الاتصال"}
              </span>
              {pendingCount > 0 && (
                <button
                  type="button"
                  onClick={onSyncNow}
                  disabled={isSyncing}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 hover:bg-amber-500/30 transition"
                >
                  <RefreshCw className={`w-3 h-3 ${isSyncing ? "animate-spin" : ""}`} />
                  {pendingCount} بانتظار المزامنة
                </button>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="تبديل المظهر"
          className={`p-2 rounded-xl border transition ${
            isDark
              ? "bg-[#141821] border-[#1F2430] text-amber-300 hover:bg-[#1F2430]"
              : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"
          }`}
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      <nav className="max-w-5xl mx-auto px-3 sm:px-4 pb-2 flex gap-1.5 overflow-x-auto">
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition ${
                active
                  ? "bg-emerald-600 text-white shadow-sm"
                  : isDark
                  ? "bg-[#141821] text-slate-300 hover:bg-[#1F2430]"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </header>
  );
};
