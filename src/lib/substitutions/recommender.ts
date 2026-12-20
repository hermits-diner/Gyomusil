import type {
  AllowanceActivity,
  GyomusilDatabase,
  StaffLeaveRecord,
  SubstitutionRecord,
  TimetableEntry,
  WeekdayKey,
} from "@/types/domain";

export const PERIOD_TIMES: Record<number, { start: string; end: string }> = {
  1: { start: "08:40", end: "09:30" },
  2: { start: "09:40", end: "10:30" },
  3: { start: "10:40", end: "11:30" },
  4: { start: "11:40", end: "12:30" },
  5: { start: "13:30", end: "14:20" },
  6: { start: "14:30", end: "15:20" },
  7: { start: "15:30", end: "16:20" },
};

export const WEEKDAY_LABELS: Record<WeekdayKey, string> = {
  MON: "월",
  TUE: "화",
  WED: "수",
  THU: "목",
  FRI: "금",
};

export function dateToWeekdayKey(dateStr: string): WeekdayKey | null {
  const dt = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return null;
  const day = dt.getDay();
  if (day === 1) return "MON";
  if (day === 2) return "TUE";
  if (day === 3) return "WED";
  if (day === 4) return "THU";
  if (day === 5) return "FRI";
  return null;
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((v) => parseInt(v, 10));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return toMinutes(aStart) < toMinutes(bEnd) && toMinutes(bStart) < toMinutes(aEnd);
}

export function isTeacherOnLeaveAt(
  leaves: StaffLeaveRecord[],
  teacherId: string,
  teacherName: string,
  date: string,
  period: number
): StaffLeaveRecord | undefined {
  const slotTime = PERIOD_TIMES[period];
  if (!slotTime) return undefined;
  return leaves.find(
    (lv) =>
      lv.date === date &&
      (lv.teacherId === teacherId || lv.teacherName === teacherName) &&
      rangesOverlap(lv.startTime, lv.endTime, slotTime.start, slotTime.end)
  );
}

export function extractAffectedClassesForLeave(
  db: GyomusilDatabase,
  leave: StaffLeaveRecord
): TimetableEntry[] {
  const wd = dateToWeekdayKey(leave.date);
  if (!wd) return [];
  return db.timetableEntries
    .filter((entry) => {
      if (entry.weekday !== wd) return false;
      const matchesTeacher =
        (leave.teacherId && entry.teacherId === leave.teacherId) ||
        entry.teacherName === leave.teacherName;
      if (!matchesTeacher) return false;
      const slotTime = PERIOD_TIMES[entry.period];
      if (!slotTime) return false;
      return rangesOverlap(leave.startTime, leave.endTime, slotTime.start, slotTime.end);
    })
    .sort((a, b) => a.period - b.period);
}

export type CandidateMatchType =
  | "FREE_SAME_SUBJECT"
  | "CLASS_SWAP"
  | "FREE_SAME_GRADE"
  | "FREE_OTHER";

export interface SwapOptionSlot {
  weekday: WeekdayKey;
  period: number;
  subjectName: string;
}

export interface SubstitutionCandidate {
  teacherId: string;
  teacherName: string;
  jobTitle: string;
  subjectDept: string;
  matchType: CandidateMatchType;
  matchLabel: string;
  score: number;
  monthlySubCount: number;
  weeklyLoad: number;
  swapOptions: SwapOptionSlot[];
  reason: string;
}

export function recommendSubstitutes(
  db: GyomusilDatabase,
  req: {
    date: string;
    weekday: WeekdayKey;
    period: number;
    className: string;
    subjectName: string;
    subjectDept: string;
    absentTeacherId: string;
  }
): SubstitutionCandidate[] {
  const monthPrefix = req.date.slice(0, 7);
  const classGrade = req.className.match(/^(\d)/)?.[1];

  const absentTeacherSlots = new Set(
    db.timetableEntries
      .filter((t) => t.teacherId === req.absentTeacherId)
      .map((t) => `${t.weekday}-${t.period}`)
  );

  const bookedTeacherIds = new Set(
    db.substitutions
      .filter(
        (s) =>
          s.date === req.date &&
          s.period === req.period &&
          s.status !== "CANCELLED" &&
          s.substituteTeacherId
      )
      .map((s) => s.substituteTeacherId!)
  );

  const candidates: SubstitutionCandidate[] = [];

  for (const user of db.users) {
    if (!user.isActive || user.role === "STAFF") continue;
    if (user.id === req.absentTeacherId) continue;
    if (bookedTeacherIds.has(user.id)) continue;
    if (isTeacherOnLeaveAt(db.staffLeaves, user.id, user.name, req.date, req.period)) continue;

    const myEntries = db.timetableEntries.filter((t) => t.teacherId === user.id);
    const busyAtTarget = myEntries.some(
      (t) => t.weekday === req.weekday && t.period === req.period
    );
    if (busyAtTarget) continue;

    const teacherSubjectDept =
      myEntries[0]?.subjectDept ||
      db.orgUnits
        .filter((o) => o.type === "SUBJECT" && user.orgUnitIds.includes(o.id))
        .map((o) => o.name)[0] ||
      "일반";

    const isSameSubject =
      Boolean(req.subjectDept) &&
      (teacherSubjectDept === req.subjectDept ||
        myEntries.some((e) => e.subjectDept === req.subjectDept));

    const teachesSameClass = myEntries.filter((e) => e.className === req.className);
    const swapOptions: SwapOptionSlot[] = teachesSameClass
      .filter(
        (e) =>
          !(e.weekday === req.weekday && e.period === req.period) &&
          !absentTeacherSlots.has(`${e.weekday}-${e.period}`)
      )
      .map((e) => ({
        weekday: e.weekday,
        period: e.period,
        subjectName: e.subjectName,
      }));

    const teachesSameGrade =
      Boolean(classGrade) &&
      myEntries.some((e) => e.className.startsWith(`${classGrade}-`));

    const monthlySubCount = db.substitutions.filter(
      (s) =>
        s.substituteTeacherId === user.id &&
        s.kind === "SUBSTITUTE" &&
        s.status !== "CANCELLED" &&
        s.date.startsWith(monthPrefix)
    ).length;

    const weeklyLoad = myEntries.length;

    let matchType: CandidateMatchType = "FREE_OTHER";
    let matchLabel = "공강 타교과";
    let baseScore = 40;
    let reason = `${WEEKDAY_LABELS[req.weekday]} ${req.period}교시 공강`;

    if (isSameSubject) {
      matchType = "FREE_SAME_SUBJECT";
      matchLabel = "공강 · 동교과 최적";
      baseScore = 100;
      reason = `동교과(${teacherSubjectDept}) · ${WEEKDAY_LABELS[req.weekday]} ${req.period}교시 공강`;
    } else if (swapOptions.length > 0) {
      matchType = "CLASS_SWAP";
      matchLabel = "수업교환 가능";
      baseScore = 82;
      const opt = swapOptions[0];
      reason = `${req.className} 수업 보유 · ${WEEKDAY_LABELS[opt.weekday]} ${opt.period}교시(${opt.subjectName})와 교환 가능`;
    } else if (teachesSameGrade) {
      matchType = "FREE_SAME_GRADE";
      matchLabel = "공강 · 동학년";
      baseScore = 62;
      reason = `${classGrade}학년 수업 담당 · ${WEEKDAY_LABELS[req.weekday]} ${req.period}교시 공강`;
    }

    const score = Math.max(0, baseScore - monthlySubCount * 8 - Math.floor(weeklyLoad / 4));

    candidates.push({
      teacherId: user.id,
      teacherName: user.name,
      jobTitle: user.jobTitle,
      subjectDept: teacherSubjectDept,
      matchType,
      matchLabel,
      score,
      monthlySubCount,
      weeklyLoad,
      swapOptions,
      reason,
    });
  }

  return candidates.sort(
    (a, b) =>
      b.score - a.score ||
      a.monthlySubCount - b.monthlySubCount ||
      a.weeklyLoad - b.weeklyLoad
  );
}

export function syncSubstitutionToAllowance(
  db: GyomusilDatabase,
  record: SubstitutionRecord
): void {
  const shouldLink =
    record.kind === "SUBSTITUTE" &&
    (record.status === "ACCEPTED" || record.status === "COMPLETED") &&
    Boolean(record.substituteTeacherId && record.substituteTeacherName);

  if (shouldLink) {
    const slotTime = PERIOD_TIMES[record.period] ?? { start: "09:40", end: "10:30" };
    const existing = record.linkedAllowanceActivityId
      ? db.allowanceActivities.find((a) => a.id === record.linkedAllowanceActivityId)
      : undefined;

    const programName = `[결보강자동] ${record.className} ${record.subjectName} (${record.absentTeacherName} 대강)`;
    if (existing) {
      existing.teacherId = record.substituteTeacherId;
      existing.teacherName = record.substituteTeacherName!;
      existing.programName = programName;
      existing.date = record.date;
      existing.startTime = slotTime.start;
      existing.endTime = slotTime.end;
      existing.note = `결·보강 대장(${record.id}) 자동 연동`;
    } else {
      const actId = `act-sub-${record.id}`;
      const activity: AllowanceActivity = {
        id: actId,
        schoolId: db.school.id,
        teacherId: record.substituteTeacherId,
        teacherName: record.substituteTeacherName!,
        category: "보결수당",
        programName,
        date: record.date,
        startTime: slotTime.start,
        endTime: slotTime.end,
        note: `결·보강 대장(${record.id}) 자동 연동`,
      };
      db.allowanceActivities.unshift(activity);
      record.linkedAllowanceActivityId = actId;
    }
  } else if (record.linkedAllowanceActivityId) {
    db.allowanceActivities = db.allowanceActivities.filter(
      (a) => a.id !== record.linkedAllowanceActivityId
    );
    record.linkedAllowanceActivityId = undefined;
  }
}

export interface SubstitutionFairnessRow {
  teacherId: string;
  teacherName: string;
  subjectDept: string;
  substituteCount: number;
  swapCount: number;
  absentCount: number;
  totalHandled: number;
}

export function computeSubstitutionFairness(
  db: GyomusilDatabase
): SubstitutionFairnessRow[] {
  const map = new Map<string, SubstitutionFairnessRow>();
  for (const u of db.users.filter((x) => x.isActive && x.role !== "STAFF")) {
    const dept =
      db.timetableEntries.find((t) => t.teacherId === u.id)?.subjectDept ||
      db.orgUnits.find((o) => o.type === "SUBJECT" && u.orgUnitIds.includes(o.id))?.name ||
      "일반";
    map.set(u.id, {
      teacherId: u.id,
      teacherName: u.name,
      subjectDept: dept,
      substituteCount: 0,
      swapCount: 0,
      absentCount: 0,
      totalHandled: 0,
    });
  }

  for (const s of db.substitutions) {
    if (s.status === "CANCELLED") continue;
    const absent = map.get(s.absentTeacherId);
    if (absent) absent.absentCount += 1;

    if (s.substituteTeacherId && (s.status === "ACCEPTED" || s.status === "COMPLETED")) {
      const subRow = map.get(s.substituteTeacherId);
      if (subRow) {
        if (s.kind === "SUBSTITUTE") subRow.substituteCount += 1;
        else subRow.swapCount += 1;
        subRow.totalHandled += 1;
      }
    }
  }

  return Array.from(map.values()).sort(
    (a, b) =>
      b.substituteCount - a.substituteCount ||
      b.totalHandled - a.totalHandled ||
      a.teacherName.localeCompare(b.teacherName, "ko-KR")
  );
}
