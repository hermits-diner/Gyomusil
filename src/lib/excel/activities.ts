import ExcelJS from "exceljs";
import type { ClubProgram, FieldTripPlan } from "@/types/domain";

export async function generateActivitiesExcel(
  schoolName: string,
  trip: FieldTripPlan | undefined,
  clubs: ClubProgram[]
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const s1 = wb.addWorksheet("현장체험학습_배차_인솔표");
  s1.addRow([`${schoolName} ${trip ? trip.title : "현장체험학습"} 배차 및 인솔표`]);
  s1.mergeCells("A1:F1");
  s1.getRow(1).font = { size: 14, bold: true };
  s1.addRow([]);
  s1.addRow(["호차", "대상 학반", "학생 수", "정인솔 교사", "부인솔 교사", "안전요원"]);
  s1.getRow(3).font = { bold: true };
  s1.getRow(3).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFECE6" } };

  for (const b of trip?.buses ?? []) {
    s1.addRow([
      b.busNo,
      b.classScope,
      `${b.headcount}명`,
      b.leadTeacherName,
      b.subTeacherName,
      b.safetyOfficerName,
    ]);
  }
  s1.columns = [
    { width: 10 },
    { width: 16 },
    { width: 10 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
  ];

  const s2 = wb.addWorksheet("창체동아리_운영현황");
  s2.addRow(["구분", "동아리명", "지도교사", "활동실", "인원", "완료/계획 시수", "활동 요약"]);
  s2.getRow(1).font = { bold: true };
  s2.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFECE6" } };
  for (const c of clubs) {
    s2.addRow([
      c.category,
      c.name,
      c.advisorName,
      c.roomName,
      `${c.memberCount}명`,
      `${c.completedHours}/${c.plannedHours}`,
      c.summary,
    ]);
  }
  s2.columns = [
    { width: 13 },
    { width: 18 },
    { width: 12 },
    { width: 16 },
    { width: 10 },
    { width: 15 },
    { width: 40 },
  ];

  return Buffer.from(await wb.xlsx.writeBuffer());
}
