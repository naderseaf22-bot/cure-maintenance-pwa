const SHEET_NAME = "سجل أوامر الشغل والتوثيق";
const START_ROW = 5;

function doGet(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAME);
    if (!sheet) {
      return jsonResponse({ status: "error", message: "Sheet not found: " + SHEET_NAME });
    }

    const lastRow = sheet.getLastRow();
    if (lastRow < START_ROW) {
      return jsonResponse({ status: "success", records: [] });
    }

    const numRows = lastRow - START_ROW + 1;
    const values = sheet.getRange(START_ROW, 1, numRows, 15).getValues();
    const tz = ss.getSpreadsheetTimeZone() || "Africa/Cairo";
    const records = [];

    for (let i = 0; i < values.length; i++) {
      const row = values[i];
      const dept = row[2]; // Column C (القسم)
      if (dept === null || dept === undefined || String(dept).trim() === "") {
        continue;
      }

      const rawDate = row[1];
      let formattedDate = "";
      if (rawDate instanceof Date && !isNaN(rawDate.getTime())) {
        formattedDate = Utilities.formatDate(rawDate, tz, "yyyy-MM-dd");
      } else if (rawDate !== null && rawDate !== undefined) {
        formattedDate = String(rawDate).trim();
      }

      records.push({
        rowIndex: START_ROW + i,
        woNumber: String(row[0] || "").trim(),
        date: formattedDate,
        dept: String(dept).trim(),
        type: String(row[3] || "").trim(),
        item: String(row[4] || "").trim(),
        desc: String(row[5] || "").trim(),
        responseTime: Number(row[6]) || 0,
        repairHours: Number(row[7]) || 0,
        method: String(row[8] || "").trim(),
        spareCost: Number(row[9]) || 0,
        externalCost: Number(row[10]) || 0,
        savings: Number(row[11]) || 0,
        status: String(row[12] || "").trim(),
        photoDoc: String(row[13] || "").trim(),
        receiver: String(row[14] || "").trim()
      });
    }

    return jsonResponse({ status: "success", records: records });
  } catch (err) {
    return jsonResponse({ status: "error", message: err.message || String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (lockErr) {
    return jsonResponse({ status: "error", message: "Server busy, please retry." });
  }

  try {
    const payload = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAME);
    if (!sheet) {
      return jsonResponse({ status: "error", message: "Sheet not found: " + SHEET_NAME });
    }

    let targetRow;
    if (payload.action === "delete" && Number(payload.rowIndex) >= START_ROW) {
      targetRow = Number(payload.rowIndex);
      sheet.getRange(targetRow, 1, 1, 15).clearContent();
      SpreadsheetApp.flush();
      return jsonResponse({ status: "success", deletedRow: targetRow });
    } else if (payload.action === "update" && Number(payload.rowIndex) >= START_ROW) {
      targetRow = Number(payload.rowIndex);
    } else if (payload.action === "create") {
      const lastRow = sheet.getLastRow();
      targetRow = null;
      if (lastRow >= START_ROW) {
        const numRows = lastRow - START_ROW + 1;
        const deptCol = sheet.getRange(START_ROW, 3, numRows, 1).getValues();
        for (let i = 0; i < deptCol.length; i++) {
          const val = deptCol[i][0];
          if (val === "" || val === null || val === undefined) {
            targetRow = START_ROW + i;
            break;
          }
        }
      }
      if (targetRow === null) {
        targetRow = Math.max(lastRow + 1, START_ROW);
      }
    } else {
      return jsonResponse({ status: "error", message: "Invalid action or rowIndex" });
    }

    // Set woNumber in Col A only if Col A is currently empty
    const colACell = sheet.getRange(targetRow, 1);
    let woNumber = String(colACell.getValue() || "").trim();
    if (!woNumber) {
      woNumber = "WO-" + String(targetRow - 4).padStart(3, "0");
      colACell.setValue(woNumber);
    }

    // Write Cols B-K (2..11)
    const colsBtoK = [[
      payload.date || "",
      payload.dept || "",
      payload.type || "",
      payload.item || "",
      payload.desc || "",
      Number(payload.responseTime) || 0,
      Number(payload.repairHours) || 0,
      payload.method || "",
      Number(payload.spareCost) || 0,
      Number(payload.externalCost) || 0
    ]];
    sheet.getRange(targetRow, 2, 1, 10).setValues(colsBtoK);

    // Explicitly set formula in Col L (12)
    sheet.getRange(targetRow, 12).setFormula("=IF(K" + targetRow + ">0, K" + targetRow + "-J" + targetRow + ", 0)");

    // Write Cols M-O (13..15)
    const colsMtoO = [[
      payload.status || "",
      payload.photoDoc || "",
      payload.receiver || ""
    ]];
    sheet.getRange(targetRow, 13, 1, 3).setValues(colsMtoO);

    SpreadsheetApp.flush();

    return jsonResponse({
      status: "success",
      rowIndex: targetRow,
      woNumber: woNumber
    });
  } catch (err) {
    return jsonResponse({ status: "error", message: err.message || String(err) });
  } finally {
    lock.releaseLock();
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
