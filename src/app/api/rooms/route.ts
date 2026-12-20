import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { readDatabase, writeDatabase } from "@/lib/store/repository";
import type { RoomReservation, SpecialRoom } from "@/types/domain";

const createRoomSchema = z.object({
  kind: z.literal("room"),
  name: z.string().min(1, "특별실/기자재명을 입력하세요."),
  category: z.enum(["특별실", "교과교실", "공용기자재"]),
  location: z.string().default(""),
  capacity: z.number().min(1).default(30),
  managerName: z.string().default(""),
  note: z.string().optional(),
});

const reserveSchema = z.object({
  kind: z.literal("reserve"),
  roomId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  period: z.number().int().min(1).max(8),
  deptOrClass: z.string().min(1, "학급 또는 부서를 입력하세요."),
  purpose: z.string().min(1, "사용 목적을 입력하세요."),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const db = await readDatabase();
  return NextResponse.json({
    rooms: db.specialRooms,
    reservations: db.roomReservations,
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const body = await request.json();
  const db = await readDatabase();

  if (body?.kind === "room") {
    if (user.role !== "ADMIN") {
      return NextResponse.json({ error: "특별실/기자재 등록은 관리자 전용입니다." }, { status: 403 });
    }
    const parsed = createRoomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "공간 입력 오류" },
        { status: 400 }
      );
    }
    const created: SpecialRoom = {
      id: `room-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      schoolId: db.school.id,
      name: parsed.data.name.trim(),
      category: parsed.data.category,
      location: parsed.data.location.trim(),
      capacity: parsed.data.capacity,
      managerName: parsed.data.managerName.trim() || user.name,
      note: parsed.data.note?.trim() || undefined,
    };
    db.specialRooms.push(created);
    await writeDatabase(db);
    return NextResponse.json({ room: created }, { status: 201 });
  }

  if (body?.kind === "reserve") {
    const parsed = reserveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "예약 입력 오류" },
        { status: 400 }
      );
    }

    const room = db.specialRooms.find((r) => r.id === parsed.data.roomId);
    if (!room) {
      return NextResponse.json({ error: "선택한 특별실/기자재를 찾을 수 없습니다." }, { status: 404 });
    }

    const conflict = db.roomReservations.find(
      (res) =>
        res.roomId === parsed.data.roomId &&
        res.date === parsed.data.date &&
        res.period === parsed.data.period
    );
    if (conflict) {
      return NextResponse.json(
        {
          error: `이미 ${conflict.teacherName} 선생님(${conflict.deptOrClass} · ${conflict.purpose})이 예약한 교시입니다.`,
          conflict,
        },
        { status: 409 }
      );
    }

    const created: RoomReservation = {
      id: `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      schoolId: db.school.id,
      roomId: parsed.data.roomId,
      date: parsed.data.date,
      period: parsed.data.period,
      teacherId: user.id,
      teacherName: user.name,
      deptOrClass: parsed.data.deptOrClass.trim(),
      purpose: parsed.data.purpose.trim(),
      createdAt: new Date().toISOString(),
    };
    db.roomReservations.push(created);
    await writeDatabase(db);
    return NextResponse.json({ reservation: created }, { status: 201 });
  }

  return NextResponse.json({ error: "지원하지 않는 요청 유형입니다." }, { status: 400 });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind") ?? "reservation";
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "삭제할 ID가 필요합니다." }, { status: 400 });

  const db = await readDatabase();
  if (kind === "room") {
    if (user.role !== "ADMIN") {
      return NextResponse.json({ error: "특별실 삭제는 관리자 전용입니다." }, { status: 403 });
    }
    db.specialRooms = db.specialRooms.filter((r) => r.id !== id);
    db.roomReservations = db.roomReservations.filter((res) => res.roomId !== id);
    await writeDatabase(db);
    return NextResponse.json({ ok: true });
  }

  const target = db.roomReservations.find((r) => r.id === id);
  if (!target) return NextResponse.json({ error: "예약 내역을 찾을 수 없습니다." }, { status: 404 });
  if (target.teacherId !== user.id && user.role !== "ADMIN") {
    return NextResponse.json({ error: "예약 본인 또는 관리자만 취소할 수 있습니다." }, { status: 403 });
  }
  db.roomReservations = db.roomReservations.filter((r) => r.id !== id);
  await writeDatabase(db);
  return NextResponse.json({ ok: true });
}
