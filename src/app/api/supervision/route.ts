import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { appendAuditLog, readDatabase, writeDatabase } from "@/lib/store/repository";
import type { SupervisionSlot, SupervisionSwapRequest, SupervisionType } from "@/types/domain";
import type { SupervisionFairnessRow } from "@/lib/excel/supervision";

const createSlotSchema = z.object({
  kind: z.literal("slot"),
  type: z.enum(["야간자율학습", "급식지도", "공강지도"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  periodLabel: z.string().min(1),
  location: z.string().min(1),
  teacherId: z.string().min(1),
  isHolidayEve: z.boolean().optional(),
  note: z.string().optional(),
});

const swapRequestSchema = z.object({
  kind: z.literal("swap_request"),
  slotId: z.string().min(1),
  targetSlotId: z.string().optional().or(z.literal("")),
  toTeacherId: z.string().min(1),
  reason: z.string().min(2, "교체 요청 사유를 입력하세요."),
});

const swapResolveSchema = z.object({
  kind: z.literal("swap_resolve"),
  swapId: z.string().min(1),
  action: z.enum(["APPROVE", "REJECT"]),
});

const TYPES: SupervisionType[] = ["야간자율학습", "급식지도", "공강지도"];

function computeFairnessByType(
  slots: SupervisionSlot[],
  users: { id: string; name: string; role: string; isActive: boolean }[]
): Record<SupervisionType, SupervisionFairnessRow[]> {
  const teachers = users.filter((u) => u.isActive && u.role !== "STAFF");
  const result = {} as Record<SupervisionType, SupervisionFairnessRow[]>;

  for (const type of TYPES) {
    const map = new Map<string, SupervisionFairnessRow>();
    for (const t of teachers) {
      map.set(t.id, {
        teacherId: t.id,
        teacherName: t.name,
        weekdayCount: 0,
        holidayEveCount: 0,
        totalCount: 0,
      });
    }
    for (const s of slots) {
      if (s.type !== type) continue;
      let row = map.get(s.teacherId);
      if (!row) {
        row = {
          teacherId: s.teacherId,
          teacherName: s.teacherName,
          weekdayCount: 0,
          holidayEveCount: 0,
          totalCount: 0,
        };
        map.set(s.teacherId, row);
      }
      if (s.isHolidayEve) row.holidayEveCount += 1;
      else row.weekdayCount += 1;
      row.totalCount += 1;
    }
    result[type] = Array.from(map.values()).sort(
      (a, b) =>
        b.holidayEveCount - a.holidayEveCount ||
        b.totalCount - a.totalCount ||
        a.teacherName.localeCompare(b.teacherName, "ko-KR")
    );
  }
  return result;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const db = await readDatabase();
  const slots = db.supervisionSlots.slice().sort((a, b) => a.date.localeCompare(b.date));
  const fairnessByType = computeFairnessByType(slots, db.users);

  return NextResponse.json({
    slots,
    swaps: db.supervisionSwaps
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    fairnessByType,
    users: db.users
      .filter((u) => u.isActive && u.role !== "STAFF")
      .map((u) => ({ id: u.id, name: u.name, jobTitle: u.jobTitle })),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const body = await request.json();
  const db = await readDatabase();

  if (body?.kind === "slot") {
    if (user.role !== "ADMIN" && user.role !== "MANAGER") {
      return NextResponse.json({ error: "감독 배정 추가는 관리자·부장 전용입니다." }, { status: 403 });
    }
    const parsed = createSlotSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "감독 배정 입력 값이 올바르지 않습니다." }, { status: 400 });
    }
    const teacher = db.users.find((u) => u.id === parsed.data.teacherId);
    if (!teacher) return NextResponse.json({ error: "선택한 교사를 찾을 수 없습니다." }, { status: 400 });

    const dayOfWeek = new Date(`${parsed.data.date}T00:00:00`).getDay();
    const isHolidayEve =
      parsed.data.isHolidayEve !== undefined ? parsed.data.isHolidayEve : dayOfWeek === 5;

    const created: SupervisionSlot = {
      id: `sup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      schoolId: db.school.id,
      type: parsed.data.type,
      date: parsed.data.date,
      periodLabel: parsed.data.periodLabel.trim(),
      location: parsed.data.location.trim(),
      teacherId: teacher.id,
      teacherName: teacher.name,
      isHolidayEve,
      note: parsed.data.note?.trim() || undefined,
    };
    db.supervisionSlots.push(created);
    await writeDatabase(db);
    return NextResponse.json({ slot: created }, { status: 201 });
  }

  if (body?.kind === "swap_request") {
    const parsed = swapRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "맞교환 요청 입력 오류" },
        { status: 400 }
      );
    }
    const slot = db.supervisionSlots.find((s) => s.id === parsed.data.slotId);
    const toTeacher = db.users.find((u) => u.id === parsed.data.toTeacherId);
    if (!slot || !toTeacher) {
      return NextResponse.json({ error: "감독 일정 또는 대상 교사를 찾을 수 없습니다." }, { status: 404 });
    }
    if (slot.teacherId !== user.id && user.role !== "ADMIN") {
      return NextResponse.json({ error: "본인 감독 일정만 교체 요청할 수 있습니다." }, { status: 403 });
    }
    const created: SupervisionSwapRequest = {
      id: `swap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      schoolId: db.school.id,
      slotId: slot.id,
      targetSlotId: parsed.data.targetSlotId || undefined,
      fromTeacherId: slot.teacherId,
      fromTeacherName: slot.teacherName,
      toTeacherId: toTeacher.id,
      toTeacherName: toTeacher.name,
      reason: parsed.data.reason.trim(),
      status: "PENDING",
      createdAt: new Date().toISOString(),
    };
    db.supervisionSwaps.unshift(created);
    await writeDatabase(db);
    return NextResponse.json({ swap: created }, { status: 201 });
  }

  if (body?.kind === "swap_resolve") {
    const parsed = swapResolveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "처리 요청 값이 올바르지 않습니다." }, { status: 400 });
    }
    const swap = db.supervisionSwaps.find((sw) => sw.id === parsed.data.swapId);
    if (!swap) return NextResponse.json({ error: "교체 요청을 찾을 수 없습니다." }, { status: 404 });
    if (swap.status !== "PENDING") {
      return NextResponse.json({ error: "이미 처리된 요청입니다." }, { status: 400 });
    }
    const canResolve =
      swap.toTeacherId === user.id || user.role === "ADMIN" || user.role === "MANAGER";
    if (!canResolve) {
      return NextResponse.json({ error: "교체 대상 교사 또는 관리자만 승인/반려할 수 있습니다." }, { status: 403 });
    }

    swap.status = parsed.data.action === "APPROVE" ? "APPROVED" : "REJECTED";
    swap.resolvedAt = new Date().toISOString();

    if (swap.status === "APPROVED") {
      const fromSlot = db.supervisionSlots.find((s) => s.id === swap.slotId);
      const targetSlot = swap.targetSlotId
        ? db.supervisionSlots.find((s) => s.id === swap.targetSlotId)
        : undefined;
      if (fromSlot) {
        fromSlot.teacherId = swap.toTeacherId;
        fromSlot.teacherName = swap.toTeacherName;
      }
      if (targetSlot) {
        targetSlot.teacherId = swap.fromTeacherId;
        targetSlot.teacherName = swap.fromTeacherName;
      }
    }

    appendAuditLog(
      db,
      user,
      swap.status === "APPROVED" ? "SUPERVISION_SWAP_APPROVED" : "SUPERVISION_SWAP_REJECTED",
      "SUPERVISION",
      `${swap.fromTeacherName} → ${swap.toTeacherName}`,
      `감독 교체 ${swap.status === "APPROVED" ? "승인" : "반려"} (${swap.reason})`
    );
    await writeDatabase(db);
    return NextResponse.json({ swap });
  }

  return NextResponse.json({ error: "지원하지 않는 요청 유형입니다." }, { status: 400 });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (user.role !== "ADMIN" && user.role !== "MANAGER") {
    return NextResponse.json({ error: "감독 삭제는 관리자·부장 전용입니다." }, { status: 403 });
  }
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID가 필요합니다." }, { status: 400 });

  const db = await readDatabase();
  db.supervisionSlots = db.supervisionSlots.filter((s) => s.id !== id);
  await writeDatabase(db);
  return NextResponse.json({ ok: true });
}
