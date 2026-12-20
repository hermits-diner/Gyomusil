import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { appendAuditLog, ensureOrgUnit, readDatabase, writeDatabase } from "@/lib/store/repository";
import type { StaffUser } from "@/types/domain";

const upsertUserSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "성명을 입력하세요."),
  email: z.string().email("유효한 이메일을 입력하세요."),
  jobTitle: z.string().min(1).default("교사"),
  role: z.enum(["ADMIN", "MANAGER", "TEACHER", "STAFF"]).default("TEACHER"),
  isActive: z.boolean().default(true),
  orgUnitIds: z.array(z.string()).default([]),
  extensionNumber: z.string().optional(),
  dutyKeywords: z.array(z.string()).optional(),
});

const createOrgUnitSchema = z.object({
  type: z.enum(["DEPT", "GRADE", "CLASS", "SUBJECT", "ROLE"]),
  name: z.string().min(1, "조직명을 입력하세요."),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  const db = await readDatabase();
  return NextResponse.json({
    school: db.school,
    orgUnits: db.orgUnits.sort((a, b) => a.sortOrder - b.sortOrder),
    users: db.users,
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "교직원 명단 및 조직 관리는 관리자 전용입니다." }, { status: 403 });
  }

  const body = await request.json();
  const db = await readDatabase();

  if (body?.kind === "orgUnit") {
    const parsed = createOrgUnitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "입력 오류" }, { status: 400 });
    }
    const created = ensureOrgUnit(db, parsed.data.type, parsed.data.name);
    appendAuditLog(db, user, "ORG_UNIT_CREATED", "ORG_UNIT", created.name, `${created.type} 조직 추가`);
    await writeDatabase(db);
    return NextResponse.json({ orgUnit: created });
  }

  const parsed = upsertUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "입력 오류" }, { status: 400 });
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const existing = parsed.data.id
    ? db.users.find((u) => u.id === parsed.data.id)
    : db.users.find((u) => u.email.toLowerCase() === normalizedEmail);

  if (existing) {
    existing.name = parsed.data.name.trim();
    existing.email = normalizedEmail;
    existing.jobTitle = parsed.data.jobTitle.trim();
    existing.role = parsed.data.role;
    existing.isActive = parsed.data.isActive;
    existing.orgUnitIds = Array.from(new Set(parsed.data.orgUnitIds));
    existing.extensionNumber = parsed.data.extensionNumber?.trim() || undefined;
    existing.dutyKeywords = (parsed.data.dutyKeywords ?? []).map((k) => k.trim()).filter(Boolean);
    appendAuditLog(db, user, "ROSTER_USER_UPDATED", "USER", existing.name, `${existing.jobTitle} (${existing.role}) 정보 수정`);
    await writeDatabase(db);
    return NextResponse.json({ user: existing });
  }

  const created: StaffUser = {
    id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    schoolId: db.school.id,
    name: parsed.data.name.trim(),
    email: normalizedEmail,
    jobTitle: parsed.data.jobTitle.trim(),
    role: parsed.data.role,
    isActive: parsed.data.isActive,
    orgUnitIds: Array.from(new Set(parsed.data.orgUnitIds)),
    leaderOrgUnitIds: [],
    extensionNumber: parsed.data.extensionNumber?.trim() || undefined,
    dutyKeywords: (parsed.data.dutyKeywords ?? []).map((k) => k.trim()).filter(Boolean),
  };
  db.users.push(created);
  appendAuditLog(db, user, "ROSTER_USER_CREATED", "USER", created.name, `${created.email} (${created.role}) 신규 등록`);
  await writeDatabase(db);
  return NextResponse.json({ user: created }, { status: 201 });
}
