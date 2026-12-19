"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  CheckCircle,
  Copy,
  DownloadSimple,
  FileArchive,
  FileDoc,
  FileXls,
  Paperclip,
  Plus,
  Printer,
  Trash,
  Warning,
  XCircle,
} from "@phosphor-icons/react";
import {
  FormatTag,
  SubmissionStatusBadge,
  VisibilityBadge,
} from "@/components/ui/StatusBadge";
import type {
  AnswerValue,
  Collection,
  CollectionField,
  StaffUser,
  Submission,
  SubmissionStatus,
} from "@/types/domain";

interface TargetStatusRow {
  targetId: string;
  label: string;
  subLabel?: string;
  status: SubmissionStatus;
  submittedByName?: string;
  submittedAt?: string;
  fileCount: number;
  canSubmit: boolean;
  isAssignedToMe: boolean;
}

interface ScheduleConflict {
  date: string;
  grade: string;
  items: { subject: string; area: string; dept: string }[];
}

interface WorkspacePayload {
  collection: Collection;
  submissions: Submission[];
  targetStatuses: TargetStatusRow[];
  permissions: {
    canViewAll: boolean;
    canManage: boolean;
  };
  reminderText: string;
  missingLabels: string[];
  scheduleConflicts: ScheduleConflict[];
}

export function CollectionWorkspace({
  collectionId,
  currentUser,
}: {
  collectionId: string;
  currentUser: StaffUser;
}) {
  const [data, setData] = useState<WorkspacePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"respond" | "status" | "merged">("respond");

  // Response editor state
  const [activeTargetId, setActiveTargetId] = useState<string>("");
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});
  const [pendingFiles, setPendingFiles] = useState<Record<string, File[]>>({});
  const [removedFileIds, setRemovedFileIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string>("");

  // Status / Review state
  const [filterMissingOnly, setFilterMissingOnly] = useState(false);
  const [copiedReminder, setCopiedReminder] = useState(false);
  const [reviewComments, setReviewComments] = useState<Record<string, string>>({});
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/collections/${collectionId}`);
      if (!res.ok) return;
      const json = (await res.json()) as WorkspacePayload;
      setData(json);

      // Default tab & target selection
      const assigned = json.targetStatuses.filter((t) => t.isAssignedToMe);
      const submittable = json.targetStatuses.filter((t) => t.canSubmit);
      const preferredTarget = assigned[0] ?? submittable[0];
      if (preferredTarget) {
        setActiveTargetId((prev) => prev || preferredTarget.targetId);
      } else if (json.permissions.canViewAll) {
        setTab("status");
      }
    } finally {
      setLoading(false);
    }
  }, [collectionId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  // Sync form state whenever activeTargetId or loaded submissions change
  useEffect(() => {
    if (!data || !activeTargetId) return;
    const existing = data.submissions.find((s) => s.targetId === activeTargetId);
    if (existing) {
      setAnswers(JSON.parse(JSON.stringify(existing.answers)));
    } else {
      const initial: Record<string, AnswerValue> = {};
      for (const f of data.collection.fields) {
        if (f.fieldType === "TABLE") {
          const blankRow: Record<string, string | number | boolean> = {};
          for (const col of f.columns ?? []) {
            blankRow[col.key] = col.type === "SELECT" && col.options?.[0] ? col.options[0] : "";
          }
          initial[f.fieldKey] = [blankRow];
        } else if (f.fieldType === "CHECKBOX") {
          initial[f.fieldKey] = false;
        } else if (f.fieldType === "SELECT" && f.options?.[0]) {
          initial[f.fieldKey] = f.options[0];
        } else {
          initial[f.fieldKey] = "";
        }
      }
      setAnswers(initial);
    }
    setPendingFiles({});
    setRemovedFileIds([]);
  }, [data, activeTargetId]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 3200);
  }

  async function handleSaveSubmission(status: "DRAFT" | "SUBMITTED") {
    if (!data || !activeTargetId) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("targetId", activeTargetId);
      fd.append("status", status);
      fd.append("answers", JSON.stringify(answers));
      fd.append("removedFileIds", JSON.stringify(removedFileIds));

      for (const [fieldKey, files] of Object.entries(pendingFiles)) {
        for (const file of files) {
          fd.append(`file:${fieldKey}`, file);
        }
      }

      const res = await fetch(`/api/collections/${collectionId}/submit`, {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error ?? "저장에 실패했습니다.");
        return;
      }
      showToast(status === "DRAFT" ? "임시저장되었습니다." : "응답이 정상 제출되었습니다.");
      await loadWorkspace();
    } finally {
      setSaving(false);
    }
  }

  async function handleReview(submissionId: string, action: "APPROVE" | "REJECT") {
    setReviewingId(submissionId);
    try {
      const comment = reviewComments[submissionId] ?? "";
      const res = await fetch(`/api/collections/${collectionId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submissionId, action, comment }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error ?? "검수 처리에 실패했습니다.");
        return;
      }
      showToast(action === "APPROVE" ? "승인 완료 처리되었습니다." : "반려(수정 요청) 처리되었습니다.");
      setReviewComments((prev) => ({ ...prev, [submissionId]: "" }));
      await loadWorkspace();
    } finally {
      setReviewingId(null);
    }
  }

  async function handleToggleStatus() {
    if (!data) return;
    const nextStatus = data.collection.status === "OPEN" ? "CLOSED" : "OPEN";
    const res = await fetch(`/api/collections/${collectionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      showToast(nextStatus === "CLOSED" ? "취합을 마감했습니다." : "취합을 다시 열었습니다.");
      await loadWorkspace();
    }
  }

  async function handleCopyReminder() {
    if (!data) return;
    await navigator.clipboard.writeText(data.reminderText);
    setCopiedReminder(true);
    showToast("메신저/카톡용 미제출 안내 문구를 복사했습니다.");
    setTimeout(() => setCopiedReminder(false), 2000);
  }

  if (loading || !data) {
    return (
      <div className="py-20 text-center text-[14px] text-[#787774]">
        취합 데이터를 불러오는 중입니다...
      </div>
    );
  }

  const { collection, submissions, targetStatuses, permissions, scheduleConflicts } = data;
  const subByTarget = new Map(submissions.map((s) => [s.targetId, s]));
  const totalTargets = targetStatuses.length;
  const submittedCount = targetStatuses.filter(
    (t) => t.status === "SUBMITTED" || t.status === "APPROVED" || t.status === "REJECTED"
  ).length;
  const approvedCount = targetStatuses.filter((t) => t.status === "APPROVED").length;
  const completionRate = totalTargets > 0 ? Math.round((submittedCount / totalTargets) * 100) : 0;

  const mySubmittableTargets = targetStatuses.filter((t) => t.canSubmit);
  const currentSubmission = submissions.find((s) => s.targetId === activeTargetId);
  const hasFileField = collection.fields.some((f) => f.fieldType === "FILE");

  const filteredStatuses = filterMissingOnly
    ? targetStatuses.filter(
        (t) => t.status === "NOT_STARTED" || t.status === "DRAFT" || t.status === "REJECTED"
      )
    : targetStatuses;

  function renderFieldInput(field: CollectionField) {
    const val = answers[field.fieldKey];

    if (field.fieldType === "TEXT" || field.fieldType === "DATE" || field.fieldType === "NUMBER") {
      return (
        <input
          type={field.fieldType === "DATE" ? "date" : field.fieldType === "NUMBER" ? "number" : "text"}
          value={String(val ?? "")}
          onChange={(e) =>
            setAnswers({
              ...answers,
              [field.fieldKey]: field.fieldType === "NUMBER" ? Number(e.target.value) : e.target.value,
            })
          }
          className="field-input"
        />
      );
    }

    if (field.fieldType === "TEXTAREA") {
      return (
        <textarea
          rows={3}
          value={String(val ?? "")}
          onChange={(e) => setAnswers({ ...answers, [field.fieldKey]: e.target.value })}
          className="field-input"
        />
      );
    }

    if (field.fieldType === "SELECT") {
      return (
        <select
          value={String(val ?? "")}
          onChange={(e) => setAnswers({ ...answers, [field.fieldKey]: e.target.value })}
          className="field-input"
        >
          <option value="">선택하세요</option>
          {(field.options ?? []).map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      );
    }

    if (field.fieldType === "CHECKBOX") {
      return (
        <label className="inline-flex items-center gap-2.5 text-[13.5px] text-[#111111] cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(val)}
            onChange={(e) => setAnswers({ ...answers, [field.fieldKey]: e.target.checked })}
          />
          <span>확인했습니다.</span>
        </label>
      );
    }

    if (field.fieldType === "TABLE") {
      const cols = field.columns ?? [];
      const rows = Array.isArray(val) ? (val as Record<string, string | number | boolean>[]) : [];
      const isBudget =
        cols.some((c) => c.key === "qty") && cols.some((c) => c.key === "unit_price");

      const addRow = () => {
        const blank: Record<string, string | number | boolean> = {};
        for (const c of cols) {
          blank[c.key] = c.type === "SELECT" && c.options?.[0] ? c.options[0] : "";
        }
        setAnswers({ ...answers, [field.fieldKey]: [...rows, blank] });
      };

      const duplicateRow = (idx: number) => {
        const clone = { ...rows[idx] };
        const next = [...rows];
        next.splice(idx + 1, 0, clone);
        setAnswers({ ...answers, [field.fieldKey]: next });
      };

      const removeRow = (idx: number) => {
        const next = rows.filter((_, i) => i !== idx);
        setAnswers({ ...answers, [field.fieldKey]: next });
      };

      const updateCell = (rowIdx: number, colKey: string, nextVal: string | number) => {
        const next = rows.map((r, i) => (i === rowIdx ? { ...r, [colKey]: nextVal } : r));
        setAnswers({ ...answers, [field.fieldKey]: next });
      };

      const budgetSum = isBudget
        ? rows.reduce((acc, r) => acc + Number(r.qty ?? 0) * Number(r.unit_price ?? 0), 0)
        : 0;

      return (
        <div className="space-y-2.5">
          <div className="overflow-x-auto border border-[#EAEAEA] rounded-lg bg-white">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="bg-[#F7F6F3] border-b border-[#EAEAEA] text-left">
                  <th className="px-2.5 py-2 font-mono-meta text-[11px] text-[#787774] w-9">#</th>
                  {cols.map((col) => (
                    <th key={col.key} className="px-2.5 py-2 font-medium text-[#2F3437] min-w-[110px]">
                      {col.label}
                      {col.required && <span className="text-[#9F2F2D] ml-0.5">*</span>}
                    </th>
                  ))}
                  {isBudget && (
                    <th className="px-2.5 py-2 font-medium text-[#2F3437] text-right min-w-[100px]">
                      산출액
                    </th>
                  )}
                  <th className="px-2 py-2 w-16 text-center text-[11px] text-[#787774]">행</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {rows.map((row, rIdx) => {
                  const rowSum = isBudget
                    ? Number(row.qty ?? 0) * Number(row.unit_price ?? 0)
                    : 0;
                  return (
                    <tr key={rIdx} className="hover:bg-[#FBFBFA]">
                      <td className="px-2.5 py-1.5 font-mono-meta text-[11px] text-[#787774]">
                        {rIdx + 1}
                      </td>
                      {cols.map((col) => (
                        <td key={col.key} className="px-1.5 py-1.5">
                          {col.type === "SELECT" ? (
                            <select
                              value={String(row[col.key] ?? "")}
                              onChange={(e) => updateCell(rIdx, col.key, e.target.value)}
                              className="w-full px-2 py-1.5 text-[13px] border border-[#EAEAEA] rounded bg-white"
                            >
                              {(col.options ?? []).map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type={
                                col.type === "DATE"
                                  ? "date"
                                  : col.type === "NUMBER"
                                  ? "number"
                                  : "text"
                              }
                              value={String(row[col.key] ?? "")}
                              placeholder={col.placeholder}
                              onChange={(e) =>
                                updateCell(
                                  rIdx,
                                  col.key,
                                  col.type === "NUMBER" ? Number(e.target.value) : e.target.value
                                )
                              }
                              className="w-full px-2 py-1.5 text-[13px] border border-[#EAEAEA] rounded bg-white focus:border-[#111111] outline-none"
                            />
                          )}
                        </td>
                      ))}
                      {isBudget && (
                        <td className="px-2.5 py-1.5 text-right font-mono-meta text-[12px] text-[#111111]">
                          {rowSum.toLocaleString("ko-KR")}원
                        </td>
                      )}
                      <td className="px-1.5 py-1.5 text-center">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => duplicateRow(rIdx)}
                            title="행 복사"
                            className="p-1 text-[#787774] hover:text-[#111111]"
                          >
                            <Copy size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeRow(rIdx)}
                            title="행 삭제"
                            className="p-1 text-[#787774] hover:text-[#9F2F2D]"
                          >
                            <Trash size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={addRow}
              className="btn-secondary px-3 py-1.5 text-[12.5px] inline-flex items-center gap-1.5"
            >
              <Plus size={14} weight="bold" />
              <span>행 추가</span>
            </button>
            {isBudget && (
              <div className="font-mono-meta text-[13px] font-semibold text-[#111111]">
                신청 합계: {budgetSum.toLocaleString("ko-KR")}원
              </div>
            )}
          </div>
        </div>
      );
    }

    if (field.fieldType === "FILE") {
      const existingFiles = (currentSubmission?.files ?? []).filter(
        (f) => f.fieldKey === field.fieldKey && !removedFileIds.includes(f.id)
      );
      const queued = pendingFiles[field.fieldKey] ?? [];

      return (
        <div className="space-y-2.5">
          <label className="flex flex-col items-center justify-center p-5 border border-dashed border-[#D7D6D1] rounded-lg bg-[#FBFBFA] hover:bg-[#F7F6F3] cursor-pointer transition-colors">
            <Paperclip size={20} weight="bold" className="text-[#5C5B58] mb-1.5" />
            <span className="text-[13px] font-medium text-[#111111]">
              증빙 파일 선택 (PDF, 이미지, HWPX, 엑셀)
            </span>
            <span className="text-[11.5px] text-[#787774] mt-0.5">
              담당자 일괄 ZIP 다운로드 시 [부서]_[성명]_[항목명] 규칙으로 자동 정리됩니다.
            </span>
            <input
              type="file"
              multiple
              accept={field.accept?.join(",")}
              className="hidden"
              onChange={(e) => {
                const selected = Array.from(e.target.files ?? []);
                if (selected.length === 0) return;
                setPendingFiles((prev) => ({
                  ...prev,
                  [field.fieldKey]: [...(prev[field.fieldKey] ?? []), ...selected],
                }));
              }}
            />
          </label>

          {existingFiles.length > 0 && (
            <div className="space-y-1.5">
              {existingFiles.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between px-3 py-2 rounded border border-[#EAEAEA] bg-white text-[12.5px]"
                >
                  <a
                    href={`/api/files/${f.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#1F6C9F] hover:underline truncate"
                  >
                    {f.originalName} ({Math.max(1, Math.round(f.sizeBytes / 1024))} KB)
                  </a>
                  <button
                    type="button"
                    onClick={() => setRemovedFileIds((prev) => [...prev, f.id])}
                    className="text-[#787774] hover:text-[#9F2F2D] ml-2"
                  >
                    <Trash size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {queued.length > 0 && (
            <div className="space-y-1.5">
              {queued.map((f, idx) => (
                <div
                  key={`${f.name}-${idx}`}
                  className="flex items-center justify-between px-3 py-2 rounded border border-[#EAEAEA] bg-[#EDF3EC] text-[12.5px] text-[#346538]"
                >
                  <span className="truncate">
                    [업로드 대기] {f.name} ({Math.max(1, Math.round(f.size / 1024))} KB)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingFiles((prev) => ({
                        ...prev,
                        [field.fieldKey]: (prev[field.fieldKey] ?? []).filter((_, i) => i !== idx),
                      }))
                    }
                    className="hover:text-[#9F2F2D] ml-2"
                  >
                    <Trash size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    return null;
  }

  return (
    <div className="space-y-6">
      {/* Top Back + Toast */}
      <div className="no-print flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-[13px] text-[#787774] hover:text-[#111111]"
        >
          <ArrowLeft size={15} weight="bold" />
          <span>내 할 일 · 전체 취합으로 돌아가기</span>
        </Link>

        {toast && (
          <div className="text-[12.5px] px-3 py-1.5 rounded-md bg-[#111111] text-white">
            {toast}
          </div>
        )}
      </div>

      {/* Collection Header */}
      <header className="flat-card p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="font-mono-meta text-[11px] px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: collection.status === "OPEN" ? "#EDF3EC" : "#F2F1EE",
                  color: collection.status === "OPEN" ? "#346538" : "#5C5B58",
                }}
              >
                {collection.status === "OPEN" ? "진행중" : "마감됨"}
              </span>
              <VisibilityBadge scope={collection.visibility} />
              <span className="text-[12px] text-[#787774]">
                {collection.responseMode === "UNIT_REPRESENTATIVE"
                  ? "조직 대표 1건 제출"
                  : "개인별 1건 제출"}
              </span>
              {collection.requireReview && (
                <span className="text-[11.5px] px-2 py-0.5 rounded-full bg-[#E1F3FE] text-[#1F6C9F]">
                  검수(승인/반려) 적용
                </span>
              )}
            </div>

            <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#111111]">
              {collection.title}
            </h1>
            {collection.description && (
              <p className="text-[13.5px] text-[#5C5B58] leading-relaxed">
                {collection.description}
              </p>
            )}
            <div className="text-[12px] font-mono-meta text-[#787774]">
              주관: {collection.creatorName} · 마감: {collection.dueAt.slice(0, 16).replace("T", " ")} · 제출률: {submittedCount}/{totalTargets} ({completionRate}%)
              {collection.requireReview && ` · 승인 ${approvedCount}건`}
            </div>
          </div>

          {/* Export & Management Action Bar */}
          {permissions.canViewAll && (
            <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
              <a
                href={`/api/export/xlsx/${collection.id}`}
                className="btn-secondary px-3 py-1.5 text-[12.5px] inline-flex items-center gap-1.5"
              >
                <FileXls size={15} weight="bold" className="text-[#346538]" />
                <span>엑셀 합본</span>
              </a>
              {collection.supportsHwpx && (
                <a
                  href={`/api/export/hwpx/${collection.id}`}
                  className="btn-primary px-3 py-1.5 text-[12.5px] inline-flex items-center gap-1.5"
                >
                  <FileDoc size={15} weight="bold" />
                  <span>한글(.hwpx) 합본</span>
                </a>
              )}
              {hasFileField && (
                <a
                  href={`/api/export/zip/${collection.id}`}
                  className="btn-secondary px-3 py-1.5 text-[12.5px] inline-flex items-center gap-1.5"
                >
                  <FileArchive size={15} weight="bold" className="text-[#956400]" />
                  <span>증빙 ZIP</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-secondary px-3 py-1.5 text-[12.5px] inline-flex items-center gap-1.5"
              >
                <Printer size={15} weight="bold" />
                <span>인쇄/PDF</span>
              </button>
              {permissions.canManage && (
                <button
                  type="button"
                  onClick={handleToggleStatus}
                  className="btn-secondary px-3 py-1.5 text-[12.5px]"
                >
                  {collection.status === "OPEN" ? "취합 마감" : "다시 열기"}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 w-full rounded-full bg-[#EFECE6] overflow-hidden">
          <div className="h-full bg-[#111111] transition-all" style={{ width: `${completionRate}%` }} />
        </div>
      </header>

      {/* Performance Assessment Schedule Conflict Banner (when applicable) */}
      {scheduleConflicts.length > 0 && (
        <section className="flat-card p-5 space-y-3 border-[#F0C8C8] bg-[#FFFDFD]">
          <div className="flex items-center gap-2 text-[#9F2F2D] font-semibold text-[14px]">
            <Warning size={18} weight="fill" />
            <span>수행평가 동일 일자·학년 집중(충돌) 자동 감지 ({scheduleConflicts.length}건)</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {scheduleConflicts.map((c) => (
              <div
                key={`${c.date}-${c.grade}`}
                className="p-3 rounded-md border border-[#EAEAEA] bg-white space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-meta text-[12.5px] font-semibold text-[#111111]">
                    {c.date} · {c.grade}
                  </span>
                  <span
                    className="font-mono-meta text-[11px] px-2 py-0.5 rounded-full"
                    style={{
                      backgroundColor: c.items.length >= 3 ? "#FDEBEC" : "#FBF3DB",
                      color: c.items.length >= 3 ? "#9F2F2D" : "#956400",
                    }}
                  >
                    {c.items.length}과목 집중
                  </span>
                </div>
                <div className="text-[12.5px] text-[#5C5B58]">
                  {c.items.map((i) => `${i.subject}(${i.area})`).join(" / ")}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Workspace Tabs */}
      <div className="no-print flex items-center gap-1 border-b border-[#EAEAEA]">
        <button
          type="button"
          onClick={() => setTab("respond")}
          className={`px-4 py-2.5 text-[13.5px] border-b-2 transition-colors ${
            tab === "respond"
              ? "border-[#111111] text-[#111111] font-semibold"
              : "border-transparent text-[#787774] hover:text-[#111111]"
          }`}
        >
          내 응답 작성 · 제출
        </button>
        <button
          type="button"
          onClick={() => setTab("status")}
          className={`px-4 py-2.5 text-[13.5px] border-b-2 transition-colors ${
            tab === "status"
              ? "border-[#111111] text-[#111111] font-semibold"
              : "border-transparent text-[#787774] hover:text-[#111111]"
          }`}
        >
          제출 현황 · 검수 · 독촉 ({submittedCount}/{totalTargets})
        </button>
        {permissions.canViewAll && (
          <button
            type="button"
            onClick={() => setTab("merged")}
            className={`px-4 py-2.5 text-[13.5px] border-b-2 transition-colors ${
              tab === "merged"
                ? "border-[#111111] text-[#111111] font-semibold"
                : "border-transparent text-[#787774] hover:text-[#111111]"
            }`}
          >
            합본 결과 미리보기
          </button>
        )}
      </div>

      {/* TAB 1: Respond */}
      {tab === "respond" && (
        <section className="flat-card p-6 space-y-6">
          {mySubmittableTargets.length === 0 ? (
            <div className="py-10 text-center text-[13.5px] text-[#787774]">
              {currentUser.name} 선생님은 이 취합 요청의 제출 대상자가 아닙니다.
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EAEAEA]">
                <div className="flex items-center gap-3">
                  <label className="text-[12.5px] font-medium text-[#5C5B58]">제출 대상:</label>
                  <select
                    value={activeTargetId}
                    onChange={(e) => setActiveTargetId(e.target.value)}
                    className="field-input w-auto min-w-[200px]"
                  >
                    {mySubmittableTargets.map((t) => (
                      <option key={t.targetId} value={t.targetId}>
                        {t.label} ({t.subLabel ?? "대상"})
                      </option>
                    ))}
                  </select>
                </div>

                {currentSubmission && (
                  <div className="flex items-center gap-2 text-[12px] text-[#787774]">
                    <SubmissionStatusBadge status={currentSubmission.status} />
                    {currentSubmission.submittedByName && (
                      <span>최종 작성: {currentSubmission.submittedByName}</span>
                    )}
                  </div>
                )}
              </div>

              {currentSubmission?.status === "REJECTED" && currentSubmission.reviews[0] && (
                <div
                  className="p-4 rounded-lg space-y-1"
                  style={{ backgroundColor: "#FDEBEC", color: "#9F2F2D" }}
                >
                  <div className="text-[13px] font-semibold">
                    담당자({currentSubmission.reviews[0].reviewerName}) 반려 — 수정 후 재제출해 주세요
                  </div>
                  <div className="text-[13px]">{currentSubmission.reviews[0].comment}</div>
                </div>
              )}

              <div className="space-y-6">
                {collection.fields
                  .slice()
                  .sort((a, b) => a.sortOrder - b.sortOrder)
                  .map((field) => (
                    <div key={field.id} className="space-y-1.5">
                      <label className="block text-[13.5px] font-semibold text-[#111111]">
                        {field.label}
                        {field.required && <span className="text-[#9F2F2D] ml-1">*</span>}
                      </label>
                      {field.description && (
                        <p className="text-[12px] text-[#787774]">{field.description}</p>
                      )}
                      {renderFieldInput(field)}
                    </div>
                  ))}
              </div>

              <div className="pt-5 border-t border-[#EAEAEA] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveSubmission("DRAFT")}
                  className="btn-secondary px-4 py-2 text-[13px]"
                >
                  임시저장
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveSubmission("SUBMITTED")}
                  className="btn-primary px-5 py-2 text-[13px]"
                >
                  {saving ? "제출 중..." : currentSubmission ? "수정 제출하기" : "제출 완료"}
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {/* TAB 2: Status, Review & Reminder */}
      {tab === "status" && (
        <section className="space-y-4">
          {/* Messenger Reminder Generator Card */}
          <div className="no-print flat-card p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-[14px] font-semibold text-[#111111]">
                  메신저·카톡 미제출 독촉 문구 자동 생성
                </h2>
                <p className="text-[12px] text-[#787774]">
                  현재 미제출 {data.missingLabels.length}건이 자동 반영되었습니다. 쿨메신저·학교 밴드·단톡방에 그대로 붙여넣으세요.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyReminder}
                className="btn-primary px-3.5 py-1.5 text-[12.5px] inline-flex items-center gap-1.5 shrink-0"
              >
                {copiedReminder ? <Check size={14} weight="bold" /> : <Copy size={14} weight="bold" />}
                <span>{copiedReminder ? "복사됨" : "독촉 문구 복사"}</span>
              </button>
            </div>
            <pre className="text-[12px] font-mono-meta whitespace-pre-wrap bg-[#F7F6F3] border border-[#EAEAEA] rounded-md p-3 text-[#2F3437]">
              {data.reminderText}
            </pre>
          </div>

          {/* Filter Bar */}
          <div className="no-print flex items-center justify-between">
            <div className="text-[13.5px] font-semibold text-[#111111]">
              대상자별 제출 및 검수 현황
            </div>
            <label className="inline-flex items-center gap-2 text-[12.5px] text-[#5C5B58] cursor-pointer">
              <input
                type="checkbox"
                checked={filterMissingOnly}
                onChange={(e) => setFilterMissingOnly(e.target.checked)}
              />
              <span>미제출·반려 대상만 보기 ({data.missingLabels.length}건)</span>
            </label>
          </div>

          {/* Status Table & Inline Review */}
          <div className="flat-card divide-y divide-[#EAEAEA]">
            {filteredStatuses.map((row) => {
              const sub = subByTarget.get(row.targetId);
              return (
                <div key={row.targetId} className="p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <SubmissionStatusBadge status={row.status} />
                      <div>
                        <span className="text-[14px] font-semibold text-[#111111]">{row.label}</span>
                        {row.subLabel && (
                          <span className="text-[12px] text-[#787774] ml-2">{row.subLabel}</span>
                        )}
                      </div>
                    </div>
                    <div className="text-[12px] font-mono-meta text-[#787774] flex items-center gap-3">
                      {row.submittedByName && <span>제출: {row.submittedByName}</span>}
                      {row.submittedAt && <span>{row.submittedAt.slice(0, 16).replace("T", " ")}</span>}
                      {row.fileCount > 0 && <span>첨부 {row.fileCount}건</span>}
                    </div>
                  </div>

                  {/* Expanded submission preview & review controls for managers */}
                  {sub && permissions.canViewAll && (
                    <div className="pl-2 sm:pl-4 border-l-2 border-[#EAEAEA] space-y-2.5 text-[12.5px]">
                      {collection.fields.map((f) => {
                        if (f.fieldType === "FILE") {
                          const fList = sub.files.filter((x) => x.fieldKey === f.fieldKey);
                          if (fList.length === 0) return null;
                          return (
                            <div key={f.id} className="flex flex-wrap items-center gap-2">
                              <span className="text-[#787774]">{f.label}:</span>
                              {fList.map((file) => (
                                <a
                                  key={file.id}
                                  href={`/api/files/${file.id}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E1F3FE] text-[#1F6C9F] hover:underline"
                                >
                                  <DownloadSimple size={12} weight="bold" />
                                  <span>{file.originalName}</span>
                                </a>
                              ))}
                            </div>
                          );
                        }
                        if (f.fieldType === "TABLE") {
                          const tableRows = sub.answers[f.fieldKey];
                          const count = Array.isArray(tableRows) ? tableRows.length : 0;
                          return (
                            <div key={f.id} className="text-[#5C5B58]">
                              <span className="text-[#787774]">{f.label}:</span>{" "}
                              <span className="font-mono-meta">{count}행 입력됨</span>
                            </div>
                          );
                        }
                        const val = sub.answers[f.fieldKey];
                        if (val === undefined || val === "") return null;
                        return (
                          <div key={f.id} className="text-[#2F3437]">
                            <span className="text-[#787774]">{f.label}:</span>{" "}
                            <span>{typeof val === "boolean" ? (val ? "예" : "아니오") : String(val)}</span>
                          </div>
                        );
                      })}

                      {/* Review History */}
                      {sub.reviews.length > 0 && (
                        <div className="space-y-1 pt-1">
                          {sub.reviews.map((rev) => (
                            <div
                              key={rev.id}
                              className="text-[12px] px-2.5 py-1.5 rounded bg-[#F7F6F3] text-[#5C5B58]"
                            >
                              <span className="font-semibold text-[#111111]">
                                [{rev.action === "APPROVE" ? "승인" : "반려"}] {rev.reviewerName}
                              </span>
                              {rev.comment && <span className="ml-1.5">{rev.comment}</span>}
                              <span className="font-mono-meta text-[11px] text-[#787774] ml-2">
                                {rev.createdAt.slice(0, 16).replace("T", " ")}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Review Actions (creator or admin) */}
                      {permissions.canManage && collection.requireReview && sub.status !== "DRAFT" && (
                        <div className="no-print flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2">
                          <input
                            type="text"
                            value={reviewComments[sub.id] ?? ""}
                            onChange={(e) =>
                              setReviewComments((prev) => ({ ...prev, [sub.id]: e.target.value }))
                            }
                            placeholder="검수 의견 (반려 시 수정 요청 사유 필수)"
                            className="field-input text-[12.5px] py-1.5 flex-1"
                          />
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={reviewingId === sub.id}
                              onClick={() => handleReview(sub.id, "APPROVE")}
                              className="px-3 py-1.5 rounded text-[12px] font-medium inline-flex items-center gap-1"
                              style={{ backgroundColor: "#EDF3EC", color: "#346538" }}
                            >
                              <CheckCircle size={14} weight="bold" />
                              <span>승인</span>
                            </button>
                            <button
                              type="button"
                              disabled={reviewingId === sub.id}
                              onClick={() => handleReview(sub.id, "REJECT")}
                              className="px-3 py-1.5 rounded text-[12px] font-medium inline-flex items-center gap-1"
                              style={{ backgroundColor: "#FDEBEC", color: "#9F2F2D" }}
                            >
                              <XCircle size={14} weight="bold" />
                              <span>반려</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: Merged Print/Review Table */}
      {tab === "merged" && permissions.canViewAll && (
        <section className="space-y-6">
          {collection.fields
            .filter((f) => f.fieldType === "TABLE")
            .map((tableField) => {
              const cols = tableField.columns ?? [];
              const mergedRows: {
                targetLabel: string;
                submittedBy: string;
                row: Record<string, string | number | boolean>;
              }[] = [];

              for (const t of collection.targets) {
                const sub = subByTarget.get(t.id);
                if (!sub || sub.status === "DRAFT") continue;
                const items = sub.answers[tableField.fieldKey];
                if (!Array.isArray(items)) continue;
                for (const item of items) {
                  if (item && typeof item === "object") {
                    mergedRows.push({
                      targetLabel: t.label,
                      submittedBy: sub.submittedByName ?? "-",
                      row: item as Record<string, string | number | boolean>,
                    });
                  }
                }
              }

              return (
                <div key={tableField.id} className="flat-card overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#EAEAEA] flex items-center justify-between bg-[#FBFBFA]">
                    <div className="text-[14px] font-semibold text-[#111111]">
                      {tableField.label} — 통합 합본 ({mergedRows.length}행)
                    </div>
                    <div className="flex items-center gap-1.5">
                      {collection.supportsHwpx && <FormatTag format="HWPX" />}
                      <FormatTag format="XLSX" />
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-[13px] border-collapse">
                      <thead>
                        <tr className="bg-[#F7F6F3] border-b border-[#EAEAEA] text-left">
                          <th className="px-3 py-2 font-medium text-[#2F3437]">제출 대상</th>
                          {cols.map((c) => (
                            <th key={c.key} className="px-3 py-2 font-medium text-[#2F3437]">
                              {c.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EAEAEA]">
                        {mergedRows.length === 0 ? (
                          <tr>
                            <td
                              colSpan={cols.length + 1}
                              className="px-4 py-8 text-center text-[#787774]"
                            >
                              아직 제출된 행 데이터가 없습니다.
                            </td>
                          </tr>
                        ) : (
                          mergedRows.map((entry, idx) => (
                            <tr key={idx} className="hover:bg-[#FBFBFA]">
                              <td className="px-3 py-2 font-medium text-[#111111] whitespace-nowrap">
                                {entry.targetLabel}
                              </td>
                              {cols.map((c) => (
                                <td key={c.key} className="px-3 py-2 text-[#2F3437]">
                                  {String(entry.row[c.key] ?? "-")}
                                </td>
                              ))}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}

          {/* Scalar text summaries (e.g. meeting agendas) */}
          {collection.fields
            .filter((f) => f.fieldType === "TEXTAREA")
            .map((textField) => {
              const entries = collection.targets
                .map((t) => {
                  const sub = subByTarget.get(t.id);
                  const text = sub ? String(sub.answers[textField.fieldKey] ?? "").trim() : "";
                  return text ? { label: t.label, by: sub?.submittedByName ?? "-", text } : null;
                })
                .filter((x): x is NonNullable<typeof x> => Boolean(x));

              return (
                <div key={textField.id} className="flat-card p-5 space-y-3">
                  <h3 className="text-[14px] font-semibold text-[#111111]">{textField.label}</h3>
                  {entries.length === 0 ? (
                    <div className="text-[13px] text-[#787774]">등록된 내용이 없습니다.</div>
                  ) : (
                    <div className="divide-y divide-[#EAEAEA]">
                      {entries.map((e, i) => (
                        <div key={i} className="py-2.5 flex flex-col sm:flex-row gap-2">
                          <div className="sm:w-36 shrink-0 font-medium text-[13px] text-[#111111]">
                            {e.label} <span className="text-[#787774] font-normal">({e.by})</span>
                          </div>
                          <div className="text-[13px] text-[#2F3437] whitespace-pre-wrap">{e.text}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
        </section>
      )}
    </div>
  );
}
