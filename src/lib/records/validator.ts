import type { RecordAreaType, RecordProgressItem, StaffUser } from "@/types/domain";

export const NEIS_BYTE_LIMITS: Record<RecordAreaType, number> = {
  교과세특: 1500,
  자율활동: 1500,
  동아리활동: 1500,
  진로활동: 2100,
  행동특성: 1500,
  개인별세특: 1500,
};

export interface NeisByteStats {
  bytes: number;
  chars: number;
  charsNoSpace: number;
  lines: number;
}

export function calculateNeisBytes(text: string): NeisByteStats {
  if (!text) return { bytes: 0, chars: 0, charsNoSpace: 0, lines: 0 };

  let bytes = 0;
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "\r") {
      if (text[i + 1] === "\n") i += 1;
      bytes += 2;
      i += 1;
      continue;
    }
    if (ch === "\n") {
      bytes += 2;
      i += 1;
      continue;
    }
    const code = text.codePointAt(i) ?? 0;
    if (code > 0xffff) i += 2;
    else i += 1;

    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else bytes += 3;
  }

  return {
    bytes,
    chars: text.length,
    charsNoSpace: text.replace(/\s+/g, "").length,
    lines: text.split(/\r\n|\r|\n/).length,
  };
}

export type ValidationSeverity = "PROHIBITED" | "CAUTION";

export interface RecordValidationIssue {
  severity: ValidationSeverity;
  category: string;
  match: string;
  index: number;
  message: string;
  suggestion: string;
}

const RULES: Array<{
  severity: ValidationSeverity;
  category: string;
  pattern: RegExp;
  message: string;
  suggestion: string;
}> = [
  {
    severity: "PROHIBITED",
    category: "공인어학시험",
    pattern: /(TOEIC|TOEFL|TEPS|IELTS|HSK|JLPT|OPIC|토익|토플|텝스|아이엘츠|오픽)/gi,
    message: "공인어학시험 명칭·점수는 기재할 수 없습니다.",
    suggestion: "어학 시험명 대신 교내 교과·동아리 활동에서의 의사소통 역량으로 기술하세요.",
  },
  {
    severity: "PROHIBITED",
    category: "교외수상·특허",
    pattern: /(올림피아드|경시대회|KMO|KOI|특허|출원|실용신안|교외\s*수상|표창장)/gi,
    message: "교외 수상 실적 및 특허·출원 사항은 기재 금지 항목입니다.",
    suggestion: "수상·특허 사실 대신 수업 중 탐구 과정과 문제 해결 과정을 중심으로 작성하세요.",
  },
  {
    severity: "PROHIBITED",
    category: "논문·도서출간·해외연수",
    pattern: /(학회지|논문\s*게재|ISBN|출간|저서|어학연수|해외연수|교환학생)/gi,
    message: "학회지 투고, 논문 등재, 도서 출간, 어학연수·해외활동은 기재 금지 항목입니다.",
    suggestion: "교내 수업·탐구 보고서 작성 활동으로 표현을 대체하거나 삭제하세요.",
  },
  {
    severity: "PROHIBITED",
    category: "특정대학·사교육·상호명",
    pattern:
      /(서울대|연세대|고려대|카이스트|KAIST|포스텍|POSTECH|의대|치대|한의대|약대|학원|과외|사교육|삼성전자|네이버|카카오)/gi,
    message: "특정 대학명·기관명·상호명 및 사교육 유발 표현은 기재할 수 없습니다.",
    suggestion: "'대학', '연구기관', '정보기술 기업', '관련 분야' 등 일반 명사로 순화하세요.",
  },
  {
    severity: "PROHIBITED",
    category: "부모·가족 지위 암시",
    pattern: /(아버지|어머니|부모님|부친|모친|변호사|의사|교수|CEO|대표이사|판사|검사)/g,
    message: "부모(친인척)의 직업·사회경제적 지위를 암시하는 표현은 기재 금지입니다.",
    suggestion: "가족 배경과 무관하게 학생 본인의 교내 활동·태도만 서술하세요.",
  },
  {
    severity: "CAUTION",
    category: "문체·1인칭·경어체",
    pattern: /(나는|저는|습니다|했습니다|해요|입니다)/g,
    message: "학생부 서술은 명사형 종결(~함., ~임., ~됨.)의 객관적 관찰 기록을 권장합니다.",
    suggestion: "문장 끝을 '~함.', '~보임.', '~성장함.' 등 간결한 평어/명사형으로 바꾸세요.",
  },
  {
    severity: "CAUTION",
    category: "연속 공백",
    pattern: / {2,}/g,
    message: "불필요한 연속 공백이 포함되어 바이트가 낭비될 수 있습니다.",
    suggestion: "연속 공백을 단일 공백으로 정리하세요.",
  },
];

export interface RecordValidationResult {
  area: RecordAreaType;
  limitBytes: number;
  stats: NeisByteStats;
  isOverLimit: boolean;
  prohibitedCount: number;
  cautionCount: number;
  issues: RecordValidationIssue[];
}

export function validateRecordText(text: string, area: RecordAreaType): RecordValidationResult {
  const limitBytes = NEIS_BYTE_LIMITS[area] ?? 1500;
  const stats = calculateNeisBytes(text);
  const issues: RecordValidationIssue[] = [];

  for (const rule of RULES) {
    rule.pattern.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = rule.pattern.exec(text)) !== null) {
      issues.push({
        severity: rule.severity,
        category: rule.category,
        match: m[0],
        index: m.index,
        message: rule.message,
        suggestion: rule.suggestion,
      });
      if (issues.length >= 100) break;
    }
  }

  issues.sort((a, b) => a.index - b.index);

  return {
    area,
    limitBytes,
    stats,
    isOverLimit: stats.bytes > limitBytes,
    prohibitedCount: issues.filter((i) => i.severity === "PROHIBITED").length,
    cautionCount: issues.filter((i) => i.severity === "CAUTION").length,
    issues,
  };
}

export function autoAssignCrossCheckers(
  items: RecordProgressItem[],
  users: StaffUser[],
  orgUnits: { id: string; type: string; name: string }[]
): { updatedCount: number; reviewerLoad: Record<string, number> } {
  const teachers = users.filter((u) => u.isActive && u.role !== "STAFF");
  const load = new Map<string, number>();
  const deptByTeacher = new Map<string, string>();

  for (const t of teachers) {
    load.set(t.id, 0);
    const subjName = t.orgUnitIds
      .map((id) => orgUnits.find((o) => o.id === id && o.type === "SUBJECT")?.name)
      .find(Boolean);
    deptByTeacher.set(t.id, subjName ?? "");
  }

  // 기존 확정 배정분 반영
  for (const it of items) {
    if (it.status === "APPROVED") {
      if (it.reviewer1Id && load.has(it.reviewer1Id)) {
        load.set(it.reviewer1Id, (load.get(it.reviewer1Id) ?? 0) + 1);
      }
      if (it.reviewer2Id && load.has(it.reviewer2Id)) {
        load.set(it.reviewer2Id, (load.get(it.reviewer2Id) ?? 0) + 1);
      }
    }
  }

  let updatedCount = 0;

  for (const item of items) {
    if (item.status === "APPROVED") continue;
    const pool = teachers.filter((t) => t.id !== item.authorId);
    if (pool.length === 0) continue;

    // 1차: 동교과 우선 + 낮은 배정 부하
    const sorted1 = pool.slice().sort((a, b) => {
      const aSame = deptByTeacher.get(a.id) === item.subjectDept && item.subjectDept ? 0 : 1;
      const bSame = deptByTeacher.get(b.id) === item.subjectDept && item.subjectDept ? 0 : 1;
      if (aSame !== bSame) return aSame - bSame;
      return (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0);
    });
    const rev1 = sorted1[0];

    // 2차: 타교과/관리자 우선 + 1차 점검자 제외 + 낮은 부하
    const pool2 = pool.filter((t) => t.id !== rev1.id);
    let rev2 = rev1;
    if (pool2.length > 0) {
      const sorted2 = pool2.slice().sort((a, b) => {
        const aMgr = a.role === "ADMIN" || a.role === "MANAGER" ? 0 : 1;
        const bMgr = b.role === "ADMIN" || b.role === "MANAGER" ? 0 : 1;
        const aDiff = deptByTeacher.get(a.id) !== item.subjectDept ? 0 : 1;
        const bDiff = deptByTeacher.get(b.id) !== item.subjectDept ? 0 : 1;
        const scoreA = (load.get(a.id) ?? 0) * 2 + aMgr + aDiff;
        const scoreB = (load.get(b.id) ?? 0) * 2 + bMgr + bDiff;
        return scoreA - scoreB;
      });
      rev2 = sorted2[0];
    }

    item.reviewer1Id = rev1.id;
    item.reviewer1Name = rev1.name;
    item.reviewer2Id = rev2.id;
    item.reviewer2Name = rev2.name;
    item.updatedAt = new Date().toISOString();

    load.set(rev1.id, (load.get(rev1.id) ?? 0) + 1);
    if (rev2.id !== rev1.id) {
      load.set(rev2.id, (load.get(rev2.id) ?? 0) + 1);
    }
    updatedCount += 1;
  }

  const reviewerLoad: Record<string, number> = {};
  for (const t of teachers) {
    reviewerLoad[t.name] = load.get(t.id) ?? 0;
  }

  return { updatedCount, reviewerLoad };
}
