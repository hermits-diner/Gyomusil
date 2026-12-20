import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import {
  computeCreditSupportSummary,
  syncCreditSessionToAllowance,
} from "@/lib/credit-support/sync";
import { appendAuditLog, readDatabase, writeDatabase } from "@/lib/store/repository";
import type { CreditSupportProgram, CreditSupportSession } from "@/types/domain";

const createProgramSchema = z.object({
  kind: z.literal("create_program"),
  grade: z.string().min(1),
  subjectName: z.string().min(1),
  subjectDept: z.string().default("일반"),
  type: z.enum(["예방지도", "보충지도"]),
  teacherId: z.string().min(1),
  requiredHours: z.number().int().min(1).max(30),
  targetCodesRaw: z.string().min(1),
});

const addSessionSchema = z.object({
  kind: z.literal("add_session"),
  programId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{1,2}:\d{2}$/),
  endTime: z.string().regex(/^\d{1,2}:\d{2}$/),
  topic: z.string().min(1),
  attendedCount: z.number().int().min(0).default(0),
  status: z.enum(["SCHEDULED", "DONE", "CANCELLED"]).default("SCHEDULED"),
  note: z.string().optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const db = await readDatabase();
  const programs = db.creditSupportPrograms;
  return NextResponse.json({
    programs,
    summary: computeCreditSupportSummary(programs),
    teachers: db.users
      .filter((u) => u.isActive && u.role !== "STAFF")
      .map((u) => ({
        id: u.id,
        name: u.name,
        subjectDept:
          db.orgUnits.find((o) => o.type === "SUBJECT" && u.orgUnitIds.includes(o.id))?.name ??
          "일반",
      })),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const body = await request.json();
  const db = await readDatabase();

  if (body?.kind === "create_program") {
    const parsed = createProgramSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "입력 값이 올바르지 않습니다." }, { status: 400 });
    }
    const teacher = db.users.find((u) => u.id === parsed.data.teacherId);
    if (!teacher) return NextResponse.json({ error: "교사를 찾을 수 없습니다." }, { status: 400 });

    const codes = Array.from(
      new Set(
        parsed.data.targetCodesRaw
          .split(/[,\s]+/)
          .map((c) => c.trim())
          .filter(Boolean)
      )
    );
    const now = new Date().toISOString();
    const program: CreditSupportProgram = {
      id: `cs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      schoolId: db.school.id,
      grade: parsed.data.grade,
      subjectName: parsed.data.subjectName.trim(),
      subjectDept: parsed.data.subjectDept.trim() || "일반",
      type: parsed.data.type,
      teacherId: teacher.id,
      teacherName: teacher.name,
      requiredHours: parsed.data.requiredHours,
      targetStudentCodes: codes,
      completedStudentCodes: [],
      status: "PLANNED",
      sessions: [],
      createdAt: now,
      updatedAt: now,
    };
    db.creditSupportPrograms.unshift(program);
    appendAuditLog(
      db,
      user,
      "CREDIT_SUPPORT_PROGRAM_CREATED",
      "CREDIT_SUPPORT",
      `${program.grade} ${program.subjectName} (${program.type})`,
      `대상 ${codes.length}명(비식별), 기준 ${program.requiredHours}시수`
    );
    await writeDatabase(db);
    return NextResponse.json({ program }, { status: 201 });
  }

  if (body?.kind === "add_session") {
    const parsed = addSessionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "차시 입력 값이 올바르지 않습니다." }, { status: 400 });
    }
    const program = db.creditSupportPrograms.find((p) => p.id === parsed.data.programId);
    if (!program) return NextResponse.json({ error: "지도반을 찾을 수 없습니다." }, { status: 404 });

    const session: CreditSupportSession = {
      id: `css-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: parsed.data.date,
      startTime: parsed.data.startTime,
      endTime: parsed.data.endTime,
      topic: parsed.data.topic.trim(),
      attendedCount: parsed.data.attendedCount,
      targetCount: program.targetStudentCodes.length,
      status: parsed.data.status,
      note: parsed.data.note?.trim() || undefined,
    };
    program.sessions.push(session);
    if (session.status === "DONE") {
      syncCreditSessionToAllowance(db, program, session);
    }
    const doneCnt = program.sessions.filter((s) => s.status === "DONE").length;
    program.status =
      doneCnt >= program.requiredHours
        ? "COMPLETED"
        : doneCnt > 0
        ? "IN_PROGRESS"
        : "PLANNED";
    program.updatedAt = new Date().toISOString();

    appendAuditLog(
      db,
      user,
      "CREDIT_SUPPORT_SESSION_ADDED",
      "CREDIT_SUPPORT",
      program.subjectName,
      `${session.date} ${session.topic} (${session.status})`
    );
    await writeDatabase(db);
    return NextResponse.json({ session, program }, { status: 201 });
  }

  if (body?.kind === "update_session_status") {
    const program = db.creditSupportPrograms.find((p) => p.id === body.programId);
    const session = program?.sessions.find((s) => s.id === body.sessionId);
    if (!program || !session) {
      return NextResponse.json({ error: "차시를 찾을 수 없습니다." }, { status: 404 });
    }
    const status = body.status as CreditSupportSession["status"];
    if (!["SCHEDULED", "DONE", "CANCELLED"].includes(status)) {
      return NextResponse.json({ error: "유효하지 않은 상태입니다." }, { status: 400 });
    }
    session.status = status;
    if (status === "DONE" && session.attendedCount === 0) {
      session.attendedCount = session.targetCount;
    }
    syncCreditSessionToAllowance(db, program, session);

    const doneCnt = program.sessions.filter((s) => s.status === "DONE").length;
    program.status =
      doneCnt >= program.requiredHours
        ? "COMPLETED"
        : doneCnt > 0
        ? "IN_PROGRESS"
        : "PLANNED";
    program.updatedAt = new Date().toISOString();

    appendAuditLog(
      db,
      user,
      "CREDIT_SUPPORT_SESSION_UPDATED",
      "CREDIT_SUPPORT",
      program.subjectName,
      `${session.topic} → ${status}${session.linkedAllowanceActivityId ? " (최성보 수당 연동)" : ""}`
    );
    await writeDatabase(db);
    return NextResponse.json({ session, program });
  }

  if (body?.kind === "toggle_student_complete") {
    const program = db.creditSupportPrograms.find((p) => p.id === body.programId);
    if (!program) return NextResponse.json({ error: "지도반을 찾을 수 없습니다." }, { status: 404 });
    const code = String(body.studentCode ?? "");
    if (!program.targetStudentCodes.includes(code)) {
      return NextResponse.json({ error: "해당 비식별 코드가 없습니다." }, { status: 400 });
    }
    if (program.completedStudentCodes.includes(code)) {
      program.completedStudentCodes = program.completedStudentCodes.filter((c) => c !== code);
    } else {
      program.completedStudentCodes.push(code);
    }
    program.updatedAt = new Date().toISOString();
    await writeDatabase(db);
    return NextResponse.json({ program });
  }

  return NextResponse.json({ error: "지원하지 않는 요청 유형입니다." }, { status: 400 });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind") ?? "program";
  const db = await readDatabase();

  if (kind === "session") {
    const programId = searchParams.get("programId");
    const sessionId = searchParams.get("sessionId");
    const program = db.creditSupportPrograms.find((p) => p.id === programId);
    const session = program?.sessions.find((s) => s.id === sessionId);
    if (!program || !session) return NextResponse.json({ error: "차시를 찾을 수 없습니다." }, { status: 404 });
    if (session.linkedAllowanceActivityId) {
      db.allowanceActivities = db.allowanceActivities.filter(
        (a) => a.id !== session.linkedAllowanceActivityId
      );
    }
    program.sessions = program.sessions.filter((s) => s.id !== sessionId);
    await writeDatabase(db);
    return NextResponse.json({ ok: true });
  }

  const id = searchParams.get("id");
  const target = db.creditSupportPrograms.find((p) => p.id === id);
  if (!target) return NextResponse.json({ error: "지도반을 찾을 수 없습니다." }, { status: 404 });
  const linkedIds = new Set(
    target.sessions.map((s) => s.linkedAllowanceActivityId).filter(Boolean)
  );
  if (linkedIds.size > 0) {
    db.allowanceActivities = db.allowanceActivities.filter((a) => !linkedIds.has(a.id));
  }
  db.creditSupportPrograms = db.creditSupportPrograms.filter((p) => p.id !== id);
  appendAuditLog(
    db,
    user,
    "CREDIT_SUPPORT_PROGRAM_DELETED",
    "CREDIT_SUPPORT",
    `${target.grade} ${target.subjectName}`,
    "최성보 지도반 삭제"
  );
  await writeDatabase(db);
  return NextResponse.json({ ok: true });
}
