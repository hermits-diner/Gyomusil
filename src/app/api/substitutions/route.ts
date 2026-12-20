import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { parseNeisLeaveExcel, parseTimetableExcel } from "@/lib/excel/neis-parser";
import { dispatchNotification } from "@/lib/notifications/dispatcher";
import {
  appendAuditLog,
  readDatabase,
  writeDatabase,
} from "@/lib/store/repository";
import {
  computeSubstitutionFairness,
  dateToWeekdayKey,
  extractAffectedClassesForLeave,
  recommendSubstitutes,
  syncSubstitutionToAllowance,
  WEEKDAY_LABELS,
} from "@/lib/substitutions/recommender";
import type { SubstitutionRecord, TimetableEntry, WeekdayKey } from "@/types/domain";

const createSubSchema = z.object({
  kind: z.literal("create_substitution"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  period: z.number().int().min(1).max(7),
  absentTeacherId: z.string().min(1),
  className: z.string().min(1),
  subjectName: z.string().min(1),
  subjectDept: z.string().default(""),
  absenceReason: z.string().min(1),
  note: z.string().optional(),
});

const assignSubSchema = z.object({
  kind: z.literal("assign"),
  substitutionId: z.string().min(1),
  substituteTeacherId: z.string().min(1),
  kindType: z.enum(["SUBSTITUTE", "SWAP"]).default("SUBSTITUTE"),
  swapDate: z.string().optional(),
  swapPeriod: z.number().int().min(1).max(7).optional(),
  status: z.enum(["REQUESTED", "ACCEPTED", "COMPLETED"]).default("ACCEPTED"),
  notify: z.boolean().optional(),
});

const statusSubSchema = z.object({
  kind: z.literal("update_status"),
  substitutionId: z.string().min(1),
  status: z.enum(["OPEN", "REQUESTED", "ACCEPTED", "COMPLETED", "CANCELLED"]),
});

const timetableUpsertSchema = z.object({
  kind: z.literal("upsert_timetable"),
  teacherId: z.string().min(1),
  weekday: z.enum(["MON", "TUE", "WED", "THU", "FRI"]),
  period: z.number().int().min(1).max(7),
  className: z.string().min(1),
  subjectName: z.string().min(1),
  subjectDept: z.string().optional(),
  roomName: z.string().optional(),
});

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const recommendFor = searchParams.get("recommendFor");
  const db = await readDatabase();

  if (recommendFor) {
    const record = db.substitutions.find((s) => s.id === recommendFor);
    if (!record) return NextResponse.json({ error: "결강 내역을 찾을 수 없습니다." }, { status: 404 });
    return NextResponse.json({
      record,
      candidates: recommendSubstitutes(db, {
        date: record.date,
        weekday: record.weekday,
        period: record.period,
        className: record.className,
        subjectName: record.subjectName,
        subjectDept: record.subjectDept,
        absentTeacherId: record.absentTeacherId,
      }),
    });
  }

  const recommendationsById: Record<string, ReturnType<typeof recommendSubstitutes>> = {};
  for (const s of db.substitutions) {
    if (s.status === "OPEN" || s.status === "REQUESTED") {
      recommendationsById[s.id] = recommendSubstitutes(db, {
        date: s.date,
        weekday: s.weekday,
        period: s.period,
        className: s.className,
        subjectName: s.subjectName,
        subjectDept: s.subjectDept,
        absentTeacherId: s.absentTeacherId,
      });
    }
  }

  return NextResponse.json({
    substitutions: db.substitutions
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date) || a.period - b.period),
    timetableEntries: db.timetableEntries,
    leaves: db.staffLeaves.slice().sort((a, b) => b.date.localeCompare(a.date)),
    teachers: db.users
      .filter((u) => u.isActive && u.role !== "STAFF")
      .map((u) => ({
        id: u.id,
        name: u.name,
        jobTitle: u.jobTitle,
        subjectDept:
          db.timetableEntries.find((t) => t.teacherId === u.id)?.subjectDept ||
          db.orgUnits.find((o) => o.type === "SUBJECT" && u.orgUnitIds.includes(o.id))?.name ||
          "일반",
      })),
    fairness: computeSubstitutionFairness(db),
    recommendationsById,
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const db = await readDatabase();
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    const fd = await request.formData();
    const target = String(fd.get("target") ?? "timetable");
    const replaceAll = fd.get("replaceAll") === "true";
    const autoExtract = fd.get("autoExtract") !== "false";
    const file = fd.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "엑셀(.xlsx) 파일을 선택해 주세요." }, { status: 400 });
    }
    const buffer = Buffer.from(await file.arrayBuffer());

    if (target === "timetable") {
      const parsed = await parseTimetableExcel(buffer, db.school.id, db.users);
      if (parsed.entries.length === 0) {
        return NextResponse.json(
          { error: parsed.warnings[0] ?? "유효한 시간표 데이터를 찾지 못했습니다." },
          { status: 400 }
        );
      }

      if (replaceAll) {
        db.timetableEntries = parsed.entries;
      } else {
        const keyOf = (e: TimetableEntry) => `${e.teacherName}|${e.weekday}|${e.period}`;
        const existingKeys = new Set(parsed.entries.map(keyOf));
        db.timetableEntries = [
          ...db.timetableEntries.filter((e) => !existingKeys.has(keyOf(e))),
          ...parsed.entries,
        ];
      }

      appendAuditLog(
        db,
        user,
        "TIMETABLE_IMPORTED",
        "TIMETABLE",
        file.name,
        `시간표 ${parsed.entries.length}시수 업로드 (${parsed.detectedFormat}${replaceAll ? ", 전체교체" : ", 병합"})`
      );
      await writeDatabase(db);
      return NextResponse.json({
        addedCount: parsed.entries.length,
        detectedFormat: parsed.detectedFormat,
        warnings: parsed.warnings,
      });
    }

    if (target === "neis_leave") {
      const parsed = await parseNeisLeaveExcel(buffer, db.school.id, db.users);
      if (parsed.leaves.length === 0) {
        return NextResponse.json(
          { error: parsed.warnings[0] ?? "유효한 NEIS 복무 데이터를 찾지 못했습니다." },
          { status: 400 }
        );
      }
      db.staffLeaves.push(...parsed.leaves);

      let extractedCount = 0;
      if (autoExtract) {
        const now = new Date().toISOString();
        for (const lv of parsed.leaves) {
          const affected = extractAffectedClassesForLeave(db, lv);
          const wd = dateToWeekdayKey(lv.date);
          if (!wd) continue;
          for (const entry of affected) {
            const dup = db.substitutions.some(
              (s) =>
                s.date === lv.date &&
                s.period === entry.period &&
                s.absentTeacherId === entry.teacherId &&
                s.status !== "CANCELLED"
            );
            if (dup) continue;
            db.substitutions.unshift({
              id: `sub-req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              schoolId: db.school.id,
              date: lv.date,
              weekday: wd,
              period: entry.period,
              className: entry.className,
              subjectName: entry.subjectName,
              subjectDept: entry.subjectDept,
              absentTeacherId: entry.teacherId,
              absentTeacherName: entry.teacherName,
              absenceReason: `${lv.kind}: ${lv.title}`,
              linkedLeaveId: lv.id,
              kind: "SUBSTITUTE",
              status: "OPEN",
              createdAt: now,
              updatedAt: now,
            });
            extractedCount += 1;
          }
        }
      }

      appendAuditLog(
        db,
        user,
        "NEIS_LEAVE_SUBSTITUTION_SYNC",
        "SUBSTITUTION",
        file.name,
        `NEIS 복무 ${parsed.leaves.length}건 연동 · 결강 ${extractedCount}건 자동 추출`
      );
      await writeDatabase(db);
      return NextResponse.json({
        addedCount: parsed.leaves.length,
        extractedCount,
        detectedFormat: parsed.detectedFormat,
        warnings: parsed.warnings,
      });
    }

    return NextResponse.json({ error: "지원하지 않는 업로드 대상입니다." }, { status: 400 });
  }

  const body = await request.json();

  if (body?.kind === "extract_from_leave") {
    const leave = db.staffLeaves.find((l) => l.id === body.leaveId);
    if (!leave) return NextResponse.json({ error: "복무 내역을 찾을 수 없습니다." }, { status: 404 });
    const wd = dateToWeekdayKey(leave.date);
    if (!wd) return NextResponse.json({ error: "평일(월~금) 복무만 결강 추출할 수 있습니다." }, { status: 400 });

    const affected = extractAffectedClassesForLeave(db, leave);
    const now = new Date().toISOString();
    let createdCount = 0;

    for (const entry of affected) {
      const dup = db.substitutions.some(
        (s) =>
          s.date === leave.date &&
          s.period === entry.period &&
          s.absentTeacherId === entry.teacherId &&
          s.status !== "CANCELLED"
      );
      if (dup) continue;
      db.substitutions.unshift({
        id: `sub-req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        schoolId: db.school.id,
        date: leave.date,
        weekday: wd,
        period: entry.period,
        className: entry.className,
        subjectName: entry.subjectName,
        subjectDept: entry.subjectDept,
        absentTeacherId: entry.teacherId,
        absentTeacherName: entry.teacherName,
        absenceReason: `${leave.kind}: ${leave.title}`,
        linkedLeaveId: leave.id,
        kind: "SUBSTITUTE",
        status: "OPEN",
        createdAt: now,
        updatedAt: now,
      });
      createdCount += 1;
    }

    if (createdCount > 0) {
      appendAuditLog(
        db,
        user,
        "SUBSTITUTION_EXTRACTED",
        "SUBSTITUTION",
        `${leave.teacherName} (${leave.date})`,
        `복무 내역에서 결강 ${createdCount}건 자동 생성`
      );
      await writeDatabase(db);
    }

    return NextResponse.json({ createdCount, matchedClasses: affected.length });
  }

  if (body?.kind === "create_substitution") {
    const parsed = createSubSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "결강 입력 값이 올바르지 않습니다." }, { status: 400 });
    }
    const wd = dateToWeekdayKey(parsed.data.date);
    if (!wd) {
      return NextResponse.json({ error: "평일(월~금) 일자를 선택해 주세요." }, { status: 400 });
    }
    const absent = db.users.find((u) => u.id === parsed.data.absentTeacherId);
    if (!absent) return NextResponse.json({ error: "결강 교사를 찾을 수 없습니다." }, { status: 400 });

    const now = new Date().toISOString();
    const record: SubstitutionRecord = {
      id: `sub-req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      schoolId: db.school.id,
      date: parsed.data.date,
      weekday: wd,
      period: parsed.data.period,
      className: parsed.data.className.trim(),
      subjectName: parsed.data.subjectName.trim(),
      subjectDept: parsed.data.subjectDept.trim(),
      absentTeacherId: absent.id,
      absentTeacherName: absent.name,
      absenceReason: parsed.data.absenceReason.trim(),
      kind: "SUBSTITUTE",
      status: "OPEN",
      note: parsed.data.note?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };
    db.substitutions.unshift(record);
    appendAuditLog(
      db,
      user,
      "SUBSTITUTION_CREATED",
      "SUBSTITUTION",
      `${record.date} ${record.period}교시 ${record.className}`,
      `${record.absentTeacherName} 결강 등록 (${record.absenceReason})`
    );
    await writeDatabase(db);
    return NextResponse.json({ record }, { status: 201 });
  }

  if (body?.kind === "assign") {
    const parsed = assignSubSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "배정 입력 값이 올바르지 않습니다." }, { status: 400 });
    }
    const record = db.substitutions.find((s) => s.id === parsed.data.substitutionId);
    const subTeacher = db.users.find((u) => u.id === parsed.data.substituteTeacherId);
    if (!record || !subTeacher) {
      return NextResponse.json({ error: "결강 내역 또는 배정 교사를 찾을 수 없습니다." }, { status: 404 });
    }

    record.kind = parsed.data.kindType;
    record.substituteTeacherId = subTeacher.id;
    record.substituteTeacherName = subTeacher.name;
    record.swapDate = parsed.data.swapDate || undefined;
    record.swapPeriod = parsed.data.swapPeriod;
    record.status = parsed.data.status;
    record.updatedAt = new Date().toISOString();

    syncSubstitutionToAllowance(db, record);

    appendAuditLog(
      db,
      user,
      "SUBSTITUTION_ASSIGNED",
      "SUBSTITUTION",
      `${record.date} ${record.period}교시 ${record.className}`,
      `${record.absentTeacherName} → ${subTeacher.name} (${record.kind === "SWAP" ? "수업교환" : "보결"})`
    );
    await writeDatabase(db);

    if (parsed.data.notify && db.notificationConfig?.notifyOnSubstitution) {
      await dispatchNotification(db, {
        eventType: "SUBSTITUTION",
        title: `[결·보강 배정] ${record.date}(${WEEKDAY_LABELS[record.weekday]}) ${record.period}교시 ${record.className}`,
        message: `${record.subjectName} — 결강: ${record.absentTeacherName} / ${record.kind === "SWAP" ? "교환" : "보강"}: ${subTeacher.name}`,
        url: "/substitutions",
        recipientEmails: [subTeacher.email],
      });
    }

    return NextResponse.json({ record });
  }

  if (body?.kind === "update_status") {
    const parsed = statusSubSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "상태 변경 값이 올바르지 않습니다." }, { status: 400 });
    }
    const record = db.substitutions.find((s) => s.id === parsed.data.substitutionId);
    if (!record) return NextResponse.json({ error: "결강 내역을 찾을 수 없습니다." }, { status: 404 });
    record.status = parsed.data.status;
    record.updatedAt = new Date().toISOString();
    syncSubstitutionToAllowance(db, record);
    appendAuditLog(
      db,
      user,
      "SUBSTITUTION_STATUS_CHANGED",
      "SUBSTITUTION",
      `${record.date} ${record.period}교시 ${record.className}`,
      `상태 변경: ${record.status}`
    );
    await writeDatabase(db);
    return NextResponse.json({ record });
  }

  if (body?.kind === "upsert_timetable") {
    const parsed = timetableUpsertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "시간표 입력 값이 올바르지 않습니다." }, { status: 400 });
    }
    const teacher = db.users.find((u) => u.id === parsed.data.teacherId);
    if (!teacher) return NextResponse.json({ error: "교사를 찾을 수 없습니다." }, { status: 400 });

    const existing = db.timetableEntries.find(
      (t) =>
        t.teacherId === teacher.id &&
        t.weekday === parsed.data.weekday &&
        t.period === parsed.data.period
    );
    const dept =
      parsed.data.subjectDept?.trim() ||
      db.orgUnits.find((o) => o.type === "SUBJECT" && teacher.orgUnitIds.includes(o.id))?.name ||
      "일반";

    if (existing) {
      existing.className = parsed.data.className.trim();
      existing.subjectName = parsed.data.subjectName.trim();
      existing.subjectDept = dept;
      existing.roomName = parsed.data.roomName?.trim() || undefined;
    } else {
      db.timetableEntries.push({
        id: `tt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        schoolId: db.school.id,
        teacherId: teacher.id,
        teacherName: teacher.name,
        subjectDept: dept,
        weekday: parsed.data.weekday as WeekdayKey,
        period: parsed.data.period,
        className: parsed.data.className.trim(),
        subjectName: parsed.data.subjectName.trim(),
        roomName: parsed.data.roomName?.trim() || undefined,
      });
    }
    await writeDatabase(db);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "지원하지 않는 요청 유형입니다." }, { status: 400 });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind") ?? "substitution";
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "삭제 ID가 필요합니다." }, { status: 400 });

  const db = await readDatabase();
  if (kind === "timetable") {
    db.timetableEntries = db.timetableEntries.filter((t) => t.id !== id);
    await writeDatabase(db);
    return NextResponse.json({ ok: true });
  }

  const target = db.substitutions.find((s) => s.id === id);
  if (!target) return NextResponse.json({ error: "결강 내역을 찾을 수 없습니다." }, { status: 404 });
  if (target.linkedAllowanceActivityId) {
    db.allowanceActivities = db.allowanceActivities.filter(
      (a) => a.id !== target.linkedAllowanceActivityId
    );
  }
  db.substitutions = db.substitutions.filter((s) => s.id !== id);
  appendAuditLog(
    db,
    user,
    "SUBSTITUTION_DELETED",
    "SUBSTITUTION",
    `${target.date} ${target.period}교시 ${target.className}`,
    `${target.absentTeacherName} 결강 내역 삭제`
  );
  await writeDatabase(db);
  return NextResponse.json({ ok: true });
}
