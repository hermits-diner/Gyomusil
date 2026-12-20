import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { extractCollectionExclusions, generateExamSchedule } from "@/lib/exams/scheduler";
import { appendAuditLog, readDatabase, writeDatabase } from "@/lib/store/repository";
import type { ExamManualExclusion, ExamSessionSlot } from "@/types/domain";

const generateSchema = z.object({
  kind: z.literal("generate"),
  planId: z.string().min(1),
  proctorsPerRoom: z.union([z.literal(1), z.literal(2)]).optional(),
  hallwayProctorsPerSlot: z.number().int().min(0).max(5).optional(),
  linkedExclusionCollectionId: z.string().optional(),
});

const addSessionSchema = z.object({
  kind: z.literal("add_session"),
  planId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  period: z.number().int().min(1).max(6),
  grade: z.string().min(1),
  roomName: z.string().min(1),
  roomType: z.enum(["HOMEROOM", "MOVING_ELECTIVE", "SELF_STUDY"]),
  subjectName: z.string().min(1),
  subjectDept: z.string().default(""),
  homeroomClass: z.string().optional(),
  examineeCount: z.number().int().min(1),
  roomDeskCapacity: z.number().int().min(1),
});

const addExclusionSchema = z.object({
  kind: z.literal("add_exclusion"),
  planId: z.string().min(1),
  teacherId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  periods: z.array(z.number().int().min(1).max(6)).min(1),
  reason: z.string().min(1),
});

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const db = await readDatabase();
  const activePlan =
    db.examPlans.find((p) => p.id === searchParams.get("planId")) ?? db.examPlans[0];

  if (!activePlan) {
    return NextResponse.json({ error: "등록된 정기고사 계획이 없습니다." }, { status: 404 });
  }

  const sessions = db.examSessions
    .filter((s) => s.examPlanId === activePlan.id)
    .sort((a, b) => a.date.localeCompare(b.date) || a.period - b.period);

  const manualExclusions = db.examManualExclusions.filter(
    (m) => m.examPlanId === activePlan.id
  );

  const syncedExclusions = extractCollectionExclusions(
    db,
    activePlan.linkedExclusionCollectionId
  );

  let result = db.examResults.find((r) => r.examPlanId === activePlan.id);
  if (!result) {
    result = generateExamSchedule(db, activePlan, sessions, manualExclusions);
    db.examResults.push(result);
    await writeDatabase(db);
  }

  return NextResponse.json({
    plans: db.examPlans,
    activePlan,
    sessions,
    manualExclusions,
    syncedExclusions,
    result,
    exclusionCollections: db.collections
      .filter((c) => c.templateKey === "exam-proctor-exclusion")
      .map((c) => ({ id: c.id, title: c.title })),
    teachers: db.users
      .filter((u) => u.isActive && u.role !== "STAFF")
      .map((u) => ({ id: u.id, name: u.name, jobTitle: u.jobTitle })),
    subjects: db.orgUnits.filter((o) => o.type === "SUBJECT").map((o) => o.name),
    classes: db.orgUnits.filter((o) => o.type === "CLASS").map((o) => o.name),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const body = await request.json();
  const db = await readDatabase();

  if (body?.kind === "generate") {
    const parsed = generateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "배정 설정 값이 올바르지 않습니다." }, { status: 400 });
    }
    const plan = db.examPlans.find((p) => p.id === parsed.data.planId);
    if (!plan) return NextResponse.json({ error: "고사 계획을 찾을 수 없습니다." }, { status: 404 });

    if (parsed.data.proctorsPerRoom) plan.proctorsPerRoom = parsed.data.proctorsPerRoom;
    if (parsed.data.hallwayProctorsPerSlot !== undefined) {
      plan.hallwayProctorsPerSlot = parsed.data.hallwayProctorsPerSlot;
    }
    if (parsed.data.linkedExclusionCollectionId !== undefined) {
      plan.linkedExclusionCollectionId = parsed.data.linkedExclusionCollectionId || undefined;
    }

    const sessions = db.examSessions.filter((s) => s.examPlanId === plan.id);
    const manualExclusions = db.examManualExclusions.filter((m) => m.examPlanId === plan.id);
    const result = generateExamSchedule(db, plan, sessions, manualExclusions);

    const existingIdx = db.examResults.findIndex((r) => r.examPlanId === plan.id);
    if (existingIdx >= 0) db.examResults[existingIdx] = result;
    else db.examResults.push(result);

    appendAuditLog(
      db,
      user,
      "EXAM_SCHEDULE_GENERATED",
      "EXAM",
      plan.title,
      `시험실 ${result.assignments.length}건 자동 배정 (제외 연동 ${result.syncedExclusionsCount}건)`
    );
    await writeDatabase(db);
    return NextResponse.json({ plan, result });
  }

  if (user.role !== "ADMIN" && user.role !== "MANAGER") {
    return NextResponse.json({ error: "고사 일정·제외자 편집은 관리자·부장 전용입니다." }, { status: 403 });
  }

  if (body?.kind === "add_session") {
    const parsed = addSessionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "시험실 슬롯 입력 값이 올바르지 않습니다." }, { status: 400 });
    }
    const created: ExamSessionSlot = {
      id: `es-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      examPlanId: parsed.data.planId,
      date: parsed.data.date,
      period: parsed.data.period,
      grade: parsed.data.grade,
      roomName: parsed.data.roomName.trim(),
      roomType: parsed.data.roomType,
      subjectName: parsed.data.subjectName.trim(),
      subjectDept: parsed.data.subjectDept.trim(),
      homeroomClass: parsed.data.homeroomClass?.trim() || undefined,
      examineeCount: parsed.data.examineeCount,
      roomDeskCapacity: parsed.data.roomDeskCapacity,
    };
    db.examSessions.push(created);
    await writeDatabase(db);
    return NextResponse.json({ session: created }, { status: 201 });
  }

  if (body?.kind === "add_exclusion") {
    const parsed = addExclusionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "수동 제외 입력 값이 올바르지 않습니다." }, { status: 400 });
    }
    const teacher = db.users.find((u) => u.id === parsed.data.teacherId);
    if (!teacher) return NextResponse.json({ error: "교사를 찾을 수 없습니다." }, { status: 400 });

    const created: ExamManualExclusion = {
      id: `mex-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      examPlanId: parsed.data.planId,
      teacherId: teacher.id,
      teacherName: teacher.name,
      date: parsed.data.date,
      periods: parsed.data.periods,
      reason: parsed.data.reason.trim(),
    };
    db.examManualExclusions.push(created);
    await writeDatabase(db);
    return NextResponse.json({ exclusion: created }, { status: 201 });
  }

  return NextResponse.json({ error: "지원하지 않는 요청 유형입니다." }, { status: 400 });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (user.role !== "ADMIN" && user.role !== "MANAGER") {
    return NextResponse.json({ error: "삭제 권한이 없습니다." }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind");
  const id = searchParams.get("id");
  if (!kind || !id) return NextResponse.json({ error: "삭제 정보가 부족합니다." }, { status: 400 });

  const db = await readDatabase();
  if (kind === "session") {
    db.examSessions = db.examSessions.filter((s) => s.id !== id);
    await writeDatabase(db);
    return NextResponse.json({ ok: true });
  }
  if (kind === "exclusion") {
    db.examManualExclusions = db.examManualExclusions.filter((m) => m.id !== id);
    await writeDatabase(db);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "지원하지 않는 삭제 유형입니다." }, { status: 400 });
}
