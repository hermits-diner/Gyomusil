import type {
  ApprovalLineRule,
  CalendarEvent,
  StaffNotice,
  StudentBriefing,
} from "@/types/domain";

const SCHOOL_ID = "school-hanbit-hs";

export const DEFAULT_USER_EXTENSIONS: Record<
  string,
  { extensionNumber: string; dutyKeywords: string[] }
> = {
  "user-kim": {
    extensionNumber: "201",
    dutyKeywords: ["교무총괄", "학사일정", "부장회의", "주간업무", "교원인사", "규정"],
  },
  "user-park": {
    extensionNumber: "211",
    dutyKeywords: ["법정의무연수", "공개수업", "전문적학습공동체", "학교교육계획", "방과후"],
  },
  "user-lee": {
    extensionNumber: "221",
    dutyKeywords: ["고교학점제", "선택과목", "수강신청", "교과서", "최성보", "공동교육과정"],
  },
  "user-jung": {
    extensionNumber: "202",
    dutyKeywords: ["시간표", "결보강", "보결수당", "컴시간", "1학년1반 담임"],
  },
  "user-han": {
    extensionNumber: "231",
    dutyKeywords: ["진로진학", "모의고사", "입시설명회", "대입상담", "1학년2반 담임"],
  },
  "user-oh": {
    extensionNumber: "241",
    dutyKeywords: ["생활지도", "학교폭력", "안전교육", "교복", "2학년1반 담임"],
  },
  "user-yoon": {
    extensionNumber: "251",
    dutyKeywords: ["동아리", "봉사활동", "학생자치", "교내대회", "2학년2반 담임"],
  },
  "user-shin": {
    extensionNumber: "261",
    dutyKeywords: ["크롬북", "스마트기기", "와이파이", "특별실", "리로스쿨", "3학년1반 담임"],
  },
  "user-choi": {
    extensionNumber: "200",
    dutyKeywords: ["공문수발", "제증명", "초과근무", "주간일지", "장학금", "야자행정"],
  },
  "user-kang": {
    extensionNumber: "203",
    dutyKeywords: ["정기고사", "시험감독표", "학업성적관리", "결시자인정점", "생기부점검"],
  },
};

export function createDefaultNotices(allUserIds: string[], homeroomIds: string[]): StaffNotice[] {
  return [
    {
      id: "notice-1",
      schoolId: SCHOOL_ID,
      deptName: "교무기획부",
      authorId: "user-kim",
      authorName: "김도현",
      title: "[필독] 2학기 기말고사 보안 연수 및 평가관리실 출입 지침 안내",
      content:
        "기말고사 출제원안 제출 시 반드시 파일 암호를 설정하시고, 메신저·이메일 전송은 금지됩니다. 인쇄 의뢰 및 파지 반납은 평가관리실 출입대장 서명 후 진행해 주세요.",
      isPinned: true,
      requireAck: true,
      targetPreset: "ALL_TEACHERS",
      targetUserIds: allUserIds.filter((id) => id !== "user-choi"),
      acks: [
        { userId: "user-kim", userName: "김도현", ackedAt: "2026-12-18T09:10:00+09:00" },
        { userId: "user-park", userName: "박서윤", ackedAt: "2026-12-18T09:42:00+09:00" },
        { userId: "user-lee", userName: "이준호", ackedAt: "2026-12-18T10:15:00+09:00" },
        { userId: "user-kang", userName: "강보람", ackedAt: "2026-12-18T11:05:00+09:00" },
      ],
      createdAt: "2026-12-18T09:00:00+09:00",
    },
    {
      id: "notice-2",
      schoolId: SCHOOL_ID,
      deptName: "학생생활안전부",
      authorId: "user-oh",
      authorName: "오승우",
      title: "동절기 학급별 화재·전열기구 안전점검 및 하교 시 창문 단속 요청",
      content:
        "최근 한파로 개인 전열기구 반입이 늘고 있습니다. 담임 선생님들께서는 종례 시 교실 멀티탭 전원 차단과 창문 시건 여부를 확인해 주시기 바랍니다.",
      isPinned: false,
      requireAck: true,
      targetPreset: "HOMEROOM_TEACHERS",
      targetUserIds: homeroomIds,
      acks: [
        { userId: "user-oh", userName: "오승우", ackedAt: "2026-12-19T08:30:00+09:00" },
        { userId: "user-han", userName: "한유진", ackedAt: "2026-12-19T09:15:00+09:00" },
      ],
      createdAt: "2026-12-19T08:25:00+09:00",
    },
    {
      id: "notice-3",
      schoolId: SCHOOL_ID,
      deptName: "교육정보부",
      authorId: "user-shin",
      authorName: "신태호",
      title: "교무실 공용 복합기 토너 교체 및 인쇄용지 비치 위치 안내",
      content:
        "본관 2층 교무실 복합기 토너를 신규 교체했습니다. 대량 시험지·학습지 인쇄는 가급적 1층 인쇄실 리소그래프를 이용해 주세요.",
      isPinned: false,
      requireAck: false,
      targetPreset: "ALL_STAFF",
      targetUserIds: allUserIds,
      acks: [],
      createdAt: "2026-12-19T13:10:00+09:00",
    },
  ];
}

export function createDefaultStudentBriefings(): StudentBriefing[] {
  const today = new Date().toISOString().slice(0, 10);
  return [
    {
      id: "brief-1",
      schoolId: SCHOOL_ID,
      briefingDate: today,
      gradeScope: "전체",
      deptName: "교무기획부",
      authorId: "user-kang",
      authorName: "강보람",
      title: "기말고사 시정표 변경 및 반입금지 전자기기 안내",
      content:
        "기말고사 기간(12.28~12.31) 1교시 시작은 08:40입니다. 스마트워치·무선이어폰·휴대전화는 조회 시 전량 수거하며 미제출 적발 시 부정행위 처리됩니다.",
      createdAt: `${today}T07:50:00+09:00`,
    },
    {
      id: "brief-2",
      schoolId: SCHOOL_ID,
      briefingDate: today,
      gradeScope: "2학년",
      deptName: "진로진학상담부",
      authorId: "user-han",
      authorName: "한유진",
      title: "2학년 진학 전략 설명회 대강당 이동 안내",
      content:
        "화요일 6~7교시 진학 전략 설명회가 대강당에서 열립니다. 5교시 종료 후 필기구만 지참해 반 번호순으로 착석하도록 안내해 주세요.",
      createdAt: `${today}T08:05:00+09:00`,
    },
    {
      id: "brief-3",
      schoolId: SCHOOL_ID,
      briefingDate: today,
      gradeScope: "1학년",
      deptName: "교육정보부",
      authorId: "user-shin",
      authorName: "신태호",
      title: "1학년 학생용 크롬북 충전함 반납 및 파손 신고",
      content:
        "목요일 방과후 일괄 점검 예정입니다. 충전기 누락이나 액정 파손이 있는 학생은 학급 정보부장을 통해 미리 교육정보부에 신고하게 해 주세요.",
      createdAt: `${today}T08:15:00+09:00`,
    },
  ];
}

export function createDefaultApprovalLines(): ApprovalLineRule[] {
  return [
    {
      id: "apv-1",
      schoolId: SCHOOL_ID,
      category: "복무",
      caseName: "연가 · 조퇴 · 외출 (일반 교사)",
      conditionNote: "1~3일 이내 일반 복무 신청 (NEIS 개인근무상황)",
      steps: [
        { role: "본인(기안)", kind: "DRAFT" },
        { role: "소속 부장(검토)", kind: "REVIEW" },
        { role: "교감(전결)", kind: "APPROVE" },
      ],
      referenceNote: "수업이 있는 경우 수업계에 결보강·수업교체 사전 통보 필수",
    },
    {
      id: "apv-2",
      schoolId: SCHOOL_ID,
      category: "복무",
      caseName: "병가 (연 누계 6일 초과) 및 특별휴가",
      conditionNote: "진단서 첨부 대상 병가, 경조사·출산 등 특별휴가",
      steps: [
        { role: "본인(기안)", kind: "DRAFT" },
        { role: "소속 부장(검토)", kind: "REVIEW" },
        { role: "교감(검토)", kind: "REVIEW" },
        { role: "교장(최종결재)", kind: "APPROVE" },
      ],
      referenceNote: "연 누계 6일 초과 병가는 반드시 의사 진단서 첨부 (감사 중점 점검)",
    },
    {
      id: "apv-3",
      schoolId: SCHOOL_ID,
      category: "복무",
      caseName: "교육공무원법 제41조 연수 (방학 중)",
      conditionNote: "방학 중 근무지 외 연수 신청",
      steps: [
        { role: "본인(기안)", kind: "DRAFT" },
        { role: "교무기획부장(검토)", kind: "REVIEW" },
        { role: "교감(검토)", kind: "REVIEW" },
        { role: "교장(최종결재)", kind: "APPROVE" },
      ],
      referenceNote: "연수 계획서(목적·기간·장소)를 근무상황 사유란에 구체 기재",
    },
    {
      id: "apv-4",
      schoolId: SCHOOL_ID,
      category: "출장",
      caseName: "관내 출장 (여비 부지급 / 공문 근거)",
      conditionNote: "일반 교사 관내 회의·연수·학생 인솔",
      steps: [
        { role: "본인(기안)", kind: "DRAFT" },
        { role: "소속 부장(검토)", kind: "REVIEW" },
        { role: "교감(전결)", kind: "APPROVE" },
      ],
      referenceNote: "4시간 미만 1만 원 / 4시간 이상 2만 원 여비 지급 시 행정실 협조 포함",
    },
    {
      id: "apv-5",
      schoolId: SCHOOL_ID,
      category: "출장",
      caseName: "관외 출장 (여비 지급 또는 부장교사)",
      conditionNote: "타 시·도 출장 및 여비 수반 출장",
      steps: [
        { role: "본인(기안)", kind: "DRAFT" },
        { role: "소속 부장(검토)", kind: "REVIEW" },
        { role: "행정실장(협조)", kind: "COOP" },
        { role: "교감(검토)", kind: "REVIEW" },
        { role: "교장(최종결재)", kind: "APPROVE" },
      ],
      referenceNote: "초과근무·교과보충 수당 시간과 출장 시간이 겹치지 않도록 주의",
    },
    {
      id: "apv-6",
      schoolId: SCHOOL_ID,
      category: "예산·회계",
      caseName: "소액 물품 구입 및 행사비 품의 (K-에듀파인)",
      conditionNote: "부서·교과 기본운영비 집행 (200만 원 미만)",
      steps: [
        { role: "담당자(기안)", kind: "DRAFT" },
        { role: "소속 부장(검토)", kind: "REVIEW" },
        { role: "행정실장(협조)", kind: "COOP" },
        { role: "교감(검토)", kind: "REVIEW" },
        { role: "교장(최종결재)", kind: "APPROVE" },
      ],
      referenceNote: "Gyomusil '예산·물품 수요조사' 엑셀을 품목내역으로 업로드하면 입력 시간 단축",
    },
    {
      id: "apv-7",
      schoolId: SCHOOL_ID,
      category: "학사·평가",
      caseName: "정기고사 결시자 인정점 및 학업성적관리위 심의",
      conditionNote: "결시자 인정점 확정·이의신청 재채점·생기부 정정대장",
      steps: [
        { role: "평가계(기안)", kind: "DRAFT" },
        { role: "교무기획부장(검토)", kind: "REVIEW" },
        { role: "교감(검토)", kind: "REVIEW" },
        { role: "교장(최종결재)", kind: "APPROVE" },
      ],
      referenceNote: "학업성적관리위원회 회의록 및 증빙서류 스캔본 필수 첨부",
    },
  ];
}

export function createDefaultCalendarEvents(): CalendarEvent[] {
  return [
    {
      id: "cal-1",
      schoolId: SCHOOL_ID,
      date: "2026-12-28",
      endDate: "2026-12-31",
      timeOrPeriod: "1~4교시",
      deptName: "교무기획부",
      title: "2026학년도 2학기 기말고사 (전 학년)",
      audience: "전교생",
      place: "각 학반 및 선택과목 이동시험실",
      source: "MANUAL",
      authorName: "김도현",
      createdAt: "2026-12-01T09:00:00+09:00",
    },
    {
      id: "cal-2",
      schoolId: SCHOOL_ID,
      date: "2026-12-25",
      timeOrPeriod: "종일",
      deptName: "학사일정",
      title: "기독탄신일 (공휴일)",
      audience: "전체",
      place: "-",
      source: "MANUAL",
      authorName: "김도현",
      createdAt: "2026-12-01T09:00:00+09:00",
    },
  ];
}
