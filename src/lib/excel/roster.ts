import ExcelJS from "exceljs";
import type { GyomusilDatabase, OrgUnitType, StaffUser, UserRole } from "@/types/domain";
import { ensureOrgUnit } from "@/lib/store/repository";

export interface ParsedRosterRow {
  rowNumber: number;
  name: string;
  email: string;
  jobTitle: string;
  role: UserRole;
  depts: string[];
  grades: string[];
  classes: string[];
  subjects: string[];
  roleTags: string[];
  extensionNumber: string;
  dutyKeywords: string[];
  error?: string;
}

const VALID_ROLES = new Set<UserRole>(["ADMIN", "MANAGER", "TEACHER", "STAFF"]);

function splitMulti(value: string): string[] {
  return value
    .split(/[,;/]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function normalizeRole(raw: string, jobTitle: string): UserRole {
  const upper = raw.trim().toUpperCase();
  if (VALID_ROLES.has(upper as UserRole)) return upper as UserRole;
  if (raw.includes("관리자") || jobTitle.includes("교무기획부장") || jobTitle.includes("교감") || jobTitle.includes("교장")) {
    return "ADMIN";
  }
  if (raw.includes("부장") || jobTitle.includes("부장")) return "MANAGER";
  if (raw.includes("실무사") || jobTitle.includes("실무사")) return "STAFF";
  return "TEACHER";
}

export async function generateRosterTemplateBuffer(db: GyomusilDatabase): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("교직원_기준명단");

  ws.columns = [
    { header: "성명*", key: "name", width: 14 },
    { header: "이메일*", key: "email", width: 28 },
    { header: "직책/표시명", key: "jobTitle", width: 20 },
    { header: "시스템권한(ADMIN/MANAGER/TEACHER/STAFF)", key: "role", width: 22 },
    { header: "소속부서(쉼표구분)", key: "depts", width: 22 },
    { header: "학년부", key: "grades", width: 14 },
    { header: "담임학급", key: "classes", width: 14 },
    { header: "담당교과", key: "subjects", width: 14 },
    { header: "직책태그(쉼표구분)", key: "roleTags", width: 22 },
    { header: "내선번호", key: "extensionNumber", width: 12 },
    { header: "세부담당업무(쉼표구분)", key: "dutyKeywords", width: 32 },
  ];

  const headerRow = ws.getRow(1);
  headerRow.font = { bold: true, size: 10, color: { argb: "FF111111" } };
  headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF2F1EE" } };
  headerRow.alignment = { vertical: "middle", horizontal: "center" };
  headerRow.height = 24;

  const unitById = new Map(db.orgUnits.map((o) => [o.id, o]));
  const pickByType = (user: StaffUser, type: OrgUnitType) =>
    user.orgUnitIds
      .map((id) => unitById.get(id))
      .filter((u): u is NonNullable<typeof u> => Boolean(u && u.type === type))
      .map((u) => u.name)
      .join(", ");

  for (const user of db.users) {
    ws.addRow({
      name: user.name,
      email: user.email,
      jobTitle: user.jobTitle,
      role: user.role,
      depts: pickByType(user, "DEPT"),
      grades: pickByType(user, "GRADE"),
      classes: pickByType(user, "CLASS"),
      subjects: pickByType(user, "SUBJECT"),
      roleTags: pickByType(user, "ROLE"),
      extensionNumber: user.extensionNumber ?? "",
      dutyKeywords: (user.dutyKeywords ?? []).join(", "),
    });
  }

  ws.eachRow((row) => {
    row.eachCell((cell) => {
      cell.border = {
        top: { style: "thin", color: { argb: "FFEAEAEA" } },
        bottom: { style: "thin", color: { argb: "FFEAEAEA" } },
        left: { style: "thin", color: { argb: "FFEAEAEA" } },
        right: { style: "thin", color: { argb: "FFEAEAEA" } },
      };
    });
  });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function parseRosterExcel(buffer: Buffer): Promise<ParsedRosterRow[]> {
  const wb = new ExcelJS.Workbook();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await wb.xlsx.load(buffer as any);
  const ws = wb.worksheets[0];
  if (!ws) return [];

  const rows: ParsedRosterRow[] = [];
  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return; // header
    const cellText = (idx: number) => String(row.getCell(idx).text ?? "").trim();

    const name = cellText(1);
    const email = cellText(2).toLowerCase();
    const jobTitle = cellText(3) || "교사";
    const rawRole = cellText(4);
    const depts = splitMulti(cellText(5));
    const grades = splitMulti(cellText(6));
    const classes = splitMulti(cellText(7));
    const subjects = splitMulti(cellText(8));
    const roleTags = splitMulti(cellText(9));
    const extensionNumber = cellText(10);
    const dutyKeywords = splitMulti(cellText(11));

    if (!name && !email) return;

    let error: string | undefined;
    if (!name) error = "성명이 비어 있습니다.";
    else if (!email || !email.includes("@")) error = "유효한 이메일 형식이 아닙니다.";

    rows.push({
      rowNumber,
      name,
      email,
      jobTitle,
      role: normalizeRole(rawRole, jobTitle),
      depts,
      grades,
      classes,
      subjects,
      roleTags,
      extensionNumber,
      dutyKeywords,
      error,
    });
  });

  return rows;
}

export function applyRosterRowsToDatabase(
  db: GyomusilDatabase,
  rows: ParsedRosterRow[]
): { createdCount: number; updatedCount: number; skippedCount: number } {
  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  for (const row of rows) {
    if (row.error) {
      skippedCount += 1;
      continue;
    }

    const unitIds: string[] = [];
    for (const d of row.depts) unitIds.push(ensureOrgUnit(db, "DEPT", d).id);
    for (const g of row.grades) unitIds.push(ensureOrgUnit(db, "GRADE", g).id);
    for (const c of row.classes) unitIds.push(ensureOrgUnit(db, "CLASS", c).id);
    for (const s of row.subjects) unitIds.push(ensureOrgUnit(db, "SUBJECT", s).id);
    for (const r of row.roleTags) unitIds.push(ensureOrgUnit(db, "ROLE", r).id);

    const uniqueUnitIds = Array.from(new Set(unitIds));
    const existing = db.users.find((u) => u.email.toLowerCase() === row.email.toLowerCase());

    if (existing) {
      existing.name = row.name;
      existing.jobTitle = row.jobTitle;
      existing.role = row.role;
      existing.isActive = true;
      existing.orgUnitIds = uniqueUnitIds;
      if (row.extensionNumber) existing.extensionNumber = row.extensionNumber;
      if (row.dutyKeywords.length > 0) existing.dutyKeywords = row.dutyKeywords;
      updatedCount += 1;
    } else {
      const created: StaffUser = {
        id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        schoolId: db.school.id,
        email: row.email,
        name: row.name,
        jobTitle: row.jobTitle,
        role: row.role,
        isActive: true,
        orgUnitIds: uniqueUnitIds,
        leaderOrgUnitIds: [],
        extensionNumber: row.extensionNumber || undefined,
        dutyKeywords: row.dutyKeywords.length > 0 ? row.dutyKeywords : undefined,
      };
      db.users.push(created);
      createdCount += 1;
    }
  }

  return { createdCount, updatedCount, skippedCount };
}
