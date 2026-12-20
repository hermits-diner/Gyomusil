import ExcelJS from "exceljs";
import type { SupervisionSlot, SupervisionType } from "@/types/domain";

export interface SupervisionFairnessRow {
  teacherId: string;
  teacherName: string;
  weekdayCount: number;
  holidayEveCount: number;
  totalCount: number;
}

export async function generateSupervisionExcel(
  schoolName: string,
  type: SupervisionType,
  slots: SupervisionSlot[],
  fairness: SupervisionFairnessRow[]
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Gyomusil ERP";
  wb.created = new Date();

  const styleHeader = (row: ExcelJS.Row) => {
    row.font = { bold: true, size: 10, color: { argb: "FF111111" } };
    row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF2F1EE" } };
    row.alignment = { vertical: "middle", horizontal: "center" };
    row.height = 24;
  };

  // 1. 감독배정표
  const ws = wb.addWorksheet(`${type}_배정표`);
  ws.addRow([`${schoolName} ${type} 감독 배정표`]);
  ws.getRow(1).font = { bold: true, size: 13 };
  ws.addRow([]);

  const h1 = ws.addRow(["일자", "구분", "시간/교시", "장소", "담당 교사", "비고"]);
  styleHeader(h1);

  const sorted = slots.slice().sort((a, b) => a.date.localeCompare(b.date));
  for (const s of sorted) {
    ws.addRow([
      s.date,
      s.isHolidayEve ? "금/휴일전날" : "평일(월~목)",
      s.periodLabel,
      s.location,
      s.teacherName,
      s.note ?? "",
    ]);
  }
  ws.columns.forEach((c, i) => {
    c.width = i === 3 || i === 5 ? 24 : 16;
  });

  // 2. 교사별_형평성집계
  const fWs = wb.addWorksheet("교사별_형평성집계");
  const h2 = fWs.addRow(["교사명", "평일(월~목) 횟수", "금/휴일전날 횟수", "총 감독 횟수"]);
  styleHeader(h2);

  for (const f of fairness) {
    fWs.addRow([f.teacherName, f.weekdayCount, f.holidayEveCount, f.totalCount]);
  }
  fWs.columns.forEach((c) => {
    c.width = 18;
  });

  wb.worksheets.forEach((sheet, sIdx) => {
    sheet.eachRow((row, rowNumber) => {
      if (sIdx === 0 && rowNumber <= 2) return;
      row.eachCell((cell) => {
        cell.border = {
          top: { style: "thin", color: { argb: "FFE2E2DF" } },
          bottom: { style: "thin", color: { argb: "FFE2E2DF" } },
          left: { style: "thin", color: { argb: "FFE2E2DF" } },
          right: { style: "thin", color: { argb: "FFE2E2DF" } },
        };
      });
    });
  });

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}
