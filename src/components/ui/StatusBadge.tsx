"use client";

import type { SubmissionStatus, VisibilityScope } from "@/types/domain";

export function SubmissionStatusBadge({
  status,
}: {
  status: SubmissionStatus | "NOT_TARGET";
}) {
  const map: Record<string, { label: string; bg: string; color: string }> = {
    NOT_STARTED: { label: "미제출", bg: "#FBF3DB", color: "#956400" },
    DRAFT: { label: "임시저장", bg: "#F2F1EE", color: "#5C5B58" },
    SUBMITTED: { label: "제출완료", bg: "#E1F3FE", color: "#1F6C9F" },
    APPROVED: { label: "승인완료", bg: "#EDF3EC", color: "#346538" },
    REJECTED: { label: "반려·재제출", bg: "#FDEBEC", color: "#9F2F2D" },
    NOT_TARGET: { label: "참고열람", bg: "#F2F1EE", color: "#787774" },
  };
  const cfg = map[status] ?? map.NOT_STARTED;
  return (
    <span
      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium tracking-wide"
      style={{ backgroundColor: cfg.bg, color: cfg.color }}
    >
      {cfg.label}
    </span>
  );
}

export function VisibilityBadge({ scope }: { scope: VisibilityScope }) {
  const map: Record<VisibilityScope, { label: string; bg: string; color: string }> = {
    CREATOR_ONLY: { label: "담당자·관리자 전용", bg: "#FDEBEC", color: "#9F2F2D" },
    MANAGERS: { label: "부장단 공개", bg: "#FBF3DB", color: "#956400" },
    ALL_STAFF: { label: "교직원 전체 공유", bg: "#EDF3EC", color: "#346538" },
  };
  const cfg = map[scope];
  return (
    <span
      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium tracking-wide"
      style={{ backgroundColor: cfg.bg, color: cfg.color }}
    >
      {cfg.label}
    </span>
  );
}

export function FormatTag({ format }: { format: string }) {
  const palette: Record<string, { bg: string; color: string }> = {
    HWPX: { bg: "#E1F3FE", color: "#1F6C9F" },
    XLSX: { bg: "#EDF3EC", color: "#346538" },
    ZIP: { bg: "#FBF3DB", color: "#956400" },
    PRINT: { bg: "#F2F1EE", color: "#5C5B58" },
  };
  const cfg = palette[format] ?? palette.PRINT;
  return (
    <span
      className="font-mono-meta inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider"
      style={{ backgroundColor: cfg.bg, color: cfg.color }}
    >
      {format}
    </span>
  );
}
