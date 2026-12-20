import ExcelJS from "exceljs";
import type { SubstitutionRecord } from "@/types/domain";
import { WEEKDAY_LABELS, type SubstitutionFairnessRow } from "@/lib/substitutions/recommender";

const STATUS_KO: Record<SubstitutionRecord["status"], string> = {
  OPEN: "배정대기",
  REQUESTED: "요청중",
  ACCEPTED: "수락·배정완료",
  COMPLETED: "수업완료",
  CANCELLED: "취소",
};

export async function generateSubstitutionsExcel(
  schoolName: string,
  records: SubstitutionRecord[],
  fairness: SubstitutionFairnessRow[]
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Gyomusil ERP";
  wb.created = new Date();

  const sheet1 = wb.addWorksheet("결보강_처리대장");
  sheet1.addRow([`${schoolName} 결·보강 및 수업교환 처리 대장`]);
  sheet1.mergeCells("A1:K1");
  sheet1.getRow(1).font = { size: 14, bold: true };
  sheet1.addRow([]);

  sheet1.addRow([
    "일자",
    "요일",
    "교시",
    "학반",
    "과목",
    "결강 교사",
    "사유",
    "유형",
    "대강·교환 교사",
    "상태",
    "수당연동",
  ]);
  const headerRow = sheet1.getRow(3);
  headerRow.font = { bold: true };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFEFECE6" },
  };

  for (const r of records) {
    sheet1.addRow([
      r.date,
      WEEKDAY_LABELS[r.weekday] ?? r.weekday,
      `${r.period}교시`,
      r.className,
      r.subjectName,
      r.absentTeacherName,
      r.absenceReason,
      r.kind === "SWAP" ? "수업교환" : "보결(대강)",
      r.substituteTeacherName
        ? r.kind === "SWAP" && r.swapDate && r.swapPeriod
          ? `${r.substituteTeacherName} (${r.swapDate} ${r.swapPeriod}교시)`
          : r.substituteTeacherName
        : "-",
      STATUS_KO[r.status],
      r.linkedAllowanceActivityId ? "보결수당 연동" : "-",
    ]);
  }

  sheet1.columns = [
    { width: 13 },
    { width: 7 },
    { width: 8 },
    { width: 10 },
    { width: 14 },
    { width: 12 },
    { width: 28 },
    { width: 12 },
    { width: 24 },
    { width: 14 },
    { width: 14 },
  ];

  const sheet2 = wb.addWorksheet("교사별_보결누적현황");
  sheet2.addRow(["성명", "교과", "보결(대강) 횟수", "수업교환 횟수", "결강 횟수", "총 처리"]);
  sheet2.getRow(1).font = { bold: true };
  sheet2.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFEFECE6" },
  };

  for (const f of fairness) {
    sheet2.addRow([
      f.teacherName,
      f.subjectDept,
      f.substituteCount,
      f.swapCount,
      f.absentCount,
      f.totalHandled,
    ]);
  }

  sheet2.columns = [
    { width: 14 },
    { width: 14 },
    { width: 16 },
    { width: 14 },
    { width: 12 },
    { width: 12 },
  ];

  return Buffer.from(await wb.xlsx.writeBuffer());
}
