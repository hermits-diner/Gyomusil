import type {
  ExamDeskTransferRow,
  ExamFairnessRow,
  ExamHallwayAssignment,
  ExamManualExclusion,
  ExamPlan,
  ExamProctorAssignment,
  ExamScheduleResult,
  ExamSessionSlot,
  GyomusilDatabase,
} from "@/types/domain";

export interface SyncedExclusionSummary {
  teacherId: string;
  teacherName: string;
  childClassNote: string;
  slots: { date: string; periods: number[]; reason: string; detail?: string }[];
  source: "COLLECTION" | "MANUAL";
  id?: string;
}

function parsePeriodsLabel(label: string): number[] {
  const s = label.replace(/\s+/g, "");
  if (s.includes("전교시")) return [1, 2, 3, 4];
  const rangeMatch = /(\d)~(\d)/.exec(s);
  if (rangeMatch) {
    const start = Number(rangeMatch[1]);
    const end = Number(rangeMatch[2]);
    const arr: number[] = [];
    for (let p = start; p <= end; p += 1) arr.push(p);
    return arr;
  }
  const singleMatch = /(\d)/.exec(s);
  if (singleMatch) return [Number(singleMatch[1])];
  return [1, 2, 3, 4];
}

function normalizeClassKey(raw: string): string {
  return raw
    .replace(/학년/g, "-")
    .replace(/반/g, "")
    .replace(/\s+/g, "")
    .trim();
}

export function extractCollectionExclusions(
  db: GyomusilDatabase,
  collectionId?: string
): SyncedExclusionSummary[] {
  if (!collectionId) return [];
  const collection = db.collections.find((c) => c.id === collectionId);
  if (!collection) return [];

  const subs = db.submissions.filter(
    (s) => s.collectionId === collectionId && s.status !== "DRAFT"
  );
  const targetById = new Map(collection.targets.map((t) => [t.id, t]));
  const userById = new Map(db.users.map((u) => [u.id, u]));

  const summaries: SyncedExclusionSummary[] = [];

  for (const sub of subs) {
    const target = targetById.get(sub.targetId);
    const teacherId = target?.userId ?? sub.submittedByUserId ?? "";
    const user = userById.get(teacherId);
    if (!user) continue;

    const childClassNote = String(sub.answers["child_class_note"] ?? "").trim();
    const rawSlots = sub.answers["exclusion_slots"];
    const slots: SyncedExclusionSummary["slots"] = [];

    if (Array.isArray(rawSlots)) {
      for (const item of rawSlots) {
        if (!item || typeof item !== "object") continue;
        const rec = item as Record<string, string>;
        const date = String(rec.exam_day ?? "").trim();
        if (!date) continue;
        const periods = parsePeriodsLabel(String(rec.period ?? "전 교시"));
        slots.push({
          date,
          periods,
          reason: String(rec.reason ?? "제외 요청").trim(),
          detail: String(rec.detail ?? "").trim() || undefined,
        });
      }
    }

    if (childClassNote || slots.length > 0) {
      summaries.push({
        teacherId: user.id,
        teacherName: user.name,
        childClassNote,
        slots,
        source: "COLLECTION",
      });
    }
  }

  return summaries;
}

export function generateExamSchedule(
  db: GyomusilDatabase,
  plan: ExamPlan,
  sessions: ExamSessionSlot[],
  manualExclusions: ExamManualExclusion[]
): ExamScheduleResult {
  const unitById = new Map(db.orgUnits.map((o) => [o.id, o]));
  const teachers = db.users.filter((u) => u.isActive && u.role !== "STAFF");

  const teacherSubjects = new Map<string, Set<string>>();
  const teacherClasses = new Map<string, Set<string>>();
  for (const t of teachers) {
    const subjs = new Set<string>();
    const classes = new Set<string>();
    for (const id of t.orgUnitIds) {
      const unit = unitById.get(id);
      if (!unit) continue;
      if (unit.type === "SUBJECT") subjs.add(unit.name);
      if (unit.type === "CLASS") classes.add(normalizeClassKey(unit.name));
    }
    teacherSubjects.set(t.id, subjs);
    teacherClasses.set(t.id, classes);
  }

  // Merge exclusions from linked collection + manual exclusions
  const synced = extractCollectionExclusions(db, plan.linkedExclusionCollectionId);
  const blockedSlotKeys = new Map<string, Set<string>>(); // teacherId -> Set("date|period")
  const childClassKeys = new Map<string, Set<string>>(); // teacherId -> Set(normalizedClass)

  const addBlocked = (teacherId: string, date: string, periods: number[]) => {
    let set = blockedSlotKeys.get(teacherId);
    if (!set) {
      set = new Set();
      blockedSlotKeys.set(teacherId, set);
    }
    for (const p of periods) {
      set.add(`${date}|${p}`);
    }
  };

  for (const s of synced) {
    if (s.childClassNote) {
      let cSet = childClassKeys.get(s.teacherId);
      if (!cSet) {
        cSet = new Set();
        childClassKeys.set(s.teacherId, cSet);
      }
      cSet.add(normalizeClassKey(s.childClassNote));
    }
    for (const sl of s.slots) {
      addBlocked(s.teacherId, sl.date, sl.periods);
    }
  }

  for (const m of manualExclusions) {
    if (m.examPlanId !== plan.id) continue;
    addBlocked(m.teacherId, m.date, m.periods);
  }

  // Fairness counters
  const fairnessMap = new Map<string, ExamFairnessRow>();
  for (const t of teachers) {
    fairnessMap.set(t.id, {
      teacherId: t.id,
      teacherName: t.name,
      mainCount: 0,
      subCount: 0,
      selfStudyCount: 0,
      hallwayCount: 0,
      totalCount: 0,
    });
  }

  const busyByDatePeriod = new Map<string, Set<string>>();
  const isBusy = (dp: string, teacherId: string) => busyByDatePeriod.get(dp)?.has(teacherId) ?? false;
  const markBusy = (dp: string, teacherId: string) => {
    let set = busyByDatePeriod.get(dp);
    if (!set) {
      set = new Set();
      busyByDatePeriod.set(dp, set);
    }
    set.add(teacherId);
  };

  const canAssignToSession = (teacherId: string, session: ExamSessionSlot): boolean => {
    const dp = `${session.date}|${session.period}`;
    if (isBusy(dp, teacherId)) return false;
    if (blockedSlotKeys.get(teacherId)?.has(dp)) return false;
    if (session.subjectDept && teacherSubjects.get(teacherId)?.has(session.subjectDept)) {
      return false;
    }
    if (session.homeroomClass) {
      const clsKey = normalizeClassKey(session.homeroomClass);
      if (teacherClasses.get(teacherId)?.has(clsKey)) return false;
      if (childClassKeys.get(teacherId)?.has(clsKey)) return false;
    }
    // Check child class against roomName as well
    const roomKey = normalizeClassKey(session.roomName);
    const childKeys = childClassKeys.get(teacherId);
    if (childKeys) {
      for (const ck of childKeys) {
        if (ck && roomKey.includes(ck)) return false;
      }
    }
    return true;
  };

  const pickNextTeacher = (
    candidates: typeof teachers,
    roleField: "mainCount" | "subCount" | "selfStudyCount" | "hallwayCount"
  ) => {
    if (candidates.length === 0) return undefined;
    return candidates.slice().sort((a, b) => {
      const fa = fairnessMap.get(a.id)!;
      const fb = fairnessMap.get(b.id)!;
      if (fa.totalCount !== fb.totalCount) return fa.totalCount - fb.totalCount;
      if (fa[roleField] !== fb[roleField]) return fa[roleField] - fb[roleField];
      return a.id.localeCompare(b.id);
    })[0];
  };

  const sortedSessions = sessions
    .filter((s) => s.examPlanId === plan.id)
    .slice()
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.period - b.period ||
        a.roomName.localeCompare(b.roomName, "ko-KR")
    );

  const assignments: ExamProctorAssignment[] = [];
  const unassignedWarnings: string[] = [];

  for (const session of sortedSessions) {
    const dp = `${session.date}|${session.period}`;
    const warnings: string[] = [];
    const roleField = session.roomType === "SELF_STUDY" ? "selfStudyCount" : "mainCount";

    const eligiblePrimary = teachers.filter((t) => canAssignToSession(t.id, session));
    const primary = pickNextTeacher(eligiblePrimary, roleField);

    let secondary: (typeof teachers)[number] | undefined;

    if (primary) {
      markBusy(dp, primary.id);
      const pf = fairnessMap.get(primary.id)!;
      pf[roleField] += 1;
      pf.totalCount += 1;
    } else {
      const msg = `${session.date} ${session.period}교시 ${session.roomName}(${session.subjectName}) 정감독 배정 가능 인원 부족`;
      warnings.push("정감독 가용 인원 부족");
      unassignedWarnings.push(msg);
    }

    if (plan.proctorsPerRoom === 2 && session.roomType !== "SELF_STUDY") {
      const eligibleSecondary = teachers.filter((t) => canAssignToSession(t.id, session));
      secondary = pickNextTeacher(eligibleSecondary, "subCount");
      if (secondary) {
        markBusy(dp, secondary.id);
        const sf = fairnessMap.get(secondary.id)!;
        sf.subCount += 1;
        sf.totalCount += 1;
      } else {
        const msg = `${session.date} ${session.period}교시 ${session.roomName}(${session.subjectName}) 부감독 인원 부족 (1인 감독 전환 필요)`;
        warnings.push("부감독 인원 부족 (복도감독으로 보완)");
        unassignedWarnings.push(msg);
      }
    }

    assignments.push({
      slotId: session.id,
      date: session.date,
      period: session.period,
      grade: session.grade,
      roomName: session.roomName,
      roomType: session.roomType,
      subjectName: session.subjectName,
      primaryProctorId: primary?.id,
      primaryProctorName: primary?.name,
      secondaryProctorId: secondary?.id,
      secondaryProctorName: secondary?.name,
      warnings,
    });
  }

  // Hallway proctors per unique (date, period)
  const uniqueSlots: { date: string; period: number }[] = [];
  const seenDP = new Set<string>();
  for (const s of sortedSessions) {
    const dp = `${s.date}|${s.period}`;
    if (!seenDP.has(dp)) {
      seenDP.add(dp);
      uniqueSlots.push({ date: s.date, period: s.period });
    }
  }

  const hallwayAssignments: ExamHallwayAssignment[] = [];
  for (const slot of uniqueSlots) {
    const dp = `${slot.date}|${slot.period}`;
    for (let idx = 0; idx < plan.hallwayProctorsPerSlot; idx += 1) {
      const eligible = teachers.filter(
        (t) => !isBusy(dp, t.id) && !(blockedSlotKeys.get(t.id)?.has(dp) ?? false)
      );
      const picked = pickNextTeacher(eligible, "hallwayCount");
      if (picked) {
        markBusy(dp, picked.id);
        const hf = fairnessMap.get(picked.id)!;
        hf.hallwayCount += 1;
        hf.totalCount += 1;
        hallwayAssignments.push({
          date: slot.date,
          period: slot.period,
          proctorId: picked.id,
          proctorName: picked.name,
          zone: idx === 0 ? "본관·별관 전층 복도" : `추가 복도 구역 ${idx + 1}`,
        });
      } else {
        unassignedWarnings.push(`${slot.date} ${slot.period}교시 복도감독 가용 인원 부족`);
      }
    }
  }

  // Desk transfer plan
  const deskTransferPlan: ExamDeskTransferRow[] = sortedSessions.map((s) => {
    const deltaDesks = s.examineeCount - s.roomDeskCapacity;
    const actionNote =
      deltaDesks > 0
        ? `책걸상 +${deltaDesks}조 보충 필요`
        : deltaDesks < 0
        ? `여유 ${Math.abs(deltaDesks)}조 (타 실 이동 가능)`
        : "적정 (이동 불필요)";
    return {
      slotId: s.id,
      date: s.date,
      period: s.period,
      roomName: s.roomName,
      roomType: s.roomType,
      subjectName: s.subjectName,
      examineeCount: s.examineeCount,
      roomDeskCapacity: s.roomDeskCapacity,
      deltaDesks,
      actionNote,
    };
  });

  const fairness = Array.from(fairnessMap.values()).sort(
    (a, b) => b.totalCount - a.totalCount || a.teacherName.localeCompare(b.teacherName, "ko-KR")
  );

  return {
    examPlanId: plan.id,
    generatedAt: new Date().toISOString(),
    assignments,
    hallwayAssignments,
    fairness,
    deskTransferPlan,
    syncedExclusionsCount: synced.length,
    unassignedWarnings,
  };
}
