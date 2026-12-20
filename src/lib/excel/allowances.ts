import ExcelJS from "exceljs";
import type {
  AllowanceActivity,
  AllowanceCategory,
  AllowanceConfig,
  LeaveKind,
  StaffLeaveRecord,
} from "@/types/domain";
import type { AllowanceVerificationResult, VerificationStatus } from "@/lib/allowances/verifier";

const STATUS_KO: Record<VerificationStatus, string> = {
  PAYABLE: "지급가능",
  PARTIAL_OK: "중복제외 가능",
  BLOCKED_OVERLAP: "지급불가(중복)",
  BLOCKED_SHORT: "지급불가(시간미달)",
};

const VALID_CATEGORIES = new Set<AllowanceCategory>(["보결수당", "교과보충", "최성보", "방과후"]);
const VALID_LEAVE_KINDS = new Set<LeaveKind>([
  "출장",
  "연가",
  "병가",
  "조퇴/외출",
  "연수/전학공",
  "초과근무",
]);

function styleHeaderRow(row: ExcelJS.Row) {
  row.font = { bold: true, size: 10, color: { argb: "FF111111" } };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF2F1EE" } };
  row.alignment = { vertical: "middle", horizontal: "center" };
  row.height = 24;
}

function applyBorders(ws: ExcelJS.Worksheet, skipTopRows = 0) {
  ws.eachRow((row, rowNumber) => {
    if (rowNumber <= skipTopRows) return;
    row.eachCell((cell) => {
      cell.border = {
        top: { style: "thin", color: { argb: "FFE2E2DF" } },
        bottom: { style: "thin", color: { argb: "FFE2E2DF" } },
        left: { style: "thin", color: { argb: "FFE2E2DF" } },
        right: { style: "thin", color: { argb: "FFE2E2DF" } },
      };
    });
  });
}

export async function generateAllowanceSettlementExcel(
  schoolName: string,
  verification: AllowanceVerificationResult,
  config: AllowanceConfig
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Gyomusil ERP";
  wb.created = new Date();

  // 1. 교직원별_수당집계
  const sumWs = wb.addWorksheet("교직원별_수당집계");
  sumWs.addRow([`${schoolName} 교육활동 수당 정산 집계표 (1시간 인정 기준: ${config.minMinutesPerHour}분)`]);
  sumWs.getRow(1).font = { bold: true, size: 13 };
  sumWs.addRow([
    "전체 건수",
    verification.totals.totalActivities,
    "지급 가능(부분포함)",
    verification.totals.payableCount + verification.totals.partialCount,
    "지급 불가(중복/미달)",
    verification.totals.blockedCount,
    "총 지급예정액(원)",
    verification.totals.totalPayableAmount,
  ]);
  sumWs.addRow([]);

  const sumHeader = sumWs.addRow([
    "성명",
    "총 활동건수",
    "지급가능 건수",
    "제외 건수",
    "인정 시간",
    "보결수당(원)",
    "교과보충(원)",
    "최성보(원)",
    "방과후(원)",
    "지급 합계(원)",
  ]);
  styleHeaderRow(sumHeader);

  for (const s of verification.summaries) {
    sumWs.addRow([
      s.teacherName,
      s.totalSessions,
      s.payableSessions,
      s.blockedSessions,
      s.totalRecognizedHours,
      s.byCategory.보결수당,
      s.byCategory.교과보충,
      s.byCategory.최성보,
      s.byCategory.방과후,
      s.totalPayableAmount,
    ]);
  }
  const totalRow = sumWs.addRow([
    "합계",
    verification.totals.totalActivities,
    verification.totals.payableCount + verification.totals.partialCount,
    verification.totals.blockedCount,
    verification.summaries.reduce((a, s) => a + s.totalRecognizedHours, 0),
    verification.summaries.reduce((a, s) => a + s.byCategory.보결수당, 0),
    verification.summaries.reduce((a, s) => a + s.byCategory.교과보충, 0),
    verification.summaries.reduce((a, s) => a + s.byCategory.최성보, 0),
    verification.summaries.reduce((a, s) => a + s.byCategory.방과후, 0),
    verification.totals.totalPayableAmount,
  ]);
  totalRow.font = { bold: true };
  sumWs.columns.forEach((c, idx) => {
    c.width = idx === 0 ? 14 : 15;
  });
  applyBorders(sumWs, 3);

  // 2. 시간중복_검증상세
  const detailWs = wb.addWorksheet("시간중복_검증상세");
  const dHeader = detailWs.addRow([
    "일자",
    "성명",
    "수당 구분",
    "프로그램/보결명",
    "시작",
    "종료",
    "총시간(분)",
    "활동중첩(분)",
    "복무중첩(분)",
    "연수중첩(분)",
    "순수인정(분)",
    "인정시간",
    "단가(원)",
    "지급액(원)",
    "검증 판정",
    "판정 사유",
  ]);
  styleHeaderRow(dHeader);

  for (const r of verification.rows) {
    detailWs.addRow([
      r.activity.date,
      r.activity.teacherName,
      r.activity.category,
      r.activity.programName,
      r.activity.startTime,
      r.activity.endTime,
      r.rawMinutes,
      r.activityOverlapMinutes,
      r.leaveOverlapMinutes,
      r.trainingOverlapMinutes,
      r.netMinutes,
      r.recognizedHours,
      r.hourlyRate,
      r.payableAmount,
      STATUS_KO[r.status],
      r.reasons.join(" | "),
    ]);
  }
  detailWs.columns.forEach((c, i) => {
    c.width = i === 3 ? 30 : i === 15 ? 42 : i <= 2 ? 13 : 12;
  });
  detailWs.views = [{ state: "frozen", ySplit: 1 }];
  applyBorders(detailWs, 0);

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

export async function generateAllowanceSampleExcel(kind: "activity" | "leave"): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  if (kind === "activity") {
    const ws = wb.addWorksheet("교육활동_업로드양식");
    const h = ws.addRow(["일자(YYYY-MM-DD)*", "성명*", "구분(보결수당/교과보충/최성보/방과후)*", "프로그램/수업명*", "시작(HH:MM)*", "종료(HH:MM)*", "비고"]);
    styleHeaderRow(h);
    ws.addRow(["2026-12-21", "정민재", "최성보", "공통수학2 보충지도", "16:30", "17:30", "예시 행"]);
    ws.columns.forEach((c, i) => {
      c.width = i === 3 ? 28 : 18;
    });
    applyBorders(ws, 0);
  } else {
    const ws = wb.addWorksheet("복무연수_업로드양식");
    const h = ws.addRow(["일자(YYYY-MM-DD)*", "성명*", "유형(출장/연가/병가/조퇴/외출/연수/전학공/초과근무)*", "제목/사유*", "시작(HH:MM)*", "종료(HH:MM)*"]);
    styleHeaderRow(h);
    ws.addRow(["2026-12-21", "정민재", "출장", "교육청 협의회 참석", "14:00", "17:00"]);
    ws.columns.forEach((c, i) => {
      c.width = i === 3 ? 28 : 18;
    });
    applyBorders(ws, 0);
  }
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

export async function parseAllowanceExcel(
  buffer: Buffer,
  kind: "activity" | "leave",
  schoolId: string
): Promise<{ activities?: AllowanceActivity[]; leaves?: StaffLeaveRecord[] }> {
  const wb = new ExcelJS.Workbook();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await wb.xlsx.load(buffer as any);
  const ws = wb.worksheets[0];
  if (!ws) return kind === "activity" ? { activities: [] } : { leaves: [] };

  if (kind === "activity") {
    const activities: AllowanceActivity[] = [];
    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const cell = (idx: number) => String(row.getCell(idx).text ?? "").trim();
      const date = cell(1);
      const teacherName = cell(2);
      const rawCat = cell(3) as AllowanceCategory;
      const programName = cell(4);
      const startTime = cell(5);
      const endTime = cell(6);
      const note = cell(7);
      if (!date || !teacherName || !startTime || !endTime) return;
      activities.push({
        id: `act-xls-${Date.now()}-${rowNumber}`,
        schoolId,
        teacherName,
        category: VALID_CATEGORIES.has(rawCat) ? rawCat : "교과보충",
        programName: programName || "교육활동",
        date,
        startTime,
        endTime,
        note: note || undefined,
      });
    });
    return { activities };
  }

  const leaves: StaffLeaveRecord[] = [];
  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const cell = (idx: number) => String(row.getCell(idx).text ?? "").trim();
    const date = cell(1);
    const teacherName = cell(2);
    const rawKind = cell(3) as LeaveKind;
    const title = cell(4);
    const startTime = cell(5);
    const endTime = cell(6);
    if (!date || !teacherName || !startTime || !endTime) return;
    leaves.push({
      id: `lv-xls-${Date.now()}-${rowNumber}`,
      schoolId,
      teacherName,
      kind: VALID_LEAVE_KINDS.has(rawKind) ? rawKind : "출장",
      title: title || "복무/연수",
      date,
      startTime,
      endTime,
    });
  });
  return { leaves };
}
