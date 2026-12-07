import React, { useMemo, useState } from "react";
import {
  Search,
  Edit3,
  MessageSquareShare,
  CheckCircle2,
  Clock,
  Trash2
} from "lucide-react";
import { db, type WorkOrder, type WorkOrderStatus } from "../db/database";
import { deleteOrderFromSheet } from "../services/googleSheetsSync";

interface WorkOrdersListProps {
  workOrders: WorkOrder[];
  onEdit: (order: WorkOrder) => void;
  onNotify: (msg: string) => void;
  theme: "dark" | "light";
}

type FilterTab = "الكل" | "مفتوح" | "جارٍ الإصلاح" | "بانتظار قطع غيار" | "تم الإغلاق";

const FILTER_TABS: FilterTab[] = [
  "الكل",
  "مفتوح",
  "جارٍ الإصلاح",
  "بانتظار قطع غيار",
  "تم الإغلاق"
];

function getStatusBadgeClass(status: WorkOrderStatus): string {
  switch (status) {
    case "مفتوح":
      return "bg-rose-500/15 text-rose-400 border-rose-500/30";
    case "جارٍ الإصلاح":
      return "bg-sky-500/15 text-sky-400 border-sky-500/30";
    case "بانتظار قطع غيار/مشتريات":
      return "bg-amber-500/15 text-amber-400 border-amber-500/30";
    case "تم الإغلاق":
      return "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
  }
}

export const WorkOrdersList: React.FC<WorkOrdersListProps> = ({
  workOrders,
  onEdit,
  onNotify,
  theme
}) => {
  const isDark = theme === "dark";
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterTab>("الكل");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...workOrders]
      .sort((a, b) => (b.rowIndex ?? 0) - (a.rowIndex ?? 0) || (b.id ?? 0) - (a.id ?? 0))
      .filter((wo) => {
        if (activeFilter !== "الكل") {
          if (activeFilter === "بانتظار قطع غيار") {
            if (!wo.status.includes("بانتظار")) return false;
          } else if (wo.status !== activeFilter) {
            return false;
          }
        }
        if (!q) return true;
        return (
          (wo.woNumber || "").toLowerCase().includes(q) ||
          wo.dept.toLowerCase().includes(q) ||
          wo.item.toLowerCase().includes(q) ||
          wo.desc.toLowerCase().includes(q)
        );
      });
  }, [workOrders, search, activeFilter]);

  const handleDeleteOrder = async (wo: WorkOrder) => {
    if (wo.id === undefined) return;
    await db.workOrders.delete(wo.id);
    if (wo.rowIndex && wo.rowIndex >= 5) {
      deleteOrderFromSheet(wo.rowIndex).catch(() => {});
    }
    onNotify("تم حذف البلاغ.");
  };

  const handleCopyWhatsApp = async (wo: WorkOrder) => {
    const report = [
      `✅ *تقرير صيانة مستشفى كيور*`,
      `رقم الأمر: ${wo.woNumber || "جديد"}`,
      `القسم: ${wo.dept}`,
      `البند/الجهاز: ${wo.item} (${wo.type})`,
      `الحالة: ${wo.status}`,
      `طريقة التنفيذ: ${wo.method}`,
      `التوثيق: ${wo.photoDoc}`,
      `الوفر المحقق: ${wo.savings.toLocaleString("en-US")} ج.م`,
      wo.receiver ? `المستلم: ${wo.receiver}` : ""
    ]
      .filter(Boolean)
      .join("\n");

    try {
      await navigator.clipboard.writeText(report);
      onNotify("تم نسخ تقرير الواتساب بنجاح.");
    } catch {
      onNotify("تعذر النسخ إلى الحافظة.");
    }
  };

  const cardClass = isDark
    ? "bg-[#0D0F14] border-[#1F2430] text-white"
    : "bg-white border-slate-200 text-slate-900";

  return (
    <div className="space-y-4">
      <div className={`rounded-2xl border p-4 space-y-3 ${cardClass}`}>
        <div className="relative">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث برقم الأمر، القسم، الجهاز، أو الوصف..."
            className={`w-full rounded-xl pr-9 pl-3 py-2.5 text-sm border focus:outline-none focus:border-emerald-500 ${
              isDark
                ? "bg-[#141821] border-[#1F2430] text-white"
                : "bg-slate-50 border-slate-300 text-slate-900"
            }`}
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {FILTER_TABS.map((tab) => {
            const active = activeFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveFilter(tab)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition ${
                  active
                    ? "bg-emerald-600 text-white"
                    : isDark
                    ? "bg-[#141821] text-slate-300 hover:bg-[#1F2430]"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className={`rounded-2xl border p-8 text-center ${cardClass}`}>
          <p className={`text-sm ${isDark ? "text-slate-400" : "text-slate-500"}`}>
            لا توجد بلاغات مطابقة حالياً. يمكنك سحب البيانات من الشيت أو تسجيل بلاغ جديد.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((wo) => (
            <div key={wo.id ?? wo.rowIndex} className={`rounded-2xl border p-4 space-y-3 ${cardClass}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-slate-500/20 text-slate-300">
                      {wo.woNumber || "جديد"}
                    </span>
                    <span className="text-xs font-semibold text-emerald-400">{wo.dept}</span>
                    <span className={`text-[11px] ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                      {wo.date}
                    </span>
                  </div>
                  <h3 className="font-bold text-sm mt-1">{wo.item}</h3>
                </div>

                <span
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${getStatusBadgeClass(
                    wo.status
                  )}`}
                >
                  {wo.status}
                </span>
              </div>

              {wo.desc && (
                <p className={`text-xs leading-relaxed ${isDark ? "text-slate-300" : "text-slate-600"}`}>
                  {wo.desc}
                </p>
              )}

              {wo.photos && wo.photos.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {wo.photos.map((src, idx) => (
                    <a
                      key={idx}
                      href={src}
                      target="_blank"
                      rel="noreferrer"
                      className="block w-14 h-14 rounded-lg overflow-hidden border border-slate-500/30"
                    >
                      <img src={src} alt={`مرفق ${idx + 1}`} className="w-full h-full object-cover" />
                    </a>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-slate-500/15">
                <div className="flex items-center gap-2">
                  {wo.syncStatus === "synced" ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      تمت المزامنة
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-400">
                      <Clock className="w-3.5 h-3.5" />
                      بانتظار المزامنة
                    </span>
                  )}
                </div>

                <span className="font-semibold text-emerald-400">
                  الوفر: {wo.savings.toLocaleString("en-US")} ج.م
                </span>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onEdit(wo)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-sky-500/15 text-sky-400 border border-sky-500/30 hover:bg-sky-500/25 transition"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>تحديث / إغلاق</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCopyWhatsApp(wo)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 transition"
                >
                  <MessageSquareShare className="w-3.5 h-3.5" />
                  <span>نسخ تقرير واتساب</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteOrder(wo)}
                  aria-label={`حذف ${wo.woNumber || wo.item}`}
                  className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl text-xs font-medium bg-rose-500/15 text-rose-400 border border-rose-500/30 hover:bg-rose-500/25 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>حذف</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
