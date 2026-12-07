import Dexie, { type Table } from "dexie";

export type WorkOrderType = "طبي" | "غير طبي";

export type WorkOrderStatus =
  | "مفتوح"
  | "جارٍ الإصلاح"
  | "بانتظار قطع غيار/مشتريات"
  | "تم الإغلاق";

export type ExecutionMethod =
  | "إصلاح داخلي (فريق الصيانة)"
  | "صيانة خارجية (وكيل/مقاول)"
  | "استبدال";

export type PhotoDocOption =
  | "صورة قبل الإصلاح"
  | "تم الإرسال على الجروب"
  | "غير مطلوب";

export type TimeUnit = "دقيقة" | "ساعة" | "يوم";

export type SyncStatus = "pending" | "synced";

export interface WorkOrder {
  id?: number;
  rowIndex?: number;
  woNumber?: string;
  date: string;
  dept: string;
  type: WorkOrderType;
  item: string;
  desc: string;
  responseTime: number;
  responseTimeUnit?: TimeUnit;
  repairHours: number;
  repairTimeUnit?: TimeUnit;
  method: ExecutionMethod;
  spareCost: number;
  externalLaborCost?: number;
  externalCost: number;
  savings: number;
  status: WorkOrderStatus;
  photoDoc: PhotoDocOption;
  photos?: string[];
  receiver: string;
  syncStatus: SyncStatus;
  updatedAt: number;
}

export interface Department {
  id?: number;
  name: string;
}

export interface AppSetting {
  key: string;
  value: string;
}

export const DEFAULT_DEPARTMENTS: string[] = [
  "الطوارئ",
  "الرعاية",
  "العمليات",
  "الدخلي",
  "عيادة 1",
  "عيادة 2",
  "عيادة 3+ وحدة الإنبدي",
  "عيادة 4",
  "الاستقبال والممرات",
  "الخدمات والمبنى"
];

export function calculateSavings(
  externalCost: number,
  spareCost: number,
  externalLaborCost = 0
): number {
  const ext = Number(externalCost) || 0;
  const spare = Number(spareCost) || 0;
  const labor = Number(externalLaborCost) || 0;
  return ext > 0 ? ext - (spare + labor) : 0;
}

export function toMinutes(value: number, unit: TimeUnit = "دقيقة"): number {
  const v = Number(value) || 0;
  if (unit === "ساعة") return v * 60;
  if (unit === "يوم") return v * 1440;
  return v;
}

export class CureMaintenanceDB extends Dexie {
  workOrders!: Table<WorkOrder, number>;
  departments!: Table<Department, number>;
  settings!: Table<AppSetting, string>;

  constructor() {
    super("CureMaintenanceDB");
    this.version(1).stores({
      workOrders: "++id, rowIndex, woNumber, date, dept, status, syncStatus",
      departments: "++id, &name",
      settings: "&key"
    });
  }
}

export const db = new CureMaintenanceDB();

export const DEFAULT_WEB_APP_URL =
  "https://script.google.com/macros/s/AKfycbxG6ySGNg1hNw3fjQleIoUmKLGnQjYnzeXRImprGFxKBuXdYRy_yhK_Lc5DJINnNJ8gtg/exec";

export async function ensureInitialData(): Promise<void> {
  const deptCount = await db.departments.count();
  if (deptCount === 0) {
    await db.departments.bulkAdd(
      DEFAULT_DEPARTMENTS.map((name) => ({ name }))
    );
  }

  const themeSetting = await db.settings.get("theme");
  if (!themeSetting) {
    await db.settings.put({ key: "theme", value: "dark" });
  }

  const urlSetting = await db.settings.get("webAppUrl");
  if (!urlSetting || !urlSetting.value) {
    await db.settings.put({ key: "webAppUrl", value: DEFAULT_WEB_APP_URL });
  }
}

export async function getSetting(key: string): Promise<string> {
  const row = await db.settings.get(key);
  return row?.value ?? "";
}

export async function setSetting(key: string, value: string): Promise<void> {
  await db.settings.put({ key, value });
}
