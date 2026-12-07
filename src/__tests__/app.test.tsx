import "fake-indexeddb/auto";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import {
  db,
  ensureInitialData,
  calculateSavings,
  DEFAULT_DEPARTMENTS
} from "../db/database";
import { pullFromSheet } from "../services/googleSheetsSync";
import { App } from "../App";

describe("Cure Hospital Maintenance PWA", () => {
  beforeEach(async () => {
    await db.workOrders.clear();
    await db.departments.clear();
    await db.settings.clear();
    await ensureInitialData();
  });

  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    await db.workOrders.clear();
    await db.departments.clear();
    await db.settings.clear();
  });

  it("initializes Dexie with zero dummy work orders and the exact 10 default departments", async () => {
    const workOrderCount = await db.workOrders.count();
    const departments = await db.departments.toArray();

    expect(workOrderCount).toBe(0);
    expect(departments.map((d) => d.name)).toEqual(DEFAULT_DEPARTMENTS);
    expect(departments).toHaveLength(10);
  });

  it("calculates savings accurately, queues as pending, and preserves rowIndex on updates", async () => {
    expect(calculateSavings(1500, 350)).toBe(1150);
    expect(calculateSavings(0, 200)).toBe(0);

    const id = await db.workOrders.add({
      rowIndex: 7,
      woNumber: "WO-003",
      date: "2026-12-07",
      dept: "الطوارئ",
      type: "طبي",
      item: "جهاز صدمات",
      desc: "فحص البطارية",
      responseTime: 10,
      repairHours: 1,
      method: "إصلاح داخلي (فريق الصيانة)",
      spareCost: 350,
      externalCost: 1500,
      savings: calculateSavings(1500, 350),
      status: "مفتوح",
      photoDoc: "صورة قبل الإصلاح",
      receiver: "د. أحمد",
      syncStatus: "pending",
      updatedAt: Date.now()
    });

    const created = await db.workOrders.get(id);
    expect(created?.syncStatus).toBe("pending");
    expect(created?.savings).toBe(1150);
    expect(created?.rowIndex).toBe(7);

    await db.workOrders.update(id, {
      status: "تم الإغلاق",
      syncStatus: "pending"
    });

    const updated = await db.workOrders.get(id);
    expect(updated?.status).toBe("تم الإغلاق");
    expect(updated?.rowIndex).toBe(7);
  });

  it("pulls records from mocked doGet response and upserts by rowIndex without duplicates", async () => {
    const mockPayload = {
      status: "success",
      records: [
        {
          rowIndex: 5,
          woNumber: "WO-001",
          date: "2026-12-01",
          dept: "الرعاية",
          type: "طبي",
          item: "جهاز تنفس صناعي",
          desc: "صيانة دورية",
          responseTime: 15,
          repairHours: 2,
          method: "إصلاح داخلي (فريق الصيانة)",
          spareCost: 200,
          externalCost: 1200,
          savings: 1000,
          status: "تم الإغلاق",
          photoDoc: "تم الإرسال على الجروب",
          receiver: "أ. سارة"
        }
      ]
    };

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockPayload
      })
    );

    const firstPull = await pullFromSheet("https://example.com/exec");
    expect(firstPull.ok).toBe(true);
    expect(await db.workOrders.count()).toBe(1);

    // Pull again with updated status for same rowIndex
    mockPayload.records[0].desc = "صيانة دورية محدثة";
    const secondPull = await pullFromSheet("https://example.com/exec");
    expect(secondPull.ok).toBe(true);
    expect(await db.workOrders.count()).toBe(1);

    const record = await db.workOrders.where("rowIndex").equals(5).first();
    expect(record?.desc).toBe("صيانة دورية محدثة");
    expect(record?.syncStatus).toBe("synced");
  });

  it("renders in Arabic RTL and switches between Dark and Light themes", async () => {
    const { container } = render(<App />);

    expect(
      screen.getByText("نظام إدارة ومتابعة صيانة مستشفى كيور")
    ).toBeInTheDocument();

    const rootDiv = container.firstChild as HTMLElement;
    expect(rootDiv).toHaveAttribute("dir", "rtl");
    expect(rootDiv.className).toContain("bg-black");

    const toggleBtn = screen.getByLabelText("تبديل المظهر");
    fireEvent.click(toggleBtn);

    await waitFor(() => {
      expect(rootDiv.className).toContain("bg-[#F8FAFC]");
    });
  });
});
