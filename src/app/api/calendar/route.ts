import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getLatestWeeklyCollectionId, getUnifiedCalendarEvents } from "@/lib/calendar/aggregate";
import { readDatabase, writeDatabase } from "@/lib/store/repository";
import type { CalendarEvent } from "@/types/domain";

const createEventSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "시작일(YYYY-MM-DD)이 올바르지 않습니다."),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  timeOrPeriod: z.string().optional(),
  deptName: z.string().min(1, "부서 또는 분류를 입력하세요."),
  title: z.string().min(2, "일정명을 2자 이상 입력하세요."),
  audience: z.string().optional(),
  place: z.string().optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const db = await readDatabase();
  const events = getUnifiedCalendarEvents(db);
  const departments = Array.from(
    new Set([
      "학사일정",
      ...db.orgUnits
        .filter((o) => o.type === "DEPT")
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((o) => o.name),
      ...events.map((e) => e.deptName),
    ])
  );

  return NextResponse.json({
    events,
    departments,
    latestWeeklyCollectionId: getLatestWeeklyCollectionId(db),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const body = await request.json();
  const parsed = createEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "일정 입력 오류" },
      { status: 400 }
    );
  }

  const db = await readDatabase();
  const created: CalendarEvent = {
    id: `cal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    schoolId: db.school.id,
    date: parsed.data.date,
    endDate: parsed.data.endDate ? parsed.data.endDate : undefined,
    timeOrPeriod: parsed.data.timeOrPeriod?.trim() || undefined,
    deptName: parsed.data.deptName.trim(),
    title: parsed.data.title.trim(),
    audience: parsed.data.audience?.trim() || undefined,
    place: parsed.data.place?.trim() || undefined,
    source: "MANUAL",
    authorName: user.name,
    createdAt: new Date().toISOString(),
  };

  db.calendarEvents.push(created);
  await writeDatabase(db);
  return NextResponse.json({ event: created }, { status: 201 });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "삭제할 일정 ID가 필요합니다." }, { status: 400 });

  const db = await readDatabase();
  const target = db.calendarEvents.find((e) => e.id === id);
  if (!target) {
    return NextResponse.json(
      { error: "직접 등록한 일정만 삭제할 수 있습니다. 주간업무 연동 일정은 원본 취합에서 수정하세요." },
      { status: 404 }
    );
  }
  if (user.role !== "ADMIN" && target.authorName !== user.name) {
    return NextResponse.json({ error: "작성자 또는 관리자만 삭제할 수 있습니다." }, { status: 403 });
  }

  db.calendarEvents = db.calendarEvents.filter((e) => e.id !== id);
  await writeDatabase(db);
  return NextResponse.json({ ok: true });
}
