import ExcelJS from "exceljs";
import type { CreditSupportProgram } from "@/types/domain";

const SESSION_STATUS_KO = {
  SCHEDULED: "예정",
  DONE: "지도완료",
  CANCELLED: "취소",
};

export async function generateCreditSupportExcel(
  schoolName: string,
  programs: CreditSupportProgram[]
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const s1 = wb.addWorksheet("최성보_과목별_운영현황");
  s1.addRow([`${schoolName} 고교학점제 최소 성취수준 보장지도(최성보) 운영 현황`]);
  s1.mergeCells("A1:I1");
  s1.getRow(1).font = { size: 14, bold: true };
  s1.addRow([]);
  s1.addRow([
    "학년",
    "과목명",
    "유형",
    "지도교사",
    "완료/기준 시수",
    "대상(비식별)",
    "이수완료",
    "상태",
    "수당연동 차시",
  ]);
  s1.getRow(3).font = { bold: true };
  s1.getRow(3).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFECE6" } };

  for (const p of programs) {
    const doneCount = p.sessions.filter((s) => s.status === "DONE").length;
    const linkedCount = p.sessions.filter((s) => Boolean(s.linkedAllowanceActivityId)).length;
    s1.addRow([
      p.grade,
      p.subjectName,
      p.type,
      p.teacherName,
      `${doneCount}/${p.requiredHours}시수`,
      `${p.targetStudentCodes.length}명`,
      `${p.completedStudentCodes.length}명`,
      p.status,
      `${linkedCount}차시`,
    ]);
  }
  s1.columns = [
    { width: 9 },
    { width: 16 },
    { width: 11 },
    { width: 12 },
    { width: 15 },
    { width: 13 },
    { width: 11 },
    { width: 13 },
    { width: 14 },
  ];

  const s2 = wb.addWorksheet("차시별_지도일지_수당연동");
  s2.addRow(["과목명", "유형", "지도교사", "일자", "시간", "주제", "출석/대상", "상태", "수당연동"]);
  s2.getRow(1).font = { bold: true };
  s2.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFECE6" } };

  for (const p of programs) {
    for (const s of p.sessions) {
      s2.addRow([
        p.subjectName,
        p.type,
        p.teacherName,
        s.date,
        `${s.startTime}~${s.endTime}`,
        s.topic,
        `${s.attendedCount}/${s.targetCount}`,
        SESSION_STATUS_KO[s.status],
        s.linkedAllowanceActivityId ? "최성보 수당 연동" : "-",
      ]);
    }
  }
  s2.columns = [
    { width: 15 },
    { width: 10 },
    { width: 11 },
    { width: 13 },
    { width: 14 },
    { width: 32 },
    { width: 11 },
    { width: 10 },
    { width: 16 },
  ];

  return Buffer.from(await wb.xlsx.writeBuffer());
}
