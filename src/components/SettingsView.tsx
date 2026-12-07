import React, { useEffect, useState } from "react";
import { CloudDownload, UploadCloud, Link2, Plus, Trash2, Edit3, Check, X } from "lucide-react";
import {
  db,
  getSetting,
  setSetting,
  DEFAULT_WEB_APP_URL,
  type Department
} from "../db/database";
import {
  pullFromSheet,
  syncPendingOrders,
  testConnection
} from "../services/googleSheetsSync";

interface SettingsViewProps {
  departments: Department[];
  onNotify: (msg: string) => void;
  theme: "dark" | "light";
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  departments,
  onNotify,
  theme
}) => {
  const isDark = theme === "dark";
  const [webAppUrl, setWebAppUrl] = useState(DEFAULT_WEB_APP_URL);
  const [newDept, setNewDept] = useState("");
  const [editingDeptId, setEditingDeptId] = useState<number | null>(null);
  const [editingDeptName, setEditingDeptName] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const savedLocal =
      typeof localStorage !== "undefined"
        ? localStorage.getItem("cure_web_app_url")
        : null;
    if (savedLocal && savedLocal.trim()) {
      setWebAppUrl(savedLocal.trim());
    } else {
      getSetting("webAppUrl").then((val) => {
        setWebAppUrl((val && val.trim()) || DEFAULT_WEB_APP_URL);
      });
    }
  }, []);

  const persistUrl = async (url: string) => {
    const clean = url.trim();
    if (typeof localStorage !== "undefined") {
      localStorage.setItem("cure_web_app_url", clean);
    }
    await setSetting("webAppUrl", clean);
    return clean;
  };

  const handleSaveAndTest = async () => {
    setBusy(true);
    setStatusMessage(null);
    try {
      const clean = await persistUrl(webAppUrl);
      const res = await testConnection(clean);
      setStatusMessage({ ok: res.ok, text: res.message });
      onNotify(res.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePull = async () => {
    setBusy(true);
    setStatusMessage(null);
    try {
      const clean = await persistUrl(webAppUrl);
      const res = await pullFromSheet(clean);
      setStatusMessage({ ok: res.ok, text: res.message });
      onNotify(res.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePushPending = async () => {
    setBusy(true);
    setStatusMessage(null);
    try {
      const clean = await persistUrl(webAppUrl);
      const res = await syncPendingOrders(clean);
      setStatusMessage({ ok: res.ok, text: res.message });
      onNotify(res.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddDept = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newDept.trim();
    if (!name) return;
    try {
      await db.departments.add({ name });
      setNewDept("");
      onNotify(`تمت إضافة قسم "${name}"`);
    } catch {
      onNotify("هذا القسم موجود بالفعل.");
    }
  };

  const handleDeleteDept = async (id?: number) => {
    if (id === undefined) return;
    await db.departments.delete(id);
    onNotify("تم حذف القسم.");
  };

  const handleSaveDeptEdit = async (id?: number) => {
    if (id === undefined) return;
    const trimmed = editingDeptName.trim();
    if (!trimmed) return;
    try {
      await db.departments.update(id, { name: trimmed });
      setEditingDeptId(null);
      setEditingDeptName("");
      onNotify("تم تعديل اسم القسم.");
    } catch {
      onNotify("هذا الاسم موجود بالفعل.");
    }
  };

  const cardClass = isDark
    ? "bg-[#0D0F14] border-[#1F2430] text-white"
    : "bg-white border-slate-200 text-slate-900";

  const inputClass = isDark
    ? "w-full rounded-xl bg-[#141821] border border-[#1F2430] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
    : "w-full rounded-xl bg-slate-50 border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-emerald-600";

  return (
    <div className="space-y-4">
      <div className={`rounded-2xl border p-4 sm:p-6 space-y-4 ${cardClass}`}>
        <h2 className="text-base font-bold">ربط ومزامنة Google Sheets</h2>
        <div>
          <label className="block text-xs font-medium mb-1 text-slate-400">
            رابط Google Apps Script Web App URL
          </label>
          <input
            type="url"
            dir="ltr"
            value={webAppUrl}
            onChange={(e) => setWebAppUrl(e.target.value)}
            placeholder="https://script.google.com/macros/s/.../exec"
            className={inputClass}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleSaveAndTest}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white transition disabled:opacity-50"
          >
            <Link2 className="w-4 h-4" />
            <span>حفظ واختبار الاتصال</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handlePull}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition disabled:opacity-50"
          >
            <CloudDownload className="w-4 h-4" />
            <span>سحب البيانات من الشيت الآن</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handlePushPending}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white transition disabled:opacity-50"
          >
            <UploadCloud className="w-4 h-4" />
            <span>مزامنة البلاغات المعلقة</span>
          </button>
        </div>

        {statusMessage && (
          <div
            className={`rounded-xl px-4 py-3 text-xs sm:text-sm font-medium border ${
              statusMessage.ok
                ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"
                : "bg-rose-500/15 border-rose-500/30 text-rose-400"
            }`}
          >
            {statusMessage.text}
          </div>
        )}
      </div>

      <div className={`rounded-2xl border p-4 sm:p-6 space-y-4 ${cardClass}`}>
        <h2 className="text-base font-bold">إدارة أقسام المستشفى</h2>

        <form onSubmit={handleAddDept} className="flex gap-2">
          <input
            type="text"
            value={newDept}
            onChange={(e) => setNewDept(e.target.value)}
            placeholder="اسم القسم الجديد..."
            className={inputClass}
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white whitespace-nowrap transition"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة</span>
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {departments.map((d) => (
            <div
              key={d.id ?? d.name}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs ${
                isDark
                  ? "bg-[#141821] border-[#1F2430] text-slate-200"
                  : "bg-slate-50 border-slate-200 text-slate-800"
              }`}
            >
              {editingDeptId === d.id ? (
                <>
                  <input
                    type="text"
                    value={editingDeptName}
                    onChange={(e) => setEditingDeptName(e.target.value)}
                    className="w-28 bg-transparent border-b border-emerald-500 focus:outline-none text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveDeptEdit(d.id)}
                    aria-label="حفظ تعديل القسم"
                    className="text-emerald-400 hover:text-emerald-300"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingDeptId(null)}
                    aria-label="إلغاء تعديل القسم"
                    className="text-slate-400 hover:text-slate-300"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <>
                  <span>{d.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingDeptId(d.id ?? null);
                      setEditingDeptName(d.name);
                    }}
                    aria-label={`تعديل ${d.name}`}
                    className="text-sky-400 hover:text-sky-300"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteDept(d.id)}
                    aria-label={`حذف ${d.name}`}
                    className="text-rose-400 hover:text-rose-300"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
