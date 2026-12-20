import type {
  AllowanceActivity,
  AllowanceCategory,
  AllowanceConfig,
  StaffLeaveRecord,
} from "@/types/domain";

export type VerificationStatus =
  | "PAYABLE"
  | "PARTIAL_OK"
  | "BLOCKED_OVERLAP"
  | "BLOCKED_SHORT";

export interface AllowanceVerificationRow {
  activity: AllowanceActivity;
  rawMinutes: number;
  activityOverlapMinutes: number;
  leaveOverlapMinutes: number;
  trainingOverlapMinutes: number;
  totalOverlapMinutes: number;
  netMinutes: number;
  recognizedHours: number;
  hourlyRate: number;
  payableAmount: number;
  status: VerificationStatus;
  reasons: string[];
}

export interface AllowanceStaffSummary {
  teacherName: string;
  totalSessions: number;
  payableSessions: number;
  blockedSessions: number;
  totalRecognizedHours: number;
  totalPayableAmount: number;
  byCategory: Record<AllowanceCategory, number>;
}

export interface AllowanceVerificationResult {
  rows: AllowanceVerificationRow[];
  summaries: AllowanceStaffSummary[];
  totals: {
    totalActivities: number;
    payableCount: number;
    partialCount: number;
    blockedCount: number;
    totalPayableAmount: number;
  };
}

function toMinutes(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

type Interval = [number, number];

function overlapInterval(a: Interval, b: Interval): Interval | null {
  const start = Math.max(a[0], b[0]);
  const end = Math.min(a[1], b[1]);
  return end > start ? [start, end] : null;
}

function mergedDuration(intervals: Interval[]): number {
  if (intervals.length === 0) return 0;
  const sorted = intervals.slice().sort((a, b) => a[0] - b[0]);
  let total = 0;
  let [curStart, curEnd] = sorted[0];
  for (let i = 1; i < sorted.length; i += 1) {
    const [s, e] = sorted[i];
    if (s <= curEnd) {
      curEnd = Math.max(curEnd, e);
    } else {
      total += curEnd - curStart;
      curStart = s;
      curEnd = e;
    }
  }
  total += curEnd - curStart;
  return total;
}

export function verifyAllowances(
  activities: AllowanceActivity[],
  leaves: StaffLeaveRecord[],
  config: AllowanceConfig
): AllowanceVerificationResult {
  const minUnit = Math.max(10, config.minMinutesPerHour || 50);

  const sortedActivities = activities
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));

  const rows: AllowanceVerificationRow[] = sortedActivities.map((act) => {
    const s = toMinutes(act.startTime);
    const e = toMinutes(act.endTime);
    const hourlyRate = config.hourlyRates[act.category] ?? 0;

    if (s === null || e === null || e <= s) {
      return {
        activity: act,
        rawMinutes: 0,
        activityOverlapMinutes: 0,
        leaveOverlapMinutes: 0,
        trainingOverlapMinutes: 0,
        totalOverlapMinutes: 0,
        netMinutes: 0,
        recognizedHours: 0,
        hourlyRate,
        payableAmount: 0,
        status: "BLOCKED_SHORT",
        reasons: ["시작/종료 시각 형식이 올바르지 않습니다."],
      };
    }

    const actRange: Interval = [s, e];
    const rawMinutes = e - s;
    const reasons: string[] = [];

    const actOverlaps: Interval[] = [];
    const leaveOverlaps: Interval[] = [];
    const trainingOverlaps: Interval[] = [];

    const teacherKey = act.teacherName.trim();

    // 1. 타 교육활동과의 시간 중복
    for (const other of activities) {
      if (other.id === act.id) continue;
      if (other.date !== act.date || other.teacherName.trim() !== teacherKey) continue;
      const os = toMinutes(other.startTime);
      const oe = toMinutes(other.endTime);
      if (os === null || oe === null || oe <= os) continue;
      const ov = overlapInterval(actRange, [os, oe]);
      if (ov) {
        actOverlaps.push(ov);
        reasons.push(
          `타 활동 중첩(${ov[1] - ov[0]}분): ${other.programName} (${other.startTime}~${other.endTime})`
        );
      }
    }

    // 2. 복무 및 연수/전학공 기록과의 시간 중복
    for (const lv of leaves) {
      if (lv.date !== act.date || lv.teacherName.trim() !== teacherKey) continue;
      const ls = toMinutes(lv.startTime);
      const le = toMinutes(lv.endTime);
      if (ls === null || le === null || le <= ls) continue;
      const ov = overlapInterval(actRange, [ls, le]);
      if (!ov) continue;
      const mins = ov[1] - ov[0];
      if (lv.kind === "연수/전학공") {
        trainingOverlaps.push(ov);
        reasons.push(`연수/전학공 중첩(${mins}분): ${lv.title} (${lv.startTime}~${lv.endTime})`);
      } else {
        leaveOverlaps.push(ov);
        reasons.push(`복무(${lv.kind}) 중첩(${mins}분): ${lv.title} (${lv.startTime}~${lv.endTime})`);
      }
    }

    const activityOverlapMinutes = mergedDuration(actOverlaps);
    const leaveOverlapMinutes = mergedDuration(leaveOverlaps);
    const trainingOverlapMinutes = mergedDuration(trainingOverlaps);
    const totalOverlapMinutes = mergedDuration([
      ...actOverlaps,
      ...leaveOverlaps,
      ...trainingOverlaps,
    ]);
    const netMinutes = Math.max(0, rawMinutes - totalOverlapMinutes);

    let status: VerificationStatus;
    if (leaveOverlapMinutes > 0 || activityOverlapMinutes > 0) {
      status = "BLOCKED_OVERLAP";
    } else if (trainingOverlapMinutes > 0) {
      if (netMinutes >= minUnit) {
        status = "PARTIAL_OK";
        reasons.push(`중첩 ${trainingOverlapMinutes}분 제외 후 순수 ${netMinutes}분 확보(기준 ${minUnit}분 충족)`);
      } else {
        status = "BLOCKED_OVERLAP";
        reasons.push(`중첩 ${trainingOverlapMinutes}분 제외 시 순수 ${netMinutes}분으로 기준(${minUnit}분) 미달`);
      }
    } else if (rawMinutes < minUnit) {
      status = "BLOCKED_SHORT";
      reasons.push(`운영 시간(${rawMinutes}분)이 1시간 인정 기준(${minUnit}분) 미달`);
    } else {
      status = "PAYABLE";
      reasons.push("중복 없음 · 인정 기준 충족");
    }

    const recognizedHours =
      status === "PAYABLE" || status === "PARTIAL_OK" ? Math.floor(netMinutes / minUnit) : 0;
    const payableAmount = recognizedHours * hourlyRate;

    return {
      activity: act,
      rawMinutes,
      activityOverlapMinutes,
      leaveOverlapMinutes,
      trainingOverlapMinutes,
      totalOverlapMinutes,
      netMinutes,
      recognizedHours,
      hourlyRate,
      payableAmount,
      status,
      reasons,
    };
  });

  const summaryMap = new Map<string, AllowanceStaffSummary>();
  for (const r of rows) {
    const key = r.activity.teacherName.trim();
    let item = summaryMap.get(key);
    if (!item) {
      item = {
        teacherName: key,
        totalSessions: 0,
        payableSessions: 0,
        blockedSessions: 0,
        totalRecognizedHours: 0,
        totalPayableAmount: 0,
        byCategory: {
          보결수당: 0,
          교과보충: 0,
          최성보: 0,
          방과후: 0,
        },
      };
      summaryMap.set(key, item);
    }
    item.totalSessions += 1;
    if (r.status === "PAYABLE" || r.status === "PARTIAL_OK") {
      item.payableSessions += 1;
      item.totalRecognizedHours += r.recognizedHours;
      item.totalPayableAmount += r.payableAmount;
      item.byCategory[r.activity.category] += r.payableAmount;
    } else {
      item.blockedSessions += 1;
    }
  }

  const summaries = Array.from(summaryMap.values()).sort((a, b) =>
    a.teacherName.localeCompare(b.teacherName, "ko-KR")
  );

  const totals = {
    totalActivities: rows.length,
    payableCount: rows.filter((r) => r.status === "PAYABLE").length,
    partialCount: rows.filter((r) => r.status === "PARTIAL_OK").length,
    blockedCount: rows.filter(
      (r) => r.status === "BLOCKED_OVERLAP" || r.status === "BLOCKED_SHORT"
    ).length,
    totalPayableAmount: rows.reduce((acc, r) => acc + r.payableAmount, 0),
  };

  return { rows, summaries, totals };
}
