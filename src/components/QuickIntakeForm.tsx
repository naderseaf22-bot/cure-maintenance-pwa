import React, { useEffect, useState } from "react";
import { ClipboardPaste, Save, XCircle, Sparkles, ImagePlus, Trash2 } from "lucide-react";
import {
  db,
  calculateSavings,
  type Department,
  type ExecutionMethod,
  type PhotoDocOption,
  type TimeUnit,
  type WorkOrder,
  type WorkOrderStatus,
  type WorkOrderType
} from "../db/database";
import { pushSingleOrder } from "../services/googleSheetsSync";

interface QuickIntakeFormProps {
  departments: Department[];
  editingOrder: WorkOrder | null;
  onCancelEdit: () => void;
  onSaved: (message: string) => void;
  theme: "dark" | "light";
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

export const QuickIntakeForm: React.FC<QuickIntakeFormProps> = ({
  departments,
  editingOrder,
  onCancelEdit,
  onSaved,
  theme
}) => {
  const isDark = theme === "dark";

  const [date, setDate] = useState(todayISO());
  const [dept, setDept] = useState(departments[0]?.name || "الطوارئ");
  const [type, setType] = useState<WorkOrderType>("غير طبي");
  const [status, setStatus] = useState<WorkOrderStatus>("مفتوح");
  const [item, setItem] = useState("");
  const [desc, setDesc] = useState("");
  const [method, setMethod] = useState<ExecutionMethod>("إصلاح داخلي (فريق الصيانة)");
  const [responseTime, setResponseTime] = useState<number>(0);
  const [responseTimeUnit, setResponseTimeUnit] = useState<TimeUnit>("دقيقة");
  const [repairHours, setRepairHours] = useState<number>(0);
  const [repairTimeUnit, setRepairTimeUnit] = useState<TimeUnit>("ساعة");
  const [spareCost, setSpareCost] = useState<number>(0);
  const [externalLaborCost, setExternalLaborCost] = useState<number>(0);
  const [externalCost, setExternalCost] = useState<number>(0);
  const [photoDoc, setPhotoDoc] = useState<PhotoDocOption>("صورة قبل الإصلاح");
  const [photos, setPhotos] = useState<string[]>([]);
  const [receiver, setReceiver] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editingOrder) {
      setDate(editingOrder.date || todayISO());
      setDept(editingOrder.dept || departments[0]?.name || "");
      setType(editingOrder.type || "غير طبي");
      setStatus(editingOrder.status || "مفتوح");
      setItem(editingOrder.item || "");
      setDesc(editingOrder.desc || "");
      setMethod(editingOrder.method || "إصلاح داخلي (فريق الصيانة)");
      setResponseTime(editingOrder.responseTime || 0);
      setResponseTimeUnit(editingOrder.responseTimeUnit || "دقيقة");
      setRepairHours(editingOrder.repairHours || 0);
      setRepairTimeUnit(editingOrder.repairTimeUnit || "ساعة");
      setSpareCost(editingOrder.spareCost || 0);
      setExternalLaborCost(editingOrder.externalLaborCost || 0);
      setExternalCost(editingOrder.externalCost || 0);
      setPhotoDoc(editingOrder.photoDoc || "غير مطلوب");
      setPhotos(editingOrder.photos || []);
      setReceiver(editingOrder.receiver || "");
    } else {
      setDate(todayISO());
      setDept((prev) => prev || departments[0]?.name || "");
      setType("غير طبي");
      setStatus("مفتوح");
      setItem("");
      setDesc("");
      setMethod("إصلاح داخلي (فريق الصيانة)");
      setResponseTime(0);
      setResponseTimeUnit("دقيقة");
      setRepairHours(0);
      setRepairTimeUnit("ساعة");
      setSpareCost(0);
      setExternalLaborCost(0);
      setExternalCost(0);
      setPhotoDoc("صورة قبل الإصلاح");
      setPhotos([]);
      setReceiver("");
    }
  }, [editingOrder, departments]);

  const liveSavings = calculateSavings(externalCost, spareCost, externalLaborCost);

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setDesc((prev) => (prev ? `${prev}\n${text}` : text));
      }
    } catch {
      onSaved("تعذر الوصول إلى الحافظة تلقائياً، يمكنك اللصق يدوياً.");
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      const uploaded = await Promise.all(Array.from(files).map(readFileAsDataURL));
      setPhotos((prev) => [...prev, ...uploaded.filter(Boolean)]);
    } catch {
      onSaved("تعذر قراءة بعض الصور.");
    }
    e.target.value = "";
  };

  const handleRemovePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dept.trim() || !item.trim()) {
      onSaved("يرجى تحديد القسم واسم الجهاز أو البند.");
      return;
    }

    setSaving(true);
    try {
      const recordData: Omit<WorkOrder, "id"> = {
        rowIndex: editingOrder?.rowIndex,
        woNumber: editingOrder?.woNumber,
        date,
        dept: dept.trim(),
        type,
        item: item.trim(),
        desc: desc.trim(),
        responseTime: Number(responseTime) || 0,
        responseTimeUnit,
        repairHours: Number(repairHours) || 0,
        repairTimeUnit,
        method,
        spareCost: Number(spareCost) || 0,
        externalLaborCost: Number(externalLaborCost) || 0,
        externalCost: Number(externalCost) || 0,
        savings: liveSavings,
        status,
        photoDoc,
        photos,
        receiver: receiver.trim(),
        syncStatus: "pending",
        updatedAt: Date.now()
      };

      let savedId: number;
      if (editingOrder?.id !== undefined) {
        await db.workOrders.update(editingOrder.id, recordData);
        savedId = editingOrder.id;
      } else {
        savedId = await db.workOrders.add(recordData);
      }

      const savedOrder = await db.workOrders.get(savedId);
      if (savedOrder) {
        pushSingleOrder(savedOrder).catch(() => {});
      }

      onSaved(
        editingOrder
          ? "تم تحديث البلاغ محلياً وجارٍ المزامنة مع الشيت."
          : "تم حفظ البلاغ محلياً وجارٍ المزامنة مع الشيت."
      );

      if (editingOrder) {
        onCancelEdit();
      } else {
        setItem("");
        setDesc("");
        setResponseTime(0);
        setRepairHours(0);
        setSpareCost(0);
        setExternalLaborCost(0);
        setExternalCost(0);
        setPhotos([]);
        setReceiver("");
      }
    } finally {
      setSaving(false);
    }
  };

  const cardClass = isDark
    ? "bg-[#0D0F14] border-[#1F2430] text-white"
    : "bg-white border-slate-200 text-slate-900";

  const inputClass = isDark
    ? "w-full rounded-xl bg-[#141821] border border-[#1F2430] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
    : "w-full rounded-xl bg-slate-50 border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-emerald-600";

  const labelClass = `block text-xs font-medium mb-1 ${
    isDark ? "text-slate-300" : "text-slate-700"
  }`;

  return (
    <form onSubmit={handleSubmit} className={`rounded-2xl border p-4 sm:p-6 space-y-4 ${cardClass}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-bold">
            {editingOrder
              ? `تعديل / إغلاق البلاغ ${editingOrder.woNumber || ""}`
              : "تسجيل بلاغ صيانة جديد"}
          </h2>
          <p className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
            يحفظ محلياً فوراً ويعمل بدون إنترنت مع مزامنة تلقائية عند توفر الشبكة
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePasteClipboard}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 transition"
          >
            <ClipboardPaste className="w-4 h-4" />
            <span>📋 لصق من الحافظة</span>
          </button>
          {editingOrder && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium bg-rose-500/15 text-rose-400 border border-rose-500/30 hover:bg-rose-500/25 transition"
            >
              <XCircle className="w-4 h-4" />
              <span>إلغاء</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className={labelClass}>التاريخ</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={inputClass}
            required
          />
        </div>

        <div>
          <label className={labelClass}>القسم</label>
          <select value={dept} onChange={(e) => setDept(e.target.value)} className={inputClass} required>
            {departments.map((d) => (
              <option key={d.id ?? d.name} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelClass}>النوع</label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as WorkOrderType)}
            className={inputClass}
          >
            <option value="طبي">طبي</option>
            <option value="غير طبي">غير طبي</option>
          </select>
        </div>

        <div>
          <label className={labelClass}>حالة الأمر</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as WorkOrderStatus)}
            className={inputClass}
          >
            <option value="مفتوح">مفتوح</option>
            <option value="جارٍ الإصلاح">جارٍ الإصلاح</option>
            <option value="بانتظار قطع غيار/مشتريات">بانتظار قطع غيار/مشتريات</option>
            <option value="تم الإغلاق">تم الإغلاق</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>اسم الجهاز أو البند *</label>
          <input
            type="text"
            value={item}
            onChange={(e) => setItem(e.target.value)}
            placeholder="مثال: جهاز مونيتور / تكييف / سباكة"
            className={inputClass}
            required
          />
        </div>

        <div>
          <label className={labelClass}>طريقة التنفيذ</label>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as ExecutionMethod)}
            className={inputClass}
          >
            <option value="إصلاح داخلي (فريق الصيانة)">إصلاح داخلي (فريق الصيانة)</option>
            <option value="صيانة خارجية (وكيل/مقاول)">صيانة خارجية (وكيل/مقاول)</option>
            <option value="استبدال">استبدال</option>
          </select>
        </div>
      </div>

      <div>
        <label className={labelClass}>وصف العطل أو المطلوب</label>
        <textarea
          rows={3}
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="تفاصيل العطل أو رسالة الواتساب..."
          className={inputClass}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>وقت الاستجابة</label>
          <div className="flex gap-2">
            <input
              type="number"
              min={0}
              value={responseTime}
              onChange={(e) => setResponseTime(Number(e.target.value))}
              className={inputClass}
            />
            <select
              aria-label="وحدة وقت الاستجابة"
              value={responseTimeUnit}
              onChange={(e) => setResponseTimeUnit(e.target.value as TimeUnit)}
              className={`${inputClass} w-28`}
            >
              <option value="دقيقة">دقيقة</option>
              <option value="ساعة">ساعة</option>
              <option value="يوم">يوم</option>
            </select>
          </div>
        </div>

        <div>
          <label className={labelClass}>زمن الإصلاح</label>
          <div className="flex gap-2">
            <input
              type="number"
              min={0}
              step="0.5"
              value={repairHours}
              onChange={(e) => setRepairHours(Number(e.target.value))}
              className={inputClass}
            />
            <select
              aria-label="وحدة زمن الإصلاح"
              value={repairTimeUnit}
              onChange={(e) => setRepairTimeUnit(e.target.value as TimeUnit)}
              className={`${inputClass} w-28`}
            >
              <option value="دقيقة">دقيقة</option>
              <option value="ساعة">ساعة</option>
              <option value="يوم">يوم</option>
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className={labelClass}>تكلفة قطع الغيار (ج.م)</label>
          <input
            type="number"
            min={0}
            value={spareCost}
            onChange={(e) => setSpareCost(Number(e.target.value))}
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass}>تكلفة المصنعية الخارجية (ج.م)</label>
          <input
            type="number"
            min={0}
            value={externalLaborCost}
            onChange={(e) => setExternalLaborCost(Number(e.target.value))}
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass}>التكلفة التقديرية بالخارج (ج.م)</label>
          <input
            type="number"
            min={0}
            value={externalCost}
            onChange={(e) => setExternalCost(Number(e.target.value))}
            className={inputClass}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 bg-emerald-500/10 border border-emerald-500/25">
        <div className="flex items-center gap-2 text-emerald-400 text-sm font-semibold">
          <Sparkles className="w-4 h-4" />
          <span>صافي الوفر المحقق (ج.م):</span>
        </div>
        <span className="text-lg font-bold text-emerald-400">
          {liveSavings.toLocaleString("en-US")} ج.م
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>توثيق الصور</label>
          <select
            value={photoDoc}
            onChange={(e) => setPhotoDoc(e.target.value as PhotoDocOption)}
            className={inputClass}
          >
            <option value="صورة قبل الإصلاح">صورة قبل الإصلاح</option>
            <option value="تم الإرسال على الجروب">تم الإرسال على الجروب</option>
            <option value="غير مطلوب">غير مطلوب</option>
          </select>
        </div>

        <div>
          <label className={labelClass}>اسم مستلم القسم</label>
          <input
            type="text"
            value={receiver}
            onChange={(e) => setReceiver(e.target.value)}
            placeholder="اسم الموظف المستلم"
            className={inputClass}
          />
        </div>
      </div>

      <div className="space-y-2">
        <label className={labelClass}>رفع وحفظ الصور (تُحفظ محلياً للرجوع إليها في أي وقت)</label>
        <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium bg-sky-500/15 text-sky-400 border border-sky-500/30 hover:bg-sky-500/25 cursor-pointer transition">
          <ImagePlus className="w-4 h-4" />
          <span>إرفاق صور</span>
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={handlePhotoUpload}
            className="hidden"
          />
        </label>

        {photos.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-2">
            {photos.map((src, idx) => (
              <div key={idx} className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-500/30">
                <img src={src} alt={`صورة ${idx + 1}`} className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => handleRemovePhoto(idx)}
                  aria-label={`حذف صورة ${idx + 1}`}
                  className="absolute top-1 left-1 p-1 rounded-full bg-black/70 text-rose-400 hover:bg-black"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="pt-2">
        <button
          type="submit"
          disabled={saving}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? "جارٍ الحفظ..." : editingOrder ? "حفظ التعديلات" : "حفظ البلاغ"}</span>
        </button>
      </div>
    </form>
  );
};
