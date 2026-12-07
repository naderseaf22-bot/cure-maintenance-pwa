import React, { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  db,
  ensureInitialData,
  setSetting,
  type WorkOrder
} from "./db/database";
import { Header, type AppTab } from "./components/Header";
import { QuickIntakeForm } from "./components/QuickIntakeForm";
import { WorkOrdersList } from "./components/WorkOrdersList";
import { ExecutiveDashboard } from "./components/ExecutiveDashboard";
import { SettingsView } from "./components/SettingsView";
import { syncPendingOrders } from "./services/googleSheetsSync";

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>("intake");
  const [editingOrder, setEditingOrder] = useState<WorkOrder | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    ensureInitialData();
  }, []);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      syncPendingOrders().catch(() => {});
    };
    const onOffline = () => setIsOnline(false);

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const themeSetting = useLiveQuery(() => db.settings.get("theme"), [], {
    key: "theme",
    value: "dark"
  });
  const theme: "dark" | "light" =
    themeSetting?.value === "light" ? "light" : "dark";

  const departments = useLiveQuery(() => db.departments.toArray(), [], []);
  const workOrders = useLiveQuery(() => db.workOrders.toArray(), [], []);

  const pendingCount = workOrders.filter((w) => w.syncStatus === "pending").length;

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4000);
  };

  const handleToggleTheme = async () => {
    const next = theme === "dark" ? "light" : "dark";
    await setSetting("theme", next);
  };

  const handleSyncNow = async () => {
    setIsSyncing(true);
    try {
      const res = await syncPendingOrders();
      notify(res.message);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleEditOrder = (order: WorkOrder) => {
    setEditingOrder(order);
    setActiveTab("intake");
  };

  return (
    <div
      dir="rtl"
      className={`min-h-screen transition-colors ${
        theme === "dark" ? "bg-black text-white" : "bg-[#F8FAFC] text-[#0F172A]"
      }`}
    >
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        isOnline={isOnline}
        pendingCount={pendingCount}
        onSyncNow={handleSyncNow}
        isSyncing={isSyncing}
      />

      <main className="max-w-5xl mx-auto px-3 sm:px-4 py-4 sm:py-6">
        {toast && (
          <div className="mb-4 rounded-xl px-4 py-3 text-xs sm:text-sm font-medium bg-emerald-600/20 border border-emerald-500/40 text-emerald-300">
            {toast}
          </div>
        )}

        {activeTab === "intake" && (
          <QuickIntakeForm
            departments={departments}
            editingOrder={editingOrder}
            onCancelEdit={() => setEditingOrder(null)}
            onSaved={notify}
            theme={theme}
          />
        )}

        {activeTab === "tracker" && (
          <WorkOrdersList
            workOrders={workOrders}
            onEdit={handleEditOrder}
            onNotify={notify}
            theme={theme}
          />
        )}

        {activeTab === "dashboard" && (
          <ExecutiveDashboard workOrders={workOrders} theme={theme} />
        )}

        {activeTab === "settings" && (
          <SettingsView
            departments={departments}
            onNotify={notify}
            theme={theme}
          />
        )}
      </main>
    </div>
  );
}

export default App;
