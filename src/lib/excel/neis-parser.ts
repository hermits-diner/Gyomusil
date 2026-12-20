import ExcelJS from "exceljs";
import type {
  LeaveKind,
  StaffLeaveRecord,
  StaffUser,
  TimetableEntry,
  WeekdayKey,
} from "@/types/domain";

const WEEKDAY_MAP: Record<string, WeekdayKey> = {
  월: "MON",
  월요일: "MON",
  MON: "MON",
  화: "TUE",
  화요일: "TUE",
  TUE: "TUE",
  수: "WED",
  수요일: "WED",
  WED: "WED",
  목: "THU",
  목요일: "THU",
  THU: "THU",
  금: "FRI",
  금요일: "FRI",
  FRI: "FRI",
};

function cellToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return "";
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, "0");
    const d = String(val.getDate()).padStart(2, "0");
    const hh = String(val.getHours()).padStart(2, "0");
    const mm = String(val.getMinutes()).padStart(2, "0");
    return hh === "00" && mm === "00" ? `${y}-${m}-${d}` : `${y}-${m}-${d} ${hh}:${mm}`;
  }
  if (typeof val === "object") {
    if ("text" in val && val.text !== undefined) return String(val.text);
    if ("richText" in val && Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text).join("");
    }
    if ("result" in val && val.result !== undefined) return String(val.result);
  }
  return String(val).trim();
}

function normalizeLeaveKind(raw: string): LeaveKind {
  const s = raw.replace(/\s+/g, "");
  if (s.includes("출장")) return "출장";
  if (s.includes("연가")) return "연가";
  if (s.includes("병가")) return "병가";
  if (s.includes("조퇴") || s.includes("외출") || s.includes("지각")) return "조퇴/외출";
  if (s.includes("초과")) return "초과근무";
  return "연수/전학공";
}

function normalizeDate(raw: string): string | null {
  const m = raw.match(/(\d{4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})/);
  if (!m) return null;
  return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
}

function normalizeTime(raw: string, fallback: string): string {
  const m = raw.match(/(\d{1,2}):(\d{2})/);
  if (!m) return fallback;
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}

function addDays(isoDate: string, days: number): string {
  const dt = new Date(`${isoDate}T00:00:00`);
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function inferSubjectDept(user: StaffUser | undefined, subjectName: string): string {
  if (subjectName.includes("국어") || subjectName.includes("문학") || subjectName.includes("독서")) {
    return "국어과";
  }
  if (subjectName.includes("수학") || subjectName.includes("미적분") || subjectName.includes("확률")) {
    return "수학과";
  }
  if (subjectName.includes("영어")) return "영어과";
  if (subjectName.includes("사회") || subjectName.includes("윤리") || subjectName.includes("역사") || subjectName.includes("경제")) {
    return "사회과";
  }
  if (subjectName.includes("과학") || subjectName.includes("물리") || subjectName.includes("화학") || subjectName.includes("생명")) {
    return "과학과";
  }
  if (subjectName.includes("정보") || subjectName.includes("인공지능")) return "정보기술과";
  if (user?.jobTitle) return "일반교과";
  return "미분류";
}

export interface NeisLeaveParseResult {
  leaves: StaffLeaveRecord[];
  warnings: string[];
  detectedFormat: string;
}

export async function parseNeisLeaveExcel(
  buffer: Buffer,
  schoolId: string,
  users: StaffUser[]
): Promise<NeisLeaveParseResult> {
  const workbook = new ExcelJS.Workbook();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await workbook.xlsx.load(buffer as any);
  const sheet = workbook.worksheets[0];
  if (!sheet) {
    return { leaves: [], warnings: ["엑셀 시트를 찾을 수 없습니다."], detectedFormat: "UNKNOWN" };
  }

  let headerRowIdx = -1;
  let colName = -1;
  let colKind = -1;
  let colStart = -1;
  let colEnd = -1;
  let colReason = -1;
  let colPeriodRange = -1;

  for (let r = 1; r <= Math.min(10, sheet.rowCount); r++) {
    const row = sheet.getRow(r);
    let foundName = -1;
    let foundKind = -1;
    let foundStart = -1;
    let foundEnd = -1;
    let foundReason = -1;
    let foundRange = -1;

    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const txt = cellToString(cell.value).replace(/\s+/g, "");
      if (/(성명|교원명|교사명|기안자|이름)/.test(txt)) foundName = colNumber;
      else if (/(근무상황|복무|종별|구분)/.test(txt)) foundKind = colNumber;
      else if (/(기간|일시|일자)/.test(txt) && !/(시작|종료)/.test(txt)) foundRange = colNumber;
      else if (/(시작)/.test(txt)) foundStart = colNumber;
      else if (/(종료)/.test(txt)) foundEnd = colNumber;
      else if (/(사유|용무|목적|비고|내용)/.test(txt)) foundReason = colNumber;
    });

    if (foundName > 0 && (foundRange > 0 || foundStart > 0)) {
      headerRowIdx = r;
      colName = foundName;
      colKind = foundKind;
      colStart = foundStart;
      colEnd = foundEnd;
      colReason = foundReason;
      colPeriodRange = foundRange;
      break;
    }
  }

  if (headerRowIdx === -1) {
    return {
      leaves: [],
      warnings: ["나이스 복무 헤더(성명/근무상황/기간 또는 시작·종료)를 찾지 못했습니다."],
      detectedFormat: "UNRECOGNIZED",
    };
  }

  const leaves: StaffLeaveRecord[] = [];
  const warnings: string[] = [];
  const userByName = new Map(users.map((u) => [u.name.trim(), u]));

  for (let r = headerRowIdx + 1; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const teacherName = cellToString(row.getCell(colName).value).trim();
    if (!teacherName) continue;

    const rawKind = colKind > 0 ? cellToString(row.getCell(colKind).value) : "출장";
    const kind = normalizeLeaveKind(rawKind || "출장");
    const reason =
      (colReason > 0 ? cellToString(row.getCell(colReason).value) : "") || rawKind || "NEIS 복무 연동";

    let startStr = "";
    let endStr = "";
    if (colPeriodRange > 0) {
      const rangeVal = cellToString(row.getCell(colPeriodRange).value);
      const parts = rangeVal.split(/\s*[~～\-]\s*/);
      startStr = parts[0] ?? "";
      endStr = parts[1] ?? parts[0] ?? "";
    }
    if (!startStr && colStart > 0) {
      startStr = cellToString(row.getCell(colStart).value);
      endStr = colEnd > 0 ? cellToString(row.getCell(colEnd).value) : startStr;
    }

    const startDate = normalizeDate(startStr);
    if (!startDate) {
      warnings.push(`${r}행(${teacherName}): 일자 형식을 인식하지 못했습니다 ("${startStr}").`);
      continue;
    }
    const endDate = normalizeDate(endStr) ?? startDate;
    const startTime = normalizeTime(startStr, "08:30");
    const endTime = normalizeTime(endStr, "16:30");
    const matchedUser = userByName.get(teacherName);

    let cursor = startDate;
    let safety = 0;
    while (cursor <= endDate && safety < 14) {
      leaves.push({
        id: `lv-neis-${Date.now()}-${r}-${safety}`,
        schoolId,
        teacherId: matchedUser?.id,
        teacherName,
        kind,
        title: reason,
        date: cursor,
        startTime: cursor === startDate ? startTime : "08:30",
        endTime: cursor === endDate ? endTime : "16:30",
      });
      if (cursor === endDate) break;
      cursor = addDays(cursor, 1);
      safety += 1;
    }
  }

  return {
    leaves,
    warnings,
    detectedFormat: colPeriodRange > 0 ? "NEIS_RANGE_COLUMN" : "NEIS_SPLIT_COLUMNS",
  };
}

export interface TimetableParseResult {
  entries: TimetableEntry[];
  warnings: string[];
  detectedFormat: "LIST" | "COMCIGAN_MATRIX" | "UNKNOWN";
}

function parseMatrixCell(raw: string): { className: string; subjectName: string; roomName?: string } | null {
  const cleaned = raw.replace(/\r/g, "").trim();
  if (!cleaned || cleaned === "-" || cleaned === "공강") return null;

  const lines = cleaned
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (lines.length >= 2) {
    const className = lines[0].replace(/^(\d)(\d{2})$/, "$1-$2");
    const subjectName = lines[1];
    const roomName = lines[2];
    return { className, subjectName, roomName };
  }

  const m = cleaned.match(/^(\d+\-\d+|\d{3})(?:\s+|\/)([^\s(]+)(?:\(([^)]+)\))?/);
  if (m) {
    const className = m[1].includes("-") ? m[1] : `${m[1][0]}-${m[1].slice(1)}`;
    return { className, subjectName: m[2], roomName: m[3] };
  }

  const tokens = cleaned.split(/\s+/);
  if (tokens.length >= 2) {
    return { className: tokens[0], subjectName: tokens.slice(1).join(" ") };
  }
  return { className: "미지정", subjectName: cleaned };
}

export async function parseTimetableExcel(
  buffer: Buffer,
  schoolId: string,
  users: StaffUser[]
): Promise<TimetableParseResult> {
  const workbook = new ExcelJS.Workbook();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await workbook.xlsx.load(buffer as any);
  const sheet = workbook.worksheets[0];
  if (!sheet) {
    return { entries: [], warnings: ["엑셀 시트를 찾을 수 없습니다."], detectedFormat: "UNKNOWN" };
  }

  const userByName = new Map(users.map((u) => [u.name.trim(), u]));
  const entries: TimetableEntry[] = [];
  const warnings: string[] = [];

  // 1) Detect Comcigan/NEIS Matrix format (성명 + 월1..금7 columns)
  for (let r = 1; r <= Math.min(8, sheet.rowCount); r++) {
    const row = sheet.getRow(r);
    let colName = -1;
    let colDept = -1;
    const slotCols: Array<{ col: number; weekday: WeekdayKey; period: number }> = [];

    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const txt = cellToString(cell.value).replace(/\s+/g, "");
      if (/(성명|교사명|교원명|이름)/.test(txt)) colName = colNumber;
      else if (/(교과|부서)/.test(txt)) colDept = colNumber;
      else {
        const sm = txt.match(/^(월|화|수|목|금)(\d+)$/);
        if (sm) {
          const wd = WEEKDAY_MAP[sm[1]];
          const period = Number(sm[2]);
          if (wd && period >= 1 && period <= 8) {
            slotCols.push({ col: colNumber, weekday: wd, period });
          }
        }
      }
    });

    if (colName > 0 && slotCols.length >= 3) {
      for (let dr = r + 1; dr <= sheet.rowCount; dr++) {
        const dataRow = sheet.getRow(dr);
        const teacherName = cellToString(dataRow.getCell(colName).value).trim();
        if (!teacherName) continue;
        const user = userByName.get(teacherName);
        const deptRaw = colDept > 0 ? cellToString(dataRow.getCell(colDept).value).trim() : "";

        for (const sc of slotCols) {
          const rawVal = cellToString(dataRow.getCell(sc.col).value);
          const parsed = parseMatrixCell(rawVal);
          if (!parsed) continue;
          entries.push({
            id: `tt-imp-${Date.now()}-${dr}-${sc.weekday}${sc.period}`,
            schoolId,
            teacherId: user?.id ?? `ext-${teacherName}`,
            teacherName,
            subjectDept: deptRaw || inferSubjectDept(user, parsed.subjectName),
            weekday: sc.weekday,
            period: sc.period,
            className: parsed.className,
            subjectName: parsed.subjectName,
            roomName: parsed.roomName,
          });
        }
      }

      return { entries, warnings, detectedFormat: "COMCIGAN_MATRIX" };
    }
  }

  // 2) Detect List format (성명, 요일, 교시, 학반, 과목명)
  for (let r = 1; r <= Math.min(8, sheet.rowCount); r++) {
    const row = sheet.getRow(r);
    let colName = -1;
    let colDay = -1;
    let colPeriod = -1;
    let colClass = -1;
    let colSubject = -1;
    let colDept = -1;
    let colRoom = -1;

    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const txt = cellToString(cell.value).replace(/\s+/g, "");
      if (/(성명|교사명|교원명)/.test(txt)) colName = colNumber;
      else if (/요일/.test(txt)) colDay = colNumber;
      else if (/교시/.test(txt)) colPeriod = colNumber;
      else if (/(학반|학급|반)/.test(txt)) colClass = colNumber;
      else if (/(과목|교과목)/.test(txt)) colSubject = colNumber;
      else if (/(교과|부서)/.test(txt)) colDept = colNumber;
      else if (/(교실|장소)/.test(txt)) colRoom = colNumber;
    });

    if (colName > 0 && colDay > 0 && colPeriod > 0) {
      for (let dr = r + 1; dr <= sheet.rowCount; dr++) {
        const dataRow = sheet.getRow(dr);
        const teacherName = cellToString(dataRow.getCell(colName).value).trim();
        if (!teacherName) continue;
        const dayStr = cellToString(dataRow.getCell(colDay).value).trim().toUpperCase();
        const wd = WEEKDAY_MAP[dayStr] ?? WEEKDAY_MAP[dayStr.replace("요일", "")];
        const period = parseInt(cellToString(dataRow.getCell(colPeriod).value), 10);
        if (!wd || !Number.isFinite(period) || period < 1 || period > 8) {
          warnings.push(`${dr}행(${teacherName}): 요일/교시 값이 올바르지 않습니다.`);
          continue;
        }
        const className = colClass > 0 ? cellToString(dataRow.getCell(colClass).value) : "미지정";
        const subjectName =
          colSubject > 0 ? cellToString(dataRow.getCell(colSubject).value) : "수업";
        const user = userByName.get(teacherName);
        const deptRaw = colDept > 0 ? cellToString(dataRow.getCell(colDept).value) : "";
        const roomName = colRoom > 0 ? cellToString(dataRow.getCell(colRoom).value) : undefined;

        entries.push({
          id: `tt-imp-${Date.now()}-${dr}`,
          schoolId,
          teacherId: user?.id ?? `ext-${teacherName}`,
          teacherName,
          subjectDept: deptRaw || inferSubjectDept(user, subjectName),
          weekday: wd,
          period,
          className: className || "미지정",
          subjectName: subjectName || "수업",
          roomName: roomName || undefined,
        });
      }
      return { entries, warnings, detectedFormat: "LIST" };
    }
  }

  return {
    entries: [],
    warnings: [
      "지원되는 시간표 형식을 찾지 못했습니다. (컴시간 매트릭스형: 성명·월1~금7 / 목록형: 교사명·요일·교시·학반·과목명)",
    ],
    detectedFormat: "UNKNOWN",
  };
}

export async function buildNeisLeaveSampleWorkbook(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("근무상황목록(NEIS)");
  ws.addRow(["성명", "근무상황", "기간", "사유(용무)"]);
  ws.addRow(["정민재", "관외출장", "2026.12.22 09:00 ~ 2026.12.22 15:00", "교육청 고교학점제 협의회"]);
  ws.addRow(["한유진", "반일연가", "2026.12.23 13:00 ~ 2026.12.23 16:30", "개인 사유"]);
  ws.addRow(["오승우", "연수", "2026.12.24 14:00 ~ 2026.12.24 17:00", "과학과 실험안전 직무연수"]);
  ws.columns = [{ width: 14 }, { width: 14 }, { width: 38 }, { width: 34 }];
  ws.getRow(1).font = { bold: true };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function buildTimetableSampleWorkbook(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const matrix = wb.addWorksheet("컴시간_매트릭스양식");
  const header = ["성명", "교과", "월1", "월2", "월3", "화1", "화2", "화3", "수1", "수2", "목1", "목2", "금1", "금2"];
  matrix.addRow(header);
  matrix.addRow(["정민재", "수학과", "1-1 공통수학2", "", "1-2 공통수학2", "", "1-1 공통수학2", "", "", "1-2 공통수학2", "2-1 수학I", "", "", "1-2 공통수학2"]);
  matrix.addRow(["이준호", "수학과", "", "2-2 수학I", "", "2-2 수학I", "", "", "", "", "", "3-1 미적분", "", ""]);
  matrix.addRow(["김도현", "국어과", "", "1-1 공통국어2", "", "", "", "1-2 공통국어2", "2-1 문학", "", "", "1-1 공통국어2", "", ""]);
  matrix.getRow(1).font = { bold: true };
  matrix.columns = header.map((_, i) => ({ width: i < 2 ? 12 : 16 }));

  const listSheet = wb.addWorksheet("목록형_양식");
  listSheet.addRow(["교사명", "요일", "교시", "학반", "과목명", "교과", "교실"]);
  listSheet.addRow(["정민재", "화", 2, "1-1", "공통수학2", "수학과", "1-1실"]);
  listSheet.addRow(["박서윤", "수", 2, "1-1", "공통영어2", "영어과", "1-1실"]);
  listSheet.getRow(1).font = { bold: true };
  listSheet.columns = [{ width: 12 }, { width: 8 }, { width: 8 }, { width: 10 }, { width: 16 }, { width: 12 }, { width: 12 }];

  return Buffer.from(await wb.xlsx.writeBuffer());
}
