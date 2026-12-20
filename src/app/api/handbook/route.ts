import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { appendAuditLog, readDatabase, writeDatabase } from "@/lib/store/repository";
import type { HandbookTask, HandoverNote } from "@/types/domain";

const createTaskSchema = z.object({
  kind: z.literal("create_task"),
  month: z.number().int().min(1).max(12),
  deptName: z.string().min(1),
  title: z.string().min(2),
  description: z.string().default(""),
  linkedPath: z.string().optional(),
  isOnboarding: z.boolean().default(false),
});

const upsertNoteSchema = z.object({
  kind: z.literal("upsert_note"),
  id: z.string().optional(),
  deptName: z.string().min(1),
  roleTag: z.string().min(1),
  title: z.string().min(2),
  content: z.string().min(5),
  tipsRaw: z.string().default(""),
});

const ACADEMIC_MONTH_ORDER = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2];

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const db = await readDatabase();
  const tasks = db.handbookTasks
    .slice()
    .sort(
      (a, b) =>
        ACADEMIC_MONTH_ORDER.indexOf(a.month) - ACADEMIC_MONTH_ORDER.indexOf(b.month)
    );
  return NextResponse.json({
    tasks,
    notes: db.handoverNotes.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    departments: db.orgUnits.filter((o) => o.type === "DEPT").map((o) => o.name),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const body = await request.json();
  const db = await readDatabase();

  if (body?.kind === "toggle_task") {
    const task = db.handbookTasks.find((t) => t.id === body.id);
    if (!task) return NextResponse.json({ error: "업무 항목을 찾을 수 없습니다." }, { status: 404 });
    task.completed = !task.completed;
    if (task.completed) {
      task.completedBy = user.name;
      task.completedAt = new Date().toISOString();
    } else {
      task.completedBy = undefined;
      task.completedAt = undefined;
    }
    appendAuditLog(
      db,
      user,
      "HANDBOOK_TASK_TOGGLED",
      "HANDBOOK",
      `${task.month}월 ${task.title}`,
      task.completed ? "완료 체크" : "완료 해제"
    );
    await writeDatabase(db);
    return NextResponse.json({ task });
  }

  if (body?.kind === "create_task") {
    const parsed = createTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "입력 값이 올바르지 않습니다." }, { status: 400 });
    }
    const task: HandbookTask = {
      id: `hb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      schoolId: db.school.id,
      month: parsed.data.month,
      deptName: parsed.data.deptName.trim(),
      title: parsed.data.title.trim(),
      description: parsed.data.description.trim(),
      linkedPath: parsed.data.linkedPath?.trim() || undefined,
      isOnboarding: parsed.data.isOnboarding,
      completed: false,
    };
    db.handbookTasks.push(task);
    appendAuditLog(
      db,
      user,
      "HANDBOOK_TASK_CREATED",
      "HANDBOOK",
      `${task.month}월 ${task.title}`,
      task.deptName
    );
    await writeDatabase(db);
    return NextResponse.json({ task }, { status: 201 });
  }

  if (body?.kind === "upsert_note") {
    const parsed = upsertNoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "인수인계 노트 입력 값이 올바르지 않습니다." }, { status: 400 });
    }
    const tips = parsed.data.tipsRaw
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const now = new Date().toISOString();
    if (parsed.data.id) {
      const existing = db.handoverNotes.find((n) => n.id === parsed.data.id);
      if (existing) {
        existing.deptName = parsed.data.deptName.trim();
        existing.roleTag = parsed.data.roleTag.trim();
        existing.title = parsed.data.title.trim();
        existing.content = parsed.data.content.trim();
        existing.tips = tips;
        existing.authorName = user.name;
        existing.updatedAt = now;
        appendAuditLog(db, user, "HANDOVER_NOTE_UPDATED", "HANDBOOK", existing.title, existing.deptName);
        await writeDatabase(db);
        return NextResponse.json({ note: existing });
      }
    }
    const note: HandoverNote = {
      id: `ho-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      schoolId: db.school.id,
      deptName: parsed.data.deptName.trim(),
      roleTag: parsed.data.roleTag.trim(),
      title: parsed.data.title.trim(),
      content: parsed.data.content.trim(),
      tips,
      authorName: user.name,
      updatedAt: now,
    };
    db.handoverNotes.unshift(note);
    appendAuditLog(db, user, "HANDOVER_NOTE_CREATED", "HANDBOOK", note.title, note.deptName);
    await writeDatabase(db);
    return NextResponse.json({ note }, { status: 201 });
  }

  return NextResponse.json({ error: "지원하지 않는 요청 유형입니다." }, { status: 400 });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind");
  const id = searchParams.get("id");
  if (!kind || !id) return NextResponse.json({ error: "ID가 필요합니다." }, { status: 400 });

  const db = await readDatabase();
  if (kind === "task") {
    db.handbookTasks = db.handbookTasks.filter((t) => t.id !== id);
  } else if (kind === "note") {
    db.handoverNotes = db.handoverNotes.filter((n) => n.id !== id);
  } else {
    return NextResponse.json({ error: "지원하지 않는 삭제 유형입니다." }, { status: 400 });
  }
  await writeDatabase(db);
  return NextResponse.json({ ok: true });
}
