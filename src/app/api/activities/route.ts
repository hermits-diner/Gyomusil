import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { appendAuditLog, readDatabase, writeDatabase } from "@/lib/store/repository";
import type { ClubProgram, FieldTripPlan } from "@/types/domain";

const createClubSchema = z.object({
  kind: z.literal("create_club"),
  category: z.enum(["창체동아리", "자율동아리", "진로활동"]),
  name: z.string().min(1),
  advisorId: z.string().min(1),
  roomName: z.string().min(1),
  memberCount: z.number().int().min(1).max(200),
  plannedHours: z.number().int().min(1).max(100),
  summary: z.string().default(""),
});

const createTripSchema = z.object({
  kind: z.literal("create_trip"),
  title: z.string().min(2),
  grade: z.string().min(1),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  destination: z.string().min(1),
  totalStudents: z.number().int().min(1).max(1000),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const db = await readDatabase();
  return NextResponse.json({
    clubs: db.clubPrograms,
    trips: db.fieldTrips.slice().sort((a, b) => b.startDate.localeCompare(a.startDate)),
    teachers: db.users
      .filter((u) => u.isActive && u.role !== "STAFF")
      .map((u) => ({ id: u.id, name: u.name })),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const body = await request.json();
  const db = await readDatabase();

  if (body?.kind === "create_club") {
    const parsed = createClubSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "동아리 입력 값이 올바르지 않습니다." }, { status: 400 });
    }
    const advisor = db.users.find((u) => u.id === parsed.data.advisorId);
    if (!advisor) return NextResponse.json({ error: "지도교사를 찾을 수 없습니다." }, { status: 400 });
    const club: ClubProgram = {
      id: `club-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      schoolId: db.school.id,
      category: parsed.data.category,
      name: parsed.data.name.trim(),
      advisorId: advisor.id,
      advisorName: advisor.name,
      roomName: parsed.data.roomName.trim(),
      memberCount: parsed.data.memberCount,
      plannedHours: parsed.data.plannedHours,
      completedHours: 0,
      summary: parsed.data.summary.trim(),
    };
    db.clubPrograms.unshift(club);
    appendAuditLog(db, user, "CLUB_CREATED", "ACTIVITIES", club.name, `${club.category} 등록`);
    await writeDatabase(db);
    return NextResponse.json({ club }, { status: 201 });
  }

  if (body?.kind === "update_club_hours") {
    const club = db.clubPrograms.find((c) => c.id === body.id);
    if (!club) return NextResponse.json({ error: "동아리를 찾을 수 없습니다." }, { status: 404 });
    club.completedHours = Math.max(0, Math.min(club.plannedHours, Number(body.completedHours ?? 0)));
    await writeDatabase(db);
    return NextResponse.json({ club });
  }

  if (body?.kind === "create_trip") {
    const parsed = createTripSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "체험학습 입력 값이 올바르지 않습니다." }, { status: 400 });
    }
    const now = new Date().toISOString();
    const trip: FieldTripPlan = {
      id: `ft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      schoolId: db.school.id,
      title: parsed.data.title.trim(),
      grade: parsed.data.grade,
      startDate: parsed.data.startDate,
      endDate: parsed.data.endDate,
      destination: parsed.data.destination.trim(),
      totalStudents: parsed.data.totalStudents,
      status: "PLANNING",
      buses: [],
      checklist: [
        { id: `ftc-${Date.now()}-1`, category: "행정·심의", label: "학부모 동의율 조사 및 학운위 심의", done: false, ownerName: user.name },
        { id: `ftc-${Date.now()}-2`, category: "사전답사", label: "방문지 동선·비상 대피로 사전답사 보고", done: false, ownerName: user.name },
        { id: `ftc-${Date.now()}-3`, category: "안전·차량", label: "전세버스 보험·운전자 점검표 및 사전 안전교육", done: false, ownerName: user.name },
      ],
      createdAt: now,
      updatedAt: now,
    };
    db.fieldTrips.unshift(trip);
    appendAuditLog(db, user, "FIELDTRIP_CREATED", "ACTIVITIES", trip.title, `${trip.destination}`);
    await writeDatabase(db);
    return NextResponse.json({ trip }, { status: 201 });
  }

  if (body?.kind === "toggle_checklist") {
    const trip = db.fieldTrips.find((t) => t.id === body.tripId);
    const item = trip?.checklist.find((c) => c.id === body.itemId);
    if (!trip || !item) return NextResponse.json({ error: "항목을 찾을 수 없습니다." }, { status: 404 });
    item.done = !item.done;
    trip.updatedAt = new Date().toISOString();
    await writeDatabase(db);
    return NextResponse.json({ trip });
  }

  if (body?.kind === "add_bus") {
    const trip = db.fieldTrips.find((t) => t.id === body.tripId);
    if (!trip) return NextResponse.json({ error: "계획을 찾을 수 없습니다." }, { status: 404 });
    trip.buses.push({
      busNo: String(body.busNo || `${trip.buses.length + 1}호차`),
      classScope: String(body.classScope || ""),
      headcount: Number(body.headcount || 0),
      leadTeacherName: String(body.leadTeacherName || user.name),
      subTeacherName: String(body.subTeacherName || ""),
      safetyOfficerName: String(body.safetyOfficerName || user.name),
    });
    trip.updatedAt = new Date().toISOString();
    await writeDatabase(db);
    return NextResponse.json({ trip });
  }

  if (body?.kind === "update_trip_status") {
    const trip = db.fieldTrips.find((t) => t.id === body.tripId);
    if (!trip) return NextResponse.json({ error: "계획을 찾을 수 없습니다." }, { status: 404 });
    if (["PLANNING", "APPROVED", "COMPLETED"].includes(body.status)) {
      trip.status = body.status;
      trip.updatedAt = new Date().toISOString();
      appendAuditLog(db, user, "FIELDTRIP_STATUS_UPDATED", "ACTIVITIES", trip.title, `상태: ${trip.status}`);
      await writeDatabase(db);
    }
    return NextResponse.json({ trip });
  }

  return NextResponse.json({ error: "지원하지 않는 요청 유형입니다." }, { status: 400 });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind");
  const id = searchParams.get("id");
  const db = await readDatabase();
  if (kind === "club") {
    db.clubPrograms = db.clubPrograms.filter((c) => c.id !== id);
  } else if (kind === "trip") {
    db.fieldTrips = db.fieldTrips.filter((t) => t.id !== id);
  } else {
    return NextResponse.json({ error: "유효하지 않은 삭제 요청입니다." }, { status: 400 });
  }
  await writeDatabase(db);
  return NextResponse.json({ ok: true });
}
