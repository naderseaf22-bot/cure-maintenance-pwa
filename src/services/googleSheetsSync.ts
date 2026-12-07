import {
  db,
  getSetting,
  calculateSavings,
  DEFAULT_WEB_APP_URL,
  type WorkOrder,
  type WorkOrderType,
  type WorkOrderStatus,
  type ExecutionMethod,
  type PhotoDocOption
} from "../db/database";

export interface SheetRecord {
  rowIndex: number;
  woNumber: string;
  date: string;
  dept: string;
  type: string;
  item: string;
  desc: string;
  responseTime: number;
  repairHours: number;
  method: string;
  spareCost: number;
  externalCost: number;
  savings: number;
  status: string;
  photoDoc: string;
  receiver: string;
}

export interface PullResult {
  ok: boolean;
  count: number;
  message: string;
}

export interface PushResult {
  ok: boolean;
  syncedCount: number;
  failedCount: number;
  message: string;
}

async function resolveUrl(explicitUrl?: string): Promise<string> {
  if (explicitUrl && explicitUrl.trim()) return explicitUrl.trim();
  const fromStorage =
    typeof localStorage !== "undefined"
      ? localStorage.getItem("cure_web_app_url") || ""
      : "";
  if (fromStorage.trim()) return fromStorage.trim();
  const fromDb = await getSetting("webAppUrl");
  return (fromDb || DEFAULT_WEB_APP_URL).trim();
}

function buildActionUrl(baseUrl: string, action: string): string {
  const sep = baseUrl.includes("?") ? "&" : "?";
  return `${baseUrl}${sep}action=${encodeURIComponent(action)}`;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = 12000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      redirect: "follow",
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
  }
}

function formatFetchError(err: unknown, fallback: string): string {
  if (err instanceof Error) {
    if (err.name === "AbortError") {
      return "انتهت مهلة الاتصال (12 ثانية)، يرجى التحقق من الإنترنت أو صحة الرابط.";
    }
    return `${fallback}: ${err.message}`;
  }
  return fallback;
}

function normalizeSheetStatus(raw: string): WorkOrderStatus {
  const s = (raw || "").trim();
  if (!s || s === "مفتوح") return "مفتوح";
  if (s === "تم الاغلاق" || s === "تم الإغلاق") return "تم الإغلاق";
  if (s === "جارٍ الإصلاح") return "جارٍ الإصلاح";
  if (s.includes("بانتظار")) return "بانتظار قطع غيار/مشتريات";
  return "مفتوح";
}

export async function testConnection(webAppUrl: string): Promise<PullResult> {
  const url = webAppUrl.trim();
  if (!url) {
    return { ok: false, count: 0, message: "يرجى إدخال رابط Google Apps Script أولاً" };
  }

  try {
    const res = await fetchWithTimeout(buildActionUrl(url, "ping"), {
      method: "GET"
    });
    const rawText = await res.text();
    if (!res.ok) {
      return { ok: false, count: 0, message: `HTTP ${res.status}: ${rawText || res.statusText}` };
    }
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(rawText);
    } catch {
      return { ok: false, count: 0, message: `استجابة غير صالحة من الخادم: ${rawText.slice(0, 200)}` };
    }

    const hasRecords = Array.isArray(data.records);
    if (data.status !== "success" && !hasRecords) {
      return {
        ok: false,
        count: 0,
        message: String(data.message || rawText || "استجابة غير صالحة من الخادم")
      };
    }
    return {
      ok: true,
      count: hasRecords ? (data.records as unknown[]).length : 0,
      message: hasRecords
        ? `تم الاتصال بالخادم بنجاح! عدد السجلات: ${(data.records as unknown[]).length}`
        : "تم الاتصال بالخادم بنجاح!"
    };
  } catch (err) {
    return {
      ok: false,
      count: 0,
      message: formatFetchError(err, "تعذر الاتصال بالخادم")
    };
  }
}

export async function pullFromSheet(explicitUrl?: string): Promise<PullResult> {
  const url = await resolveUrl(explicitUrl);
  if (!url) {
    return { ok: false, count: 0, message: "رابط Google Apps Script غير مضبوط" };
  }

  try {
    const res = await fetchWithTimeout(buildActionUrl(url, "getAll"), {
      method: "GET"
    });
    const rawText = await res.text();
    if (!res.ok) {
      return { ok: false, count: 0, message: `HTTP ${res.status}: ${rawText || res.statusText}` };
    }
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(rawText);
    } catch {
      return { ok: false, count: 0, message: `استجابة غير صالحة من الخادم: ${rawText.slice(0, 200)}` };
    }

    const hasRecords = Array.isArray(data.records);
    if (data.status !== "success" && !hasRecords) {
      return {
        ok: false,
        count: 0,
        message: String(data.message || rawText || "بيانات غير صالحة")
      };
    }

    const records: SheetRecord[] = hasRecords ? (data.records as SheetRecord[]) : [];
    let upserted = 0;

    await db.transaction("rw", db.workOrders, async () => {
      for (const rec of records) {
        const existing = await db.workOrders
          .where("rowIndex")
          .equals(rec.rowIndex)
          .first();

        const spareCost = Number(rec.spareCost) || 0;
        const externalCost = Number(rec.externalCost) || 0;
        const savings =
          rec.savings !== undefined && rec.savings !== null
            ? Number(rec.savings) || 0
            : calculateSavings(externalCost, spareCost);

        const mapped: Omit<WorkOrder, "id"> = {
          rowIndex: rec.rowIndex,
          woNumber: rec.woNumber || `WO-${String(rec.rowIndex - 4).padStart(3, "0")}`,
          date: rec.date || "",
          dept: rec.dept || "",
          type: (rec.type as WorkOrderType) || "غير طبي",
          item: rec.item || "",
          desc: rec.desc || "",
          responseTime: Number(rec.responseTime) || 0,
          repairHours: Number(rec.repairHours) || 0,
          method: (rec.method as ExecutionMethod) || "إصلاح داخلي (فريق الصيانة)",
          spareCost,
          externalCost,
          savings,
          status: normalizeSheetStatus(rec.status),
          photoDoc: (rec.photoDoc as PhotoDocOption) || "غير مطلوب",
          receiver: rec.receiver || "",
          syncStatus: "synced",
          updatedAt: Date.now()
        };

        if (existing?.id !== undefined) {
          // Do not overwrite local pending edits
          if (existing.syncStatus !== "pending") {
            await db.workOrders.update(existing.id, mapped);
            upserted++;
          }
        } else {
          await db.workOrders.add(mapped);
          upserted++;
        }
      }
    });

    return {
      ok: true,
      count: upserted,
      message: `تم سحب وتحديث ${upserted} سجل من الشيت بنجاح`
    };
  } catch (err) {
    return {
      ok: false,
      count: 0,
      message: formatFetchError(err, "تعذر سحب البيانات")
    };
  }
}

export async function pushSingleOrder(order: WorkOrder, explicitUrl?: string): Promise<boolean> {
  const url = await resolveUrl(explicitUrl);
  if (!url || order.id === undefined) {
    return false;
  }

  try {
    const action = order.rowIndex && order.rowIndex >= 5 ? "update" : "create";
    const payload = {
      action,
      rowIndex: order.rowIndex,
      date: order.date,
      dept: order.dept,
      type: order.type,
      item: order.item,
      desc: order.desc,
      responseTime: order.responseTime,
      repairHours: order.repairHours,
      method: order.method,
      spareCost: order.spareCost,
      externalCost: order.externalCost,
      status: order.status,
      photoDoc: order.photoDoc,
      receiver: order.receiver
    };

    const res = await fetchWithTimeout(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });

    if (!res.ok) return false;
    const data = await res.json();
    if (data.status !== "success") return false;

    await db.workOrders.update(order.id, {
      rowIndex: Number(data.rowIndex) || order.rowIndex,
      woNumber: data.woNumber || order.woNumber,
      syncStatus: "synced",
      updatedAt: Date.now()
    });

    return true;
  } catch {
    return false;
  }
}

export async function syncPendingOrders(explicitUrl?: string): Promise<PushResult> {
  const url = await resolveUrl(explicitUrl);
  if (!url) {
    return {
      ok: false,
      syncedCount: 0,
      failedCount: 0,
      message: "رابط Google Apps Script غير مضبوط"
    };
  }

  const pending = await db.workOrders
    .where("syncStatus")
    .equals("pending")
    .toArray();

  if (pending.length === 0) {
    return {
      ok: true,
      syncedCount: 0,
      failedCount: 0,
      message: "لا توجد بلاغات معلقة للمزامنة"
    };
  }

  let syncedCount = 0;
  let failedCount = 0;

  for (const order of pending) {
    const ok = await pushSingleOrder(order, url);
    if (ok) syncedCount++;
    else failedCount++;
  }

  return {
    ok: failedCount === 0,
    syncedCount,
    failedCount,
    message:
      failedCount === 0
        ? `تمت مزامنة ${syncedCount} بلاغ بنجاح`
        : `تمت مزامنة ${syncedCount} وفشل ${failedCount} (سيتم إعادة المحاولة عند توفر الاتصال)`
  };
}

export async function deleteOrderFromSheet(
  rowIndex: number,
  explicitUrl?: string
): Promise<boolean> {
  const url = await resolveUrl(explicitUrl);
  if (!url || rowIndex < 5) return false;

  try {
    const res = await fetchWithTimeout(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "delete", rowIndex })
    });
    if (!res.ok) return false;
    const data = await res.json();
    return data.status === "success";
  } catch {
    return false;
  }
}
