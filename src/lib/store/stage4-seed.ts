import type {
  AcademicYearArchive,
  AuditLogEntry,
  NotificationChannelConfig,
  StaffUser,
  SubstitutionRecord,
  TimetableEntry,
  WeekdayKey,
} from "@/types/domain";

export function createDefaultTimetableEntries(
  _users: StaffUser[],
  schoolId: string
): TimetableEntry[] {
  const rows: Array<[string, string, string, WeekdayKey, number, string, string, string?]> = [
    // 정민재 (수학과, 1-1 담임)
    ["user-jung", "정민재", "수학과", "MON", 1, "1-1", "공통수학2", "1-1실"],
    ["user-jung", "정민재", "수학과", "MON", 3, "1-2", "공통수학2", "1-2실"],
    ["user-jung", "정민재", "수학과", "TUE", 2, "1-1", "공통수학2", "1-1실"],
    ["user-jung", "정민재", "수학과", "TUE", 5, "2-1", "수학I", "2-1실"],
    ["user-jung", "정민재", "수학과", "WED", 2, "1-2", "공통수학2", "1-2실"],
    ["user-jung", "정민재", "수학과", "THU", 1, "2-1", "수학I", "2-1실"],
    ["user-jung", "정민재", "수학과", "THU", 4, "1-1", "공통수학2", "1-1실"],
    ["user-jung", "정민재", "수학과", "FRI", 2, "1-2", "공통수학2", "1-2실"],

    // 이준호 (수학과, 교육과정부장) - 화 2교시 공강으로 정민재 동교과 보결 최적!
    ["user-lee", "이준호", "수학과", "MON", 2, "2-2", "수학I", "2-2실"],
    ["user-lee", "이준호", "수학과", "MON", 4, "3-1", "미적분", "3-1실"],
    ["user-lee", "이준호", "수학과", "TUE", 1, "2-2", "수학I", "2-2실"],
    ["user-lee", "이준호", "수학과", "TUE", 4, "3-1", "미적분", "3-1실"],
    ["user-lee", "이준호", "수학과", "WED", 3, "2-2", "수학I", "2-2실"],
    ["user-lee", "이준호", "수학과", "THU", 2, "3-1", "미적분", "3-1실"],
    ["user-lee", "이준호", "수학과", "FRI", 3, "2-2", "수학I", "2-2실"],

    // 김도현 (국어과, 교무기획부장) - 화 2교시 공강 & 1-1 수업교환 가능(목 2교시)!
    ["user-kim", "김도현", "국어과", "MON", 2, "1-1", "공통국어2", "1-1실"],
    ["user-kim", "김도현", "국어과", "TUE", 3, "1-2", "공통국어2", "1-2실"],
    ["user-kim", "김도현", "국어과", "WED", 1, "2-1", "문학", "2-1실"],
    ["user-kim", "김도현", "국어과", "THU", 2, "1-1", "공통국어2", "1-1실"],
    ["user-kim", "김도현", "국어과", "FRI", 4, "2-1", "문학", "2-1실"],

    // 윤하선 (국어과, 2-2 담임)
    ["user-yoon", "윤하선", "국어과", "MON", 3, "2-2", "문학", "2-2실"],
    ["user-yoon", "윤하선", "국어과", "TUE", 2, "2-2", "문학", "2-2실"],
    ["user-yoon", "윤하선", "국어과", "WED", 4, "1-2", "공통국어2", "1-2실"],
    ["user-yoon", "윤하선", "국어과", "THU", 3, "2-2", "문학", "2-2실"],
    ["user-yoon", "윤하선", "국어과", "FRI", 1, "1-2", "공통국어2", "1-2실"],

    // 박서윤 (영어과, 연구평가부장) - 1-1 수업 보유(수 2교시), 화 2교시 공강
    ["user-park", "박서윤", "영어과", "MON", 4, "1-1", "공통영어2", "1-1실"],
    ["user-park", "박서윤", "영어과", "TUE", 4, "2-1", "영어I", "2-1실"],
    ["user-park", "박서윤", "영어과", "WED", 2, "1-1", "공통영어2", "1-1실"],
    ["user-park", "박서윤", "영어과", "THU", 5, "3-1", "영어독해와작문", "3-1실"],
    ["user-park", "박서윤", "영어과", "FRI", 2, "2-1", "영어I", "2-1실"],

    // 한유진 (사회과, 1-2 담임) - 화 2교시 공강 & 동학년(1학년)
    ["user-han", "한유진", "사회과", "MON", 1, "1-2", "통합사회2", "1-2실"],
    ["user-han", "한유진", "사회과", "TUE", 3, "1-1", "통합사회2", "1-1실"],
    ["user-han", "한유진", "사회과", "WED", 1, "1-2", "통합사회2", "1-2실"],
    ["user-han", "한유진", "사회과", "THU", 2, "2-2", "생활과윤리", "사회5실(이동)"],
    ["user-han", "한유진", "사회과", "FRI", 1, "1-1", "통합사회2", "1-1실"],

    // 오승우 (과학과, 2-1 담임)
    ["user-oh", "오승우", "과학과", "MON", 2, "2-1", "물리학I", "과학1실"],
    ["user-oh", "오승우", "과학과", "TUE", 1, "1-1", "통합과학2", "1-1실"],
    ["user-oh", "오승우", "과학과", "TUE", 2, "2-1", "물리학I", "과학1실"],
    ["user-oh", "오승우", "과학과", "WED", 3, "1-2", "통합과학2", "1-2실"],
    ["user-oh", "오승우", "과학과", "THU", 4, "2-1", "물리학I", "과학1실"],
    ["user-oh", "오승우", "과학과", "FRI", 3, "1-1", "통합과학2", "1-1실"],

    // 신태호 (정보기술과, 3-1 담임)
    ["user-shin", "신태호", "정보기술과", "MON", 3, "3-1", "정보", "정보실"],
    ["user-shin", "신태호", "정보기술과", "TUE", 5, "1-2", "정보", "정보실"],
    ["user-shin", "신태호", "정보기술과", "WED", 2, "2-1", "인공지능기초", "정보실"],
    ["user-shin", "신태호", "정보기술과", "THU", 1, "3-1", "정보", "정보실"],
    ["user-shin", "신태호", "정보기술과", "FRI", 4, "1-1", "정보", "정보실"],
  ];

  return rows.map((r, idx) => ({
    id: `tt-${String(idx + 1).padStart(3, "0")}`,
    schoolId,
    teacherId: r[0],
    teacherName: r[1],
    subjectDept: r[2],
    weekday: r[3],
    period: r[4],
    className: r[5],
    subjectName: r[6],
    roomName: r[7],
  }));
}

export function createDefaultSubstitutions(schoolId: string): SubstitutionRecord[] {
  return [
    {
      id: "sub-req-001",
      schoolId,
      date: "2026-12-22",
      weekday: "TUE",
      period: 2,
      className: "1-1",
      subjectName: "공통수학2",
      subjectDept: "수학과",
      absentTeacherId: "user-jung",
      absentTeacherName: "정민재",
      absenceReason: "교육청 고교학점제 협의회 관외출장",
      kind: "SUBSTITUTE",
      status: "OPEN",
      note: "공통수학2 연습문제 풀이 유인물 교탁 비치 예정",
      createdAt: "2026-12-20T09:10:00+09:00",
      updatedAt: "2026-12-20T09:10:00+09:00",
    },
    {
      id: "sub-req-002",
      schoolId,
      date: "2026-12-21",
      weekday: "MON",
      period: 3,
      className: "2-2",
      subjectName: "문학",
      subjectDept: "국어과",
      absentTeacherId: "user-yoon",
      absentTeacherName: "윤하선",
      absenceReason: "반일연가(병원 진료)",
      kind: "SUBSTITUTE",
      substituteTeacherId: "user-kim",
      substituteTeacherName: "김도현",
      status: "ACCEPTED",
      note: "동교과 국어과 보결 수락 완료",
      createdAt: "2026-12-19T14:20:00+09:00",
      updatedAt: "2026-12-19T15:05:00+09:00",
    },
  ];
}

export function createDefaultNotificationConfig(): NotificationChannelConfig {
  return {
    webhookEnabled: false,
    webhookType: "GOOGLE_CHAT",
    webhookUrl: "",
    resendFromEmail: process.env.RESEND_FROM_EMAIL || "gyomusil@hanbit.hs.kr",
    notifyOnDeadline: true,
    notifyOnSubstitution: true,
    notifyOnSwap: true,
  };
}

export function createDefaultAuditLogs(schoolId: string): AuditLogEntry[] {
  return [
    {
      id: "aud-init-003",
      schoolId,
      actorId: "user-lee",
      actorName: "이준호",
      actorRole: "MANAGER",
      action: "TIMETABLE_SEEDED",
      targetType: "TIMETABLE",
      targetLabel: "2026학년도 2학기 기본 시간표",
      detail: "교사 8명 기준 주간 시간표 46시수 초기 로드",
      createdAt: "2026-12-19T16:10:00+09:00",
    },
    {
      id: "aud-init-002",
      schoolId,
      actorId: "user-park",
      actorName: "박서윤",
      actorRole: "MANAGER",
      action: "EXAM_PLAN_UPDATED",
      targetType: "EXAM",
      targetLabel: "2026-2 기말고사",
      detail: "이동수업 교실 책상 수량 검증 항목 반영",
      createdAt: "2026-12-18T11:30:00+09:00",
    },
    {
      id: "aud-init-001",
      schoolId,
      actorId: "user-kim",
      actorName: "김도현",
      actorRole: "ADMIN",
      action: "SYSTEM_INITIALIZED",
      targetType: "SCHOOL",
      targetLabel: "한빛고등학교 교무 ERP",
      detail: "초기 교직원 명부 및 표준 템플릿 7종 구성 완료",
      createdAt: "2026-12-15T09:00:00+09:00",
    },
  ];
}

export function createDefaultAcademicYearArchives(): AcademicYearArchive[] {
  return [
    {
      id: "arch-2025-2",
      academicYear: 2025,
      semester: 2,
      archivedAt: "2026-02-28T17:00:00+09:00",
      archivedBy: "김도현",
      stats: {
        collections: 28,
        submissions: 412,
        notices: 64,
        allowanceActivities: 186,
        supervisionSlots: 210,
        examPlans: 2,
        substitutions: 94,
      },
    },
  ];
}
