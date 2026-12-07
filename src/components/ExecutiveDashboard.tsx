import React, { useMemo } from "react";
import { toMinutes, type WorkOrder } from "../db/database";

interface ExecutiveDashboardProps {
  workOrders: WorkOrder[];
  theme: "dark" | "light";
}

export const ExecutiveDashboard: React.FC<ExecutiveDashboardProps> = ({
  workOrders,
  theme
}) => {
  const isDark = theme === "dark";

  const stats = useMemo(() => {
    const total = workOrders.length;
    const open = workOrders.filter((w) => w.status === "مفتوح").length;
    const closed = workOrders.filter((w) => w.status === "تم الإغلاق").length;
    const completionRate = total > 0 ? Math.round((closed / total) * 100) : 0;
    const avgResponse =
      total > 0
        ? Math.round(
            workOrders.reduce(
              (acc, w) => acc + toMinutes(w.responseTime, w.responseTimeUnit),
              0
            ) / total
          )
        : 0;
    const totalSavings = workOrders.reduce(
      (acc, w) => acc + (Number(w.savings) || 0),
      0
    );
    const internalCount = workOrders.filter((w) =>
      w.method.includes("إصلاح داخلي")
    ).length;

    const deptMap = new Map<
      string,
      { dept: string; closed: number; open: number; savings: number }
    >();
    for (const wo of workOrders) {
      const key = wo.dept || "غير محدد";
      const cur = deptMap.get(key) || { dept: key, closed: 0, open: 0, savings: 0 };
      if (wo.status === "تم الإغلاق") cur.closed += 1;
      else cur.open += 1;
      cur.savings += Number(wo.savings) || 0;
      deptMap.set(key, cur);
    }

    return {
      total,
      open,
      closed,
      completionRate,
      avgResponse,
      totalSavings,
      internalCount,
      byDept: Array.from(deptMap.values())
    };
  }, [workOrders]);

  const cardClass = isDark
    ? "bg-[#0D0F14] border-[#1F2430] text-white"
    : "bg-white border-slate-200 text-slate-900";

  const kpis = [
    { label: "إجمالي البلاغات", value: stats.total.toLocaleString("en-US") },
    { label: "بلاغات مفتوحة", value: stats.open.toLocaleString("en-US") },
    { label: "المغلقة", value: stats.closed.toLocaleString("en-US") },
    { label: "نسبة الإنجاز %", value: `${stats.completionRate}%` },
    { label: "متوسط زمن الاستجابة (دقيقة)", value: stats.avgResponse.toLocaleString("en-US") },
    {
      label: "إجمالي الوفورات المالية (ج.م)",
      value: `${stats.totalSavings.toLocaleString("en-US")} ج.م`
    },
    { label: "المنفذ داخلياً", value: stats.internalCount.toLocaleString("en-US") }
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {kpis.map((kpi) => (
          <div key={kpi.label} className={`rounded-2xl border p-4 ${cardClass}`}>
            <div className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
              {kpi.label}
            </div>
            <div className="text-xl sm:text-2xl font-bold mt-1 text-emerald-400">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      <div className={`rounded-2xl border p-4 overflow-x-auto ${cardClass}`}>
        <h3 className="font-bold text-sm mb-3">توزيع البلاغات والوفورات حسب القسم</h3>
        {stats.byDept.length === 0 ? (
          <p className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
            لا توجد بيانات أقسام بعد.
          </p>
        ) : (
          <table className="w-full text-xs sm:text-sm text-right">
            <thead>
              <tr className="border-b border-slate-500/20 text-slate-400">
                <th className="py-2 px-2">القسم</th>
                <th className="py-2 px-2">مغلق</th>
                <th className="py-2 px-2">مفتوح / قيد التنفيذ</th>
                <th className="py-2 px-2">إجمالي الوفورات (ج.م)</th>
              </tr>
            </thead>
            <tbody>
              {stats.byDept.map((row) => (
                <tr key={row.dept} className="border-b border-slate-500/10">
                  <td className="py-2.5 px-2 font-medium">{row.dept}</td>
                  <td className="py-2.5 px-2 text-emerald-400 font-semibold">{row.closed}</td>
                  <td className="py-2.5 px-2 text-amber-400 font-semibold">{row.open}</td>
                  <td className="py-2.5 px-2 font-semibold">
                    {row.savings.toLocaleString("en-US")} ج.م
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
