import ExcelJS from "exceljs";
import type { RecordProgressItem } from "@/types/domain";

const STATUS_KO: Record<RecordProgressItem["status"], string> = {
  NOT_STARTED: "미작성",
  IN_PROGRESS: "작성중",
  READY_FOR_CHECK: "점검대기",
  CHECK_1_DONE: "1차완료",
  NEEDS_FIX: "수정요청",
  APPROVED: "최종승인",
};

export async function generateRecordsProgressExcel(
  schoolName: string,
  items: RecordProgressItem[]
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const s1 = wb.addWorksheet("생기부_마감현황");
  s1.addRow([`${schoolName} 학교생활기록부 입력 마감 및 교차점검 현황`]);
  s1.mergeCells("A1:K1");
  s1.getRow(1).font = { size: 14, bold: true };
  s1.addRow([]);
  s1.addRow([
    "학년",
    "학반",
    "영역",
    "과목/활동명",
    "작성 교사",
    "입력/전체",
    "진행률",
    "상태",
    "1차 점검자",
    "2차 점검자",
    "점검 메모",
  ]);
  s1.getRow(3).font = { bold: true };
  s1.getRow(3).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFEFECE6" },
  };

  for (const it of items) {
    const rate = it.totalStudents > 0 ? Math.round((it.completedStudents / it.totalStudents) * 100) : 0;
    s1.addRow([
      it.grade,
      it.className,
      it.area,
      it.subjectName,
      it.authorName,
      `${it.completedStudents}/${it.totalStudents}`,
      `${rate}%`,
      STATUS_KO[it.status],
      it.reviewer1Name ?? "-",
      it.reviewer2Name ?? "-",
      it.reviewNote ?? "",
    ]);
  }
  s1.columns = [
    { width: 9 },
    { width: 8 },
    { width: 12 },
    { width: 18 },
    { width: 11 },
    { width: 11 },
    { width: 9 },
    { width: 11 },
    { width: 12 },
    { width: 12 },
    { width: 32 },
  ];

  const s2 = wb.addWorksheet("교사별_점검부하요약");
  s2.addRow(["성명", "작성 건수", "1차 점검 배정", "2차 점검 배정", "총 점검 건수"]);
  s2.getRow(1).font = { bold: true };
  s2.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFEFECE6" },
  };

  const stats = new Map<string, { authored: number; r1: number; r2: number }>();
  const ensure = (name: string) => {
    if (!stats.has(name)) stats.set(name, { authored: 0, r1: 0, r2: 0 });
    return stats.get(name)!;
  };
  for (const it of items) {
    ensure(it.authorName).authored += 1;
    if (it.reviewer1Name) ensure(it.reviewer1Name).r1 += 1;
    if (it.reviewer2Name) ensure(it.reviewer2Name).r2 += 1;
  }
  for (const [name, v] of stats.entries()) {
    s2.addRow([name, v.authored, v.r1, v.r2, v.r1 + v.r2]);
  }
  s2.columns = [{ width: 14 }, { width: 12 }, { width: 14 }, { width: 14 }, { width: 14 }];

  return Buffer.from(await wb.xlsx.writeBuffer());
}
