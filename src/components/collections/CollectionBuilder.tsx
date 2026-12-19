"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  FileText,
  Plus,
  Table,
  TextAa,
  Trash,
} from "@phosphor-icons/react";
import type {
  CollectionField,
  FieldType,
  OrgUnit,
  OrgUnitType,
  ResponseMode,
  StaffUser,
  StandardTemplate,
  TableColumnSchema,
  VisibilityScope,
} from "@/types/domain";
import type { TargetPreset } from "@/lib/targeting/resolve";

interface Props {
  orgUnits: OrgUnit[];
  users: StaffUser[];
  templates: StandardTemplate[];
  initialTemplate?: StandardTemplate;
}

type DraftField = Omit<CollectionField, "id">;

function defaultDueAt(): string {
  const d = new Date();
  d.setDate(d.getDate() + 4);
  d.setHours(16, 30, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T16:30`;
}

export function CollectionBuilder({
  orgUnits,
  users,
  templates,
  initialTemplate,
}: Props) {
  const router = useRouter();
  const [templateKey, setTemplateKey] = useState<string>(initialTemplate?.key ?? "");
  const [title, setTitle] = useState(initialTemplate?.title ?? "");
  const [description, setDescription] = useState(initialTemplate?.description ?? "");
  const [responseMode, setResponseMode] = useState<ResponseMode>(
    initialTemplate?.responseMode ?? "INDIVIDUAL"
  );
  const [targetUnitType, setTargetUnitType] = useState<OrgUnitType>(
    initialTemplate?.defaultTargetUnitType ?? "DEPT"
  );
  const [targetPreset, setTargetPreset] = useState<TargetPreset>(
    initialTemplate?.defaultTargetPreset ?? "ALL_STAFF"
  );
  const [selectedOrgUnitIds, setSelectedOrgUnitIds] = useState<string[]>([]);
  const [visibility, setVisibility] = useState<VisibilityScope>(
    initialTemplate?.defaultVisibility ?? "CREATOR_ONLY"
  );
  const [requireReview, setRequireReview] = useState<boolean>(
    initialTemplate?.requireReview ?? false
  );
  const [supportsHwpx, setSupportsHwpx] = useState<boolean>(
    initialTemplate?.supportsHwpx ?? false
  );
  const [hwpxProfile, setHwpxProfile] = useState<
    "WEEKLY_PLAN" | "PERFORMANCE_ASSESSMENT" | "GENERIC_REPORT"
  >(initialTemplate?.hwpxProfile ?? "GENERIC_REPORT");
  const [dueAt, setDueAt] = useState(defaultDueAt());
  const [fields, setFields] = useState<DraftField[]>(
    initialTemplate?.fields ?? [
      {
        fieldKey: "summary",
        fieldType: "TEXTAREA",
        label: "응답 내용",
        required: true,
        sortOrder: 1,
      },
    ]
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  function applyTemplate(key: string) {
    setTemplateKey(key);
    if (!key) return;
    const tpl = templates.find((t) => t.key === key);
    if (!tpl) return;
    setTitle(tpl.title);
    setDescription(tpl.description);
    setResponseMode(tpl.responseMode);
    if (tpl.defaultTargetUnitType) setTargetUnitType(tpl.defaultTargetUnitType);
    setTargetPreset(tpl.defaultTargetPreset);
    setVisibility(tpl.defaultVisibility);
    setRequireReview(tpl.requireReview);
    setSupportsHwpx(tpl.supportsHwpx);
    setHwpxProfile(tpl.hwpxProfile ?? "GENERIC_REPORT");
    setFields(tpl.fields.map((f) => ({ ...f })));
  }

  function addField(type: FieldType) {
    const idx = fields.length + 1;
    const base: DraftField = {
      fieldKey: `field_${Date.now().toString(36)}_${idx}`,
      fieldType: type,
      label:
        type === "TABLE"
          ? "표/행 추가 입력 항목"
          : type === "FILE"
          ? "증빙 파일 첨부"
          : type === "SELECT"
          ? "선택 항목"
          : "입력 항목",
      required: false,
      sortOrder: idx,
      ...(type === "SELECT" ? { options: ["항목 1", "항목 2"] } : {}),
      ...(type === "TABLE"
        ? {
            columns: [
              { key: "col_1", label: "항목명", type: "TEXT", required: true },
              { key: "col_2", label: "내용", type: "TEXT" },
              { key: "col_3", label: "비고", type: "TEXT" },
            ],
          }
        : {}),
      ...(type === "FILE" ? { accept: [".pdf", ".hwpx", ".xlsx", ".jpg", ".png"], maxFiles: 3 } : {}),
    };
    setFields([...fields, base]);
  }

  function updateField(index: number, patch: Partial<DraftField>) {
    setFields(fields.map((f, i) => (i === index ? { ...f, ...patch } : f)));
  }

  function removeField(index: number) {
    setFields(fields.filter((_, i) => i !== index));
  }

  function addTableColumn(fieldIndex: number) {
    const target = fields[fieldIndex];
    const cols = target.columns ?? [];
    const nextCol: TableColumnSchema = {
      key: `col_${cols.length + 1}_${Date.now().toString(36).slice(-3)}`,
      label: `열 ${cols.length + 1}`,
      type: "TEXT",
    };
    updateField(fieldIndex, { columns: [...cols, nextCol] });
  }

  function toggleOrgUnit(id: string) {
    setSelectedOrgUnitIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateKey: templateKey || undefined,
          title,
          description,
          responseMode,
          targetUnitType: responseMode === "UNIT_REPRESENTATIVE" ? targetUnitType : undefined,
          targetPreset,
          selectedOrgUnitIds: targetPreset === "CUSTOM" ? selectedOrgUnitIds : undefined,
          visibility,
          requireReview,
          dueAt: `${dueAt}:00+09:00`,
          supportsHwpx,
          hwpxProfile: supportsHwpx ? hwpxProfile : undefined,
          fields: fields.map((f, idx) => ({ ...f, sortOrder: idx + 1 })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "취합 요청 생성에 실패했습니다.");
        return;
      }
      router.push(`/collections/${data.collection.id}`);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  const orgGroups: { type: OrgUnitType; label: string }[] = [
    { type: "DEPT", label: "행정 부서" },
    { type: "GRADE", label: "학년부" },
    { type: "SUBJECT", label: "교과" },
    { type: "CLASS", label: "학급" },
    { type: "ROLE", label: "직책 태그" },
  ];

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <header className="pb-6 border-b border-[#EAEAEA] space-y-2">
        <div className="text-[11px] font-mono-meta uppercase tracking-wider text-[#787774]">
          NEW COLLECTION BUILDER
        </div>
        <h1 className="font-editorial text-3xl font-semibold text-[#111111]">
          새 취합 요청 만들기
        </h1>
        <p className="text-[13.5px] text-[#787774]">
          표준 템플릿 7종에서 바로 시작하거나, 설문·표/행 추가·증빙 파일 블록을 자유롭게 조합해 교내 취합을 생성합니다.
        </p>
      </header>

      {/* Template Loader */}
      <section className="flat-card p-6 space-y-3">
        <label className="block text-[13px] font-semibold text-[#111111]">
          표준 템플릿 불러오기 (선택)
        </label>
        <select
          value={templateKey}
          onChange={(e) => applyTemplate(e.target.value)}
          className="field-input"
        >
          <option value="">직접 구성 (빈 양식)</option>
          {templates.map((t) => (
            <option key={t.key} value={t.key}>
              [{t.category}] {t.title} — {t.subtitle}
            </option>
          ))}
        </select>
      </section>

      {/* Basic Info & Targeting */}
      <section className="flat-card p-6 space-y-5">
        <h2 className="text-[15px] font-semibold text-[#111111]">1. 기본 정보 및 대상자 지정</h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="block text-[12.5px] font-medium text-[#2F3437] mb-1">
              취합 제목 *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: [1월 1주] 부서별 주간업무 추진계획 취합"
              className="field-input"
            />
          </div>
          <div>
            <label className="block text-[12.5px] font-medium text-[#2F3437] mb-1">
              마감 일시 *
            </label>
            <input
              type="datetime-local"
              required
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              className="field-input font-mono-meta"
            />
          </div>
        </div>

        <div>
          <label className="block text-[12.5px] font-medium text-[#2F3437] mb-1">
            안내 문구 및 작성 기준
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="응답 대상 교직원에게 안내할 작성 기준이나 주의사항을 입력하세요."
            className="field-input"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#EAEAEA]">
          <div>
            <label className="block text-[12.5px] font-medium text-[#2F3437] mb-1">
              응답 단위
            </label>
            <select
              value={responseMode}
              onChange={(e) => {
                const next = e.target.value as ResponseMode;
                setResponseMode(next);
                setTargetPreset(next === "UNIT_REPRESENTATIVE" ? "ALL_DEPTS" : "ALL_STAFF");
              }}
              className="field-input"
            >
              <option value="INDIVIDUAL">개인별 응답 (대상 교직원 각 1건)</option>
              <option value="UNIT_REPRESENTATIVE">조직 대표 응답 (부서·교과·학급당 1건)</option>
            </select>
          </div>

          <div>
            <label className="block text-[12.5px] font-medium text-[#2F3437] mb-1">
              대상자 자동 지정 (매트릭스 기준정보)
            </label>
            <select
              value={targetPreset}
              onChange={(e) => setTargetPreset(e.target.value as TargetPreset)}
              className="field-input"
            >
              {responseMode === "INDIVIDUAL" ? (
                <>
                  <option value="ALL_STAFF">전 교직원 ({users.length}명, 실무사 포함)</option>
                  <option value="ALL_TEACHERS">
                    전 교원 ({users.filter((u) => u.role !== "STAFF").length}명, 실무사 제외)
                  </option>
                  <option value="HOMEROOM_TEACHERS">담임교사 전체</option>
                  <option value="CUSTOM">특정 부서·학년·교과 태그 직접 선택</option>
                </>
              ) : (
                <>
                  <option value="ALL_DEPTS">전체 행정 부서 (부서당 1건)</option>
                  <option value="ALL_SUBJECTS">전체 교과 (교과당 1건)</option>
                  <option value="ALL_CLASSES">전체 학급 (학급당 1건)</option>
                  <option value="CUSTOM">특정 조직 직접 선택</option>
                </>
              )}
            </select>
          </div>
        </div>

        {targetPreset === "CUSTOM" && (
          <div className="p-4 rounded-lg bg-[#F7F6F3] border border-[#EAEAEA] space-y-3">
            <div className="text-[12px] font-medium text-[#111111]">
              대상 조직 태그 선택 ({selectedOrgUnitIds.length}개 선택됨)
            </div>
            <div className="space-y-2.5">
              {orgGroups.map((g) => {
                const units = orgUnits.filter((o) => o.type === g.type);
                if (units.length === 0) return null;
                return (
                  <div key={g.type} className="space-y-1">
                    <div className="text-[11px] font-mono-meta text-[#787774]">{g.label}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {units.map((u) => {
                        const checked = selectedOrgUnitIds.includes(u.id);
                        return (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => toggleOrgUnit(u.id)}
                            className={`px-2.5 py-1 rounded text-[12px] border transition-colors ${
                              checked
                                ? "bg-[#111111] text-white border-[#111111]"
                                : "bg-white text-[#2F3437] border-[#E2E1DD] hover:bg-[#EFECE6]"
                            }`}
                          >
                            {u.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-[#EAEAEA]">
          <div>
            <label className="block text-[12.5px] font-medium text-[#2F3437] mb-1">
              결과 열람 공개 범위
            </label>
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as VisibilityScope)}
              className="field-input"
            >
              <option value="CREATOR_ONLY">작성자·관리자 전용 (비공개)</option>
              <option value="MANAGERS">부장단·관리자 공개</option>
              <option value="ALL_STAFF">교직원 전체 공유</option>
            </select>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-md border border-[#EAEAEA] bg-[#FBFBFA] cursor-pointer">
            <input
              type="checkbox"
              checked={requireReview}
              onChange={(e) => setRequireReview(e.target.checked)}
              className="mt-1"
            />
            <div>
              <div className="text-[13px] font-medium text-[#111111]">검수(승인/반려) 사용</div>
              <div className="text-[11.5px] text-[#787774]">
                제출물을 담당자가 확인 후 승인 또는 수정 반려
              </div>
            </div>
          </label>

          <label className="flex items-start gap-2.5 p-3 rounded-md border border-[#EAEAEA] bg-[#FBFBFA] cursor-pointer">
            <input
              type="checkbox"
              checked={supportsHwpx}
              onChange={(e) => setSupportsHwpx(e.target.checked)}
              className="mt-1"
            />
            <div>
              <div className="text-[13px] font-medium text-[#111111]">한글(.hwpx) 자동 보고서</div>
              <div className="text-[11.5px] text-[#787774]">
                취합 결과를 OWPML 한글 문서로 바로 합본
              </div>
            </div>
          </label>
        </div>
      </section>

      {/* Form Fields Builder */}
      <section className="flat-card p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-[#111111]">
              2. 입력 항목 구성 (설문 · 표/행 추가 · 증빙 파일)
            </h2>
            <p className="text-[12.5px] text-[#787774]">
              현재 {fields.length}개 항목이 설정되어 있습니다.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => addField("TEXT")}
              className="btn-secondary px-2.5 py-1.5 text-[12px] inline-flex items-center gap-1"
            >
              <TextAa size={14} weight="bold" />
              <span>단답/설문</span>
            </button>
            <button
              type="button"
              onClick={() => addField("SELECT")}
              className="btn-secondary px-2.5 py-1.5 text-[12px] inline-flex items-center gap-1"
            >
              <Plus size={14} weight="bold" />
              <span>선택형</span>
            </button>
            <button
              type="button"
              onClick={() => addField("TABLE")}
              className="btn-secondary px-2.5 py-1.5 text-[12px] inline-flex items-center gap-1"
            >
              <Table size={14} weight="bold" />
              <span>표/행 추가</span>
            </button>
            <button
              type="button"
              onClick={() => addField("FILE")}
              className="btn-secondary px-2.5 py-1.5 text-[12px] inline-flex items-center gap-1"
            >
              <FileText size={14} weight="bold" />
              <span>증빙 파일</span>
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {fields.map((field, idx) => (
            <div
              key={`${field.fieldKey}-${idx}`}
              className="p-4 rounded-lg border border-[#EAEAEA] bg-[#FBFBFA] space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <span className="font-mono-meta text-[11px] px-2 py-0.5 rounded bg-[#EFECE6] text-[#5C5B58] shrink-0">
                  {field.fieldType}
                </span>
                <input
                  type="text"
                  required
                  value={field.label}
                  onChange={(e) => updateField(idx, { label: e.target.value })}
                  placeholder="항목 제목"
                  className="field-input flex-1"
                />
                <select
                  value={field.fieldType}
                  onChange={(e) => {
                    const nextType = e.target.value as FieldType;
                    updateField(idx, {
                      fieldType: nextType,
                      columns:
                        nextType === "TABLE" && !field.columns
                          ? [
                              { key: "col_1", label: "항목", type: "TEXT" },
                              { key: "col_2", label: "내용", type: "TEXT" },
                            ]
                          : field.columns,
                      options:
                        nextType === "SELECT" && !field.options
                          ? ["선택지 1", "선택지 2"]
                          : field.options,
                    });
                  }}
                  className="field-input sm:w-36"
                >
                  <option value="TEXT">단답 텍스트</option>
                  <option value="TEXTAREA">장문 텍스트</option>
                  <option value="SELECT">단일 선택</option>
                  <option value="NUMBER">숫자</option>
                  <option value="DATE">날짜</option>
                  <option value="CHECKBOX">확인 체크박스</option>
                  <option value="TABLE">표/행 추가</option>
                  <option value="FILE">증빙 파일</option>
                </select>
                <label className="inline-flex items-center gap-1.5 text-[12px] text-[#5C5B58] shrink-0">
                  <input
                    type="checkbox"
                    checked={field.required}
                    onChange={(e) => updateField(idx, { required: e.target.checked })}
                  />
                  필수
                </label>
                <button
                  type="button"
                  onClick={() => removeField(idx)}
                  className="p-1.5 text-[#787774] hover:text-[#9F2F2D]"
                  title="항목 삭제"
                >
                  <Trash size={16} />
                </button>
              </div>

              {field.fieldType === "SELECT" && (
                <div>
                  <label className="block text-[11.5px] text-[#787774] mb-1">
                    선택지 목록 (쉼표로 구분)
                  </label>
                  <input
                    type="text"
                    value={(field.options ?? []).join(", ")}
                    onChange={(e) =>
                      updateField(idx, {
                        options: e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    className="field-input text-[13px]"
                  />
                </div>
              )}

              {field.fieldType === "TABLE" && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11.5px] text-[#787774]">
                      표 열(Column) 구성 — 응답자가 행을 자유롭게 추가 입력합니다.
                    </span>
                    <button
                      type="button"
                      onClick={() => addTableColumn(idx)}
                      className="text-[12px] font-medium text-[#111111] hover:underline"
                    >
                      + 열 추가
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {(field.columns ?? []).map((col, cIdx) => (
                      <div
                        key={col.key}
                        className="flex items-center gap-1.5 bg-white border border-[#EAEAEA] rounded p-2"
                      >
                        <input
                          type="text"
                          value={col.label}
                          onChange={(e) => {
                            const nextCols = [...(field.columns ?? [])];
                            nextCols[cIdx] = { ...col, label: e.target.value };
                            updateField(idx, { columns: nextCols });
                          }}
                          className="text-[12.5px] flex-1 min-w-0 outline-none text-[#111111]"
                        />
                        <select
                          value={col.type}
                          onChange={(e) => {
                            const nextCols = [...(field.columns ?? [])];
                            nextCols[cIdx] = {
                              ...col,
                              type: e.target.value as TableColumnSchema["type"],
                            };
                            updateField(idx, { columns: nextCols });
                          }}
                          className="text-[11px] font-mono-meta text-[#787774] bg-[#F7F6F3] rounded px-1 py-0.5"
                        >
                          <option value="TEXT">텍스트</option>
                          <option value="DATE">날짜</option>
                          <option value="NUMBER">숫자</option>
                          <option value="SELECT">선택</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            const nextCols = (field.columns ?? []).filter((_, j) => j !== cIdx);
                            updateField(idx, { columns: nextCols });
                          }}
                          className="text-[#787774] hover:text-[#9F2F2D]"
                        >
                          <Trash size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {error && (
        <div
          className="text-[13px] px-4 py-3 rounded-md"
          style={{ backgroundColor: "#FDEBEC", color: "#9F2F2D" }}
        >
          {error}
        </div>
      )}

      <div className="flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={() => router.back()}
          className="btn-secondary px-4 py-2 text-[13.5px]"
        >
          취소
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="btn-primary px-6 py-2 text-[13.5px]"
        >
          {submitting ? "생성 중..." : "취합 요청 게시하기"}
        </button>
      </div>
    </form>
  );
}
