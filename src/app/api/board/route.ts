import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { readDatabase, writeDatabase } from "@/lib/store/repository";
import type { NoticeTargetPreset, StaffNotice, StaffUser, StudentBriefing } from "@/types/domain";

const createNoticeSchema = z.object({
  kind: z.literal("notice"),
  deptName: z.string().min(1, "작성 부서를 선택하세요."),
  title: z.string().min(2, "공지 제목을 2자 이상 입력하세요."),
  content: z.string().min(2, "공지 내용을 입력하세요."),
  isPinned: z.boolean().default(false),
  requireAck: z.boolean().default(false),
  targetPreset: z
    .enum(["ALL_STAFF", "ALL_TEACHERS", "HOMEROOM_TEACHERS", "MANAGERS"])
    .default("ALL_STAFF"),
  autoAckAuthor: z.boolean().default(true),
});

const ackSchema = z.object({
  kind: z.literal("ack"),
  noticeId: z.string().min(1),
});

const createBriefingSchema = z.object({
  kind: z.literal("briefing"),
  briefingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "날짜 형식(YYYY-MM-DD)이 올바르지 않습니다."),
  gradeScope: z.enum(["전체", "1학년", "2학년", "3학년"]).default("전체"),
  deptName: z.string().min(1, "작성 부서를 선택하세요."),
  title: z.string().min(2, "안내 제목을 입력하세요."),
  content: z.string().min(2, "전달 내용을 입력하세요."),
});

function resolveNoticeTargetUsers(
  users: StaffUser[],
  orgUnits: { id: string; type: string; name: string }[],
  preset: NoticeTargetPreset
): string[] {
  const active = users.filter((u) => u.isActive);
  if (preset === "ALL_STAFF") return active.map((u) => u.id);
  if (preset === "ALL_TEACHERS") return active.filter((u) => u.role !== "STAFF").map((u) => u.id);
  if (preset === "MANAGERS") {
    return active.filter((u) => u.role === "ADMIN" || u.role === "MANAGER").map((u) => u.id);
  }
  const homeroomRole = orgUnits.find((o) => o.type === "ROLE" && o.name.includes("담임"));
  const classIds = new Set(orgUnits.filter((o) => o.type === "CLASS").map((o) => o.id));
  return active
    .filter(
      (u) =>
        (homeroomRole && u.orgUnitIds.includes(homeroomRole.id)) ||
        u.orgUnitIds.some((id) => classIds.has(id))
    )
    .map((u) => u.id);
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const db = await readDatabase();
  const userById = new Map(db.users.map((u) => [u.id, u]));
  const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;

  const notices = db.notices
    .slice()
    .sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    })
    .map((n) => {
      const ackedSet = new Set(n.acks.map((a) => a.userId));
      const targetUsers = n.targetUserIds
        .map((id) => userById.get(id))
        .filter((u): u is StaffUser => Boolean(u && u.isActive));
      const unackedNames = targetUsers
        .filter((u) => !ackedSet.has(u.id))
        .map((u) => u.name);
      const isTargetedToMe = n.targetUserIds.includes(user.id);
      const isAckedByMe = ackedSet.has(user.id);

      const reminderText = [
        `[교무실 필독 공지 확인 요청] ${n.title}`,
        `- 작성 부서: ${n.deptName}`,
        `- 미확인 (${unackedNames.length}명): ${unackedNames.length > 0 ? unackedNames.join(", ") : "없음"}`,
        `- 확인 링크: ${origin}/board`,
      ].join("\n");

      return {
        ...n,
        ackedCount: targetUsers.filter((u) => ackedSet.has(u.id)).length,
        totalTargets: targetUsers.length,
        isAckedByMe,
        isTargetedToMe,
        unackedNames,
        reminderText,
        canDelete: user.role === "ADMIN" || n.authorId === user.id,
      };
    });

  const studentBriefings = db.studentBriefings
    .slice()
    .sort((a, b) => {
      const dateCmp = b.briefingDate.localeCompare(a.briefingDate);
      if (dateCmp !== 0) return dateCmp;
      return b.createdAt.localeCompare(a.createdAt);
    })
    .map((b) => ({
      ...b,
      canDelete: user.role === "ADMIN" || b.authorId === user.id,
    }));

  const departments = db.orgUnits
    .filter((o) => o.type === "DEPT")
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((o) => o.name);

  return NextResponse.json({
    notices,
    studentBriefings,
    departments,
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const body = await request.json();
  const db = await readDatabase();
  const now = new Date().toISOString();

  if (body?.kind === "ack") {
    const parsed = ackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "확인할 공지 ID가 올바르지 않습니다." }, { status: 400 });
    }
    const notice = db.notices.find((n) => n.id === parsed.data.noticeId);
    if (!notice) {
      return NextResponse.json({ error: "공지를 찾을 수 없습니다." }, { status: 404 });
    }
    if (!notice.acks.some((a) => a.userId === user.id)) {
      notice.acks.push({
        userId: user.id,
        userName: user.name,
        ackedAt: now,
      });
      await writeDatabase(db);
    }
    return NextResponse.json({ ok: true, noticeId: notice.id, ackedAt: now });
  }

  if (body?.kind === "notice") {
    const parsed = createNoticeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "공지 입력 오류" },
        { status: 400 }
      );
    }
    const targetUserIds = resolveNoticeTargetUsers(
      db.users,
      db.orgUnits,
      parsed.data.targetPreset
    );
    const created: StaffNotice = {
      id: `notice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      schoolId: db.school.id,
      deptName: parsed.data.deptName.trim(),
      authorId: user.id,
      authorName: user.name,
      title: parsed.data.title.trim(),
      content: parsed.data.content.trim(),
      isPinned: parsed.data.isPinned,
      requireAck: parsed.data.requireAck,
      targetPreset: parsed.data.targetPreset,
      targetUserIds,
      acks:
        parsed.data.requireAck && parsed.data.autoAckAuthor && targetUserIds.includes(user.id)
          ? [{ userId: user.id, userName: user.name, ackedAt: now }]
          : [],
      createdAt: now,
    };
    db.notices.unshift(created);
    await writeDatabase(db);
    return NextResponse.json({ notice: created }, { status: 201 });
  }

  if (body?.kind === "briefing") {
    const parsed = createBriefingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "안내 입력 오류" },
        { status: 400 }
      );
    }
    const created: StudentBriefing = {
      id: `brief-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      schoolId: db.school.id,
      briefingDate: parsed.data.briefingDate,
      gradeScope: parsed.data.gradeScope,
      deptName: parsed.data.deptName.trim(),
      authorId: user.id,
      authorName: user.name,
      title: parsed.data.title.trim(),
      content: parsed.data.content.trim(),
      createdAt: now,
    };
    db.studentBriefings.unshift(created);
    await writeDatabase(db);
    return NextResponse.json({ briefing: created }, { status: 201 });
  }

  return NextResponse.json({ error: "지원하지 않는 요청 유형입니다." }, { status: 400 });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind");
  const id = searchParams.get("id");
  if (!kind || !id) {
    return NextResponse.json({ error: "삭제 대상 정보가 부족합니다." }, { status: 400 });
  }

  const db = await readDatabase();
  if (kind === "notice") {
    const target = db.notices.find((n) => n.id === id);
    if (!target) return NextResponse.json({ error: "공지를 찾을 수 없습니다." }, { status: 404 });
    if (user.role !== "ADMIN" && target.authorId !== user.id) {
      return NextResponse.json({ error: "작성자 또는 관리자만 삭제할 수 있습니다." }, { status: 403 });
    }
    db.notices = db.notices.filter((n) => n.id !== id);
    await writeDatabase(db);
    return NextResponse.json({ ok: true });
  }

  if (kind === "briefing") {
    const target = db.studentBriefings.find((b) => b.id === id);
    if (!target) return NextResponse.json({ error: "안내를 찾을 수 없습니다." }, { status: 404 });
    if (user.role !== "ADMIN" && target.authorId !== user.id) {
      return NextResponse.json({ error: "작성자 또는 관리자만 삭제할 수 있습니다." }, { status: 403 });
    }
    db.studentBriefings = db.studentBriefings.filter((b) => b.id !== id);
    await writeDatabase(db);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "지원하지 않는 삭제 유형입니다." }, { status: 400 });
}
