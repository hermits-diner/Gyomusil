import type {
  AllowanceActivity,
  CreditSupportProgram,
  CreditSupportSession,
  GyomusilDatabase,
} from "@/types/domain";

export function syncCreditSessionToAllowance(
  db: GyomusilDatabase,
  program: CreditSupportProgram,
  session: CreditSupportSession
): void {
  if (session.status === "DONE") {
    const existing = session.linkedAllowanceActivityId
      ? db.allowanceActivities.find((a) => a.id === session.linkedAllowanceActivityId)
      : undefined;

    const programName = `[최성보자동] ${program.grade} ${program.subjectName} ${program.type} - ${session.topic}`;
    if (existing) {
      existing.teacherId = program.teacherId;
      existing.teacherName = program.teacherName;
      existing.programName = programName;
      existing.date = session.date;
      existing.startTime = session.startTime;
      existing.endTime = session.endTime;
      existing.note = `최성보(${program.id}) 자동 연동`;
    } else {
      const actId = `act-cs-${session.id}`;
      const activity: AllowanceActivity = {
        id: actId,
        schoolId: db.school.id,
        teacherId: program.teacherId,
        teacherName: program.teacherName,
        category: "최성보",
        programName,
        date: session.date,
        startTime: session.startTime,
        endTime: session.endTime,
        note: `최성보(${program.id}) 자동 연동`,
      };
      db.allowanceActivities.unshift(activity);
      session.linkedAllowanceActivityId = actId;
    }
  } else if (session.linkedAllowanceActivityId) {
    db.allowanceActivities = db.allowanceActivities.filter(
      (a) => a.id !== session.linkedAllowanceActivityId
    );
    session.linkedAllowanceActivityId = undefined;
  }
}

export function computeCreditSupportSummary(programs: CreditSupportProgram[]) {
  const perProgram = programs.map((p) => {
    const doneSessions = p.sessions.filter((s) => s.status === "DONE").length;
    const hourRate =
      p.requiredHours > 0 ? Math.min(100, Math.round((doneSessions / p.requiredHours) * 100)) : 0;
    const studentCompletionRate =
      p.targetStudentCodes.length > 0
        ? Math.round((p.completedStudentCodes.length / p.targetStudentCodes.length) * 100)
        : 0;
    return {
      programId: p.id,
      doneSessions,
      hourRate,
      studentCompletionRate,
      atRisk: p.status !== "COMPLETED" && doneSessions < p.requiredHours,
      linkedAllowanceCount: p.sessions.filter((s) => Boolean(s.linkedAllowanceActivityId)).length,
    };
  });

  const totalTargetStudents = programs.reduce((acc, p) => acc + p.targetStudentCodes.length, 0);
  const totalCompletedStudents = programs.reduce(
    (acc, p) => acc + p.completedStudentCodes.length,
    0
  );
  const totalDoneSessions = perProgram.reduce((acc, r) => acc + r.doneSessions, 0);
  const totalRequiredHours = programs.reduce((acc, p) => acc + p.requiredHours, 0);
  const totalLinkedAllowance = perProgram.reduce((acc, r) => acc + r.linkedAllowanceCount, 0);

  return {
    totalPrograms: programs.length,
    totalTargetStudents,
    totalCompletedStudents,
    totalDoneSessions,
    totalRequiredHours,
    totalLinkedAllowance,
    atRiskCount: perProgram.filter((r) => r.atRisk).length,
    byId: Object.fromEntries(perProgram.map((r) => [r.programId, r])),
  };
}
