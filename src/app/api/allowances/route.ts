import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { verifyAllowances } from "@/lib/allowances/verifier";
import { parseAllowanceExcel } from "@/lib/excel/allowances";
import { parseNeisLeaveExcel } from "@/lib/excel/neis-parser";
import { appendAuditLog, readDatabase, writeDatabase } from "@/lib/store/repository";
import type { AllowanceActivity, StaffLeaveRecord } from "@/types/domain";

const activitySchema = z.object({
  kind: z.literal("activity"),
  teacherName: z.string().min(1, "성명을 입력하세요."),
  category: z.enum(["보결수당", "교과보충", "최성보", "방과후"]),
  programName: z.string().min(1, "활동/수업명을 입력하세요."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "일자 형식이 올바르지 않습니다."),
  startTime: z.string().regex(/^\d{1,2}:\d{2}$/, "시작 시각(HH:MM)을 입력하세요."),
  endTime: z.string().regex(/^\d{1,2}:\d{2}$/, "종료 시각(HH:MM)을 입력하세요."),
  note: z.string().optional(),
});

const leaveSchema = z.object({
  kind: z.literal("leave"),
  teacherName: z.string().min(1, "성명을 입력하세요."),
  leaveKind: z.enum(["출장", "연가", "병가", "조퇴/외출", "연수/전학공", "초과근무"]),
  title: z.string().min(1, "복무/연수 사유를 입력하세요."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "일자 형식이 올바르지 않습니다."),
  startTime: z.string().regex(/^\d{1,2}:\d{2}$/, "시작 시각(HH:MM)을 입력하세요."),
  endTime: z.string().regex(/^\d{1,2}:\d{2}$/, "종료 시각(HH:MM)을 입력하세요."),
});

const configSchema = z.object({
  kind: z.literal("config"),
  minMinutesPerHour: z.number().min(10).max(120),
  hourlyRates: z.object({
    보결수당: z.number().min(0),
    교과보충: z.number().min(0),
    최성보: z.number().min(0),
    방과후: z.number().min(0),
  }),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const db = await readDatabase();
  const verification = verifyAllowances(
    db.allowanceActivities,
    db.staffLeaves,
    db.allowanceConfig
  );

  return NextResponse.json({
    config: db.allowanceConfig,
    activities: db.allowanceActivities,
    leaves: db.staffLeaves,
    verification,
    teachers: db.users
      .filter((u) => u.isActive)
      .map((u) => ({ id: u.id, name: u.name, jobTitle: u.jobTitle })),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const db = await readDatabase();
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const rawTarget = String(formData.get("target") ?? "activity");
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "엑셀(.xlsx) 파일을 선택해 주세요." }, { status: 400 });
    }
    const buffer = Buffer.from(await file.arrayBuffer());

    if (rawTarget === "neis_leave") {
      const parsed = await parseNeisLeaveExcel(buffer, db.school.id, db.users);
      db.staffLeaves.push(...parsed.leaves);
      appendAuditLog(
        db,
        user,
        "NEIS_LEAVE_IMPORTED",
        "ALLOWANCE",
        file.name,
        `NEIS 복무 엑셀(${parsed.detectedFormat}) ${parsed.leaves.length}건 연동`
      );
      await writeDatabase(db);
      return NextResponse.json({
        addedCount: parsed.leaves.length,
        target: "neis_leave",
        warnings: parsed.warnings,
        detectedFormat: parsed.detectedFormat,
      });
    }

    const target = rawTarget === "leave" ? "leave" : "activity";
    const parsed = await parseAllowanceExcel(buffer, target, db.school.id);

    if (target === "activity") {
      const added = parsed.activities ?? [];
      db.allowanceActivities.push(...added);
      appendAuditLog(
        db,
        user,
        "ALLOWANCE_ACTIVITY_IMPORTED",
        "ALLOWANCE",
        file.name,
        `교육활동 엑셀 ${added.length}건 업로드`
      );
      await writeDatabase(db);
      return NextResponse.json({ addedCount: added.length, target });
    }

    const added = parsed.leaves ?? [];
    db.staffLeaves.push(...added);
    appendAuditLog(
      db,
      user,
      "ALLOWANCE_LEAVE_IMPORTED",
      "ALLOWANCE",
      file.name,
      `복무/연수 엑셀 ${added.length}건 업로드`
    );
    await writeDatabase(db);
    return NextResponse.json({ addedCount: added.length, target });
  }

  const body = await request.json();

  if (body?.kind === "config") {
    if (user.role !== "ADMIN" && user.role !== "MANAGER") {
      return NextResponse.json({ error: "단가 및 기준 설정은 관리자·부장 전용입니다." }, { status: 403 });
    }
    const parsed = configSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "기준/단가 입력 값이 올바르지 않습니다." }, { status: 400 });
    }
    db.allowanceConfig = {
      minMinutesPerHour: parsed.data.minMinutesPerHour,
      hourlyRates: parsed.data.hourlyRates,
    };
    appendAuditLog(
      db,
      user,
      "ALLOWANCE_CONFIG_UPDATED",
      "ALLOWANCE",
      "수당 인정 기준·단가",
      `1시간 기준 ${parsed.data.minMinutesPerHour}분, 보결 ${parsed.data.hourlyRates.보결수당.toLocaleString("ko-KR")}원`
    );
    await writeDatabase(db);
    return NextResponse.json({ config: db.allowanceConfig });
  }

  if (body?.kind === "activity") {
    const parsed = activitySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "활동 입력 오류" },
        { status: 400 }
      );
    }
    const matchedUser = db.users.find((u) => u.name === parsed.data.teacherName.trim());
    const created: AllowanceActivity = {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      schoolId: db.school.id,
      teacherId: matchedUser?.id,
      teacherName: parsed.data.teacherName.trim(),
      category: parsed.data.category,
      programName: parsed.data.programName.trim(),
      date: parsed.data.date,
      startTime: parsed.data.startTime,
      endTime: parsed.data.endTime,
      note: parsed.data.note?.trim() || undefined,
    };
    db.allowanceActivities.push(created);
    await writeDatabase(db);
    return NextResponse.json({ activity: created }, { status: 201 });
  }

  if (body?.kind === "leave") {
    const parsed = leaveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "복무/연수 입력 오류" },
        { status: 400 }
      );
    }
    const matchedUser = db.users.find((u) => u.name === parsed.data.teacherName.trim());
    const created: StaffLeaveRecord = {
      id: `lv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      schoolId: db.school.id,
      teacherId: matchedUser?.id,
      teacherName: parsed.data.teacherName.trim(),
      kind: parsed.data.leaveKind,
      title: parsed.data.title.trim(),
      date: parsed.data.date,
      startTime: parsed.data.startTime,
      endTime: parsed.data.endTime,
    };
    db.staffLeaves.push(created);
    await writeDatabase(db);
    return NextResponse.json({ leave: created }, { status: 201 });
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
  if (kind === "activity") {
    db.allowanceActivities = db.allowanceActivities.filter((a) => a.id !== id);
    await writeDatabase(db);
    return NextResponse.json({ ok: true });
  }
  if (kind === "leave") {
    db.staffLeaves = db.staffLeaves.filter((l) => l.id !== id);
    await writeDatabase(db);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "지원하지 않는 삭제 유형입니다." }, { status: 400 });
}
