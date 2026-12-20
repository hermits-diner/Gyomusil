import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { autoAssignCrossCheckers } from "@/lib/records/validator";
import { appendAuditLog, readDatabase, writeDatabase } from "@/lib/store/repository";
import type { RecordProgressItem } from "@/types/domain";

const createSchema = z.object({
  kind: z.literal("create"),
  grade: z.string().min(1),
  className: z.string().min(1),
  area: z.enum(["교과세특", "자율활동", "동아리활동", "진로활동", "행동특성", "개인별세특"]),
  subjectName: z.string().min(1),
  subjectDept: z.string().default("일반"),
  authorId: z.string().min(1),
  totalStudents: z.number().int().min(1).max(200),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const updateSchema = z.object({
  kind: z.literal("update"),
  id: z.string().min(1),
  completedStudents: z.number().int().min(0).optional(),
  status: z
    .enum(["NOT_STARTED", "IN_PROGRESS", "READY_FOR_CHECK", "CHECK_1_DONE", "NEEDS_FIX", "APPROVED"])
    .optional(),
  reviewNote: z.string().optional(),
  reviewer1Id: z.string().optional(),
  reviewer2Id: z.string().optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const db = await readDatabase();
  const items = db.recordProgressItems
    .slice()
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.className.localeCompare(b.className));

  const totalStudentsSum = items.reduce((acc, i) => acc + i.totalStudents, 0);
  const completedStudentsSum = items.reduce((acc, i) => acc + i.completedStudents, 0);

  return NextResponse.json({
    items,
    teachers: db.users
      .filter((u) => u.isActive && u.role !== "STAFF")
      .map((u) => ({
        id: u.id,
        name: u.name,
        jobTitle: u.jobTitle,
        subjectDept:
          db.orgUnits.find((o) => o.type === "SUBJECT" && u.orgUnitIds.includes(o.id))?.name ??
          "일반",
      })),
    summary: {
      totalItems: items.length,
      totalStudentsSum,
      completedStudentsSum,
      completionRate:
        totalStudentsSum > 0 ? Math.round((completedStudentsSum / totalStudentsSum) * 100) : 0,
      readyCount: items.filter((i) => i.status === "READY_FOR_CHECK").length,
      needsFixCount: items.filter((i) => i.status === "NEEDS_FIX").length,
      approvedCount: items.filter((i) => i.status === "APPROVED").length,
    },
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const body = await request.json();
  const db = await readDatabase();

  if (body?.kind === "auto_assign_reviewers") {
    const result = autoAssignCrossCheckers(db.recordProgressItems, db.users, db.orgUnits);
    appendAuditLog(
      db,
      user,
      "RECORDS_REVIEWERS_ASSIGNED",
      "RECORDS",
      "생기부 교차점검 짝 배정",
      `${result.updatedCount}건의 1·2차 점검자 자동 균등 배정`
    );
    await writeDatabase(db);
    return NextResponse.json(result);
  }

  if (body?.kind === "create") {
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "입력 값이 올바르지 않습니다." }, { status: 400 });
    }
    const author = db.users.find((u) => u.id === parsed.data.authorId);
    if (!author) return NextResponse.json({ error: "교사를 찾을 수 없습니다." }, { status: 400 });

    const item: RecordProgressItem = {
      id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      schoolId: db.school.id,
      grade: parsed.data.grade,
      className: parsed.data.className.trim(),
      area: parsed.data.area,
      subjectName: parsed.data.subjectName.trim(),
      subjectDept: parsed.data.subjectDept.trim() || "일반",
      authorId: author.id,
      authorName: author.name,
      totalStudents: parsed.data.totalStudents,
      completedStudents: 0,
      status: "NOT_STARTED",
      dueDate: parsed.data.dueDate,
      updatedAt: new Date().toISOString(),
    };
    db.recordProgressItems.unshift(item);
    appendAuditLog(
      db,
      user,
      "RECORD_ITEM_CREATED",
      "RECORDS",
      `${item.className} ${item.subjectName}`,
      `${item.area} 마감 항목 추가`
    );
    await writeDatabase(db);
    return NextResponse.json({ item }, { status: 201 });
  }

  if (body?.kind === "update") {
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "수정 값이 올바르지 않습니다." }, { status: 400 });
    }
    const item = db.recordProgressItems.find((i) => i.id === parsed.data.id);
    if (!item) return NextResponse.json({ error: "항목을 찾을 수 없습니다." }, { status: 404 });

    if (parsed.data.completedStudents !== undefined) {
      item.completedStudents = Math.min(item.totalStudents, Math.max(0, parsed.data.completedStudents));
    }
    if (parsed.data.status) item.status = parsed.data.status;
    if (parsed.data.reviewNote !== undefined) item.reviewNote = parsed.data.reviewNote.trim();
    if (parsed.data.reviewer1Id) {
      const r1 = db.users.find((u) => u.id === parsed.data.reviewer1Id);
      if (r1) {
        item.reviewer1Id = r1.id;
        item.reviewer1Name = r1.name;
      }
    }
    if (parsed.data.reviewer2Id) {
      const r2 = db.users.find((u) => u.id === parsed.data.reviewer2Id);
      if (r2) {
        item.reviewer2Id = r2.id;
        item.reviewer2Name = r2.name;
      }
    }
    item.updatedAt = new Date().toISOString();

    appendAuditLog(
      db,
      user,
      "RECORD_ITEM_UPDATED",
      "RECORDS",
      `${item.className} ${item.subjectName}`,
      `상태: ${item.status}, 입력: ${item.completedStudents}/${item.totalStudents}`
    );
    await writeDatabase(db);
    return NextResponse.json({ item });
  }

  return NextResponse.json({ error: "지원하지 않는 요청 유형입니다." }, { status: 400 });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID가 필요합니다." }, { status: 400 });

  const db = await readDatabase();
  const target = db.recordProgressItems.find((i) => i.id === id);
  if (!target) return NextResponse.json({ error: "항목을 찾을 수 없습니다." }, { status: 404 });
  if (user.role !== "ADMIN" && user.role !== "MANAGER" && target.authorId !== user.id) {
    return NextResponse.json({ error: "삭제 권한이 없습니다." }, { status: 403 });
  }
  db.recordProgressItems = db.recordProgressItems.filter((i) => i.id !== id);
  appendAuditLog(
    db,
    user,
    "RECORD_ITEM_DELETED",
    "RECORDS",
    `${target.className} ${target.subjectName}`,
    "생기부 마감 항목 삭제"
  );
  await writeDatabase(db);
  return NextResponse.json({ ok: true });
}
