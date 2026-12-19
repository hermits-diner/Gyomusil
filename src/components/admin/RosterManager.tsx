"use client";

import { useState } from "react";
import {
  CheckCircle,
  DownloadSimple,
  Plus,
  UploadSimple,
  UserPlus,
  WarningCircle,
} from "@phosphor-icons/react";
import type { OrgUnit, OrgUnitType, StaffUser, UserRole } from "@/types/domain";
import type { ParsedRosterRow } from "@/lib/excel/roster";

interface Props {
  initialUsers: StaffUser[];
  initialOrgUnits: OrgUnit[];
  isAdmin: boolean;
}

const ORG_TYPE_LABELS: Record<OrgUnitType, string> = {
  DEPT: "행정 부서",
  GRADE: "학년부",
  CLASS: "학급",
  SUBJECT: "교과",
  ROLE: "직책 태그",
};

export function RosterManager({ initialUsers, initialOrgUnits, isAdmin }: Props) {
  const [users, setUsers] = useState<StaffUser[]>(initialUsers);
  const [orgUnits, setOrgUnits] = useState<OrgUnit[]>(initialOrgUnits);
  const [filterUnitId, setFilterUnitId] = useState<string>("ALL");

  // Excel upload preview state
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [previewRows, setPreviewRows] = useState<ParsedRosterRow[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<string>("");

  // Individual user modal/form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showUserForm, setShowUserForm] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [jobTitle, setJobTitle] = useState("교사");
  const [role, setRole] = useState<UserRole>("TEACHER");
  const [selectedOrgIds, setSelectedOrgIds] = useState<string[]>([]);
  const [extensionNumber, setExtensionNumber] = useState("");
  const [dutyKeywordsText, setDutyKeywordsText] = useState("");

  // New org unit inline
  const [newOrgType, setNewOrgType] = useState<OrgUnitType>("DEPT");
  const [newOrgName, setNewOrgName] = useState("");

  async function refreshRoster() {
    const res = await fetch("/api/roster");
    if (res.ok) {
      const json = await res.json();
      setUsers(json.users);
      setOrgUnits(json.orgUnits);
    }
  }

  async function handleSelectExcel(file: File) {
    setExcelFile(file);
    setUploading(true);
    setMessage("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/roster/excel?mode=preview", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setMessage(json.error ?? "엑셀 분석에 실패했습니다.");
        return;
      }
      setPreviewRows(json.rows ?? []);
    } finally {
      setUploading(false);
    }
  }

  async function handleApplyExcel() {
    if (!excelFile) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", excelFile);
      const res = await fetch("/api/roster/excel?mode=apply", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setMessage(json.error ?? "일괄 반영에 실패했습니다.");
        return;
      }
      setMessage(
        `일괄 반영 완료: 신규 ${json.createdCount}명, 업데이트 ${json.updatedCount}명, 오류 제외 ${json.skippedCount}명`
      );
      setPreviewRows(null);
      setExcelFile(null);
      await refreshRoster();
    } finally {
      setUploading(false);
    }
  }

  function openNewUserForm() {
    setEditingId(null);
    setName("");
    setEmail("");
    setJobTitle("교사");
    setRole("TEACHER");
    setSelectedOrgIds([]);
    setExtensionNumber("");
    setDutyKeywordsText("");
    setShowUserForm(true);
  }

  function openEditUserForm(u: StaffUser) {
    setEditingId(u.id);
    setName(u.name);
    setEmail(u.email);
    setJobTitle(u.jobTitle);
    setRole(u.role);
    setSelectedOrgIds([...u.orgUnitIds]);
    setExtensionNumber(u.extensionNumber ?? "");
    setDutyKeywordsText((u.dutyKeywords ?? []).join(", "));
    setShowUserForm(true);
  }

  async function handleSaveUser(e: React.FormEvent) {
    e.preventDefault();
    const dutyKeywords = dutyKeywordsText
      .split(/[,;/]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch("/api/roster", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editingId ?? undefined,
        name,
        email,
        jobTitle,
        role,
        isActive: true,
        orgUnitIds: selectedOrgIds,
        extensionNumber: extensionNumber.trim() || undefined,
        dutyKeywords,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMessage(json.error ?? "저장에 실패했습니다.");
      return;
    }
    setShowUserForm(false);
    setMessage(`${name} 교직원 정보가 저장되었습니다.`);
    await refreshRoster();
  }

  async function handleCreateOrgUnit(e: React.FormEvent) {
    e.preventDefault();
    if (!newOrgName.trim()) return;
    const res = await fetch("/api/roster", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "orgUnit", type: newOrgType, name: newOrgName }),
    });
    if (res.ok) {
      setNewOrgName("");
      await refreshRoster();
    }
  }

  const unitById = new Map(orgUnits.map((o) => [o.id, o]));
  const visibleUsers =
    filterUnitId === "ALL"
      ? users
      : users.filter((u) => u.orgUnitIds.includes(filterUnitId));

  return (
    <div className="space-y-8">
      <header className="pb-6 border-b border-[#EAEAEA] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-[11px] font-mono-meta uppercase tracking-wider text-[#787774]">
            MASTER ROSTER & MATRIX ORGANIZATION
          </div>
          <h1 className="font-editorial text-3xl font-semibold text-[#111111]">
            교직원 명단 및 다중 소속 조직 관리
          </h1>
          <p className="text-[13.5px] text-[#787774]">
            연초 엑셀 파일 한 번 업로드로 부서·학년·담임·교과·직책 매트릭스를 자동 구축합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/roster/excel"
            className="btn-secondary px-3.5 py-2 text-[13px] inline-flex items-center gap-1.5"
          >
            <DownloadSimple size={15} weight="bold" />
            <span>명단 엑셀 양식</span>
          </a>
          {isAdmin && (
            <button
              type="button"
              onClick={openNewUserForm}
              className="btn-primary px-3.5 py-2 text-[13px] inline-flex items-center gap-1.5"
            >
              <UserPlus size={15} weight="bold" />
              <span>개별 교직원 추가</span>
            </button>
          )}
        </div>
      </header>

      {!isAdmin && (
        <div
          className="text-[13px] px-4 py-3 rounded-md"
          style={{ backgroundColor: "#FBF3DB", color: "#956400" }}
        >
          현재 계정은 열람 전용입니다. 명단 업로드 및 조직 수정은 관리자(ADMIN · 교무기획부장) 계정에서 가능합니다.
        </div>
      )}

      {message && (
        <div
          className="text-[13px] px-4 py-3 rounded-md flex items-center gap-2"
          style={{ backgroundColor: "#EDF3EC", color: "#346538" }}
        >
          <CheckCircle size={16} weight="bold" />
          <span>{message}</span>
        </div>
      )}

      {/* Excel Bulk Upload Panel */}
      {isAdmin && (
        <section className="flat-card p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold text-[#111111]">
                연초 교직원 명단 엑셀(.xlsx) 일괄 업로드
              </h2>
              <p className="text-[12.5px] text-[#787774]">
                위 &lsquo;명단 엑셀 양식&rsquo;을 내려받아 수정 후 올리면, 미리보기 검증을 거쳐 교직원·조직 태그를 일괄 갱신합니다.
              </p>
            </div>
            <label className="btn-secondary px-4 py-2 text-[13px] inline-flex items-center gap-1.5 cursor-pointer shrink-0">
              <UploadSimple size={15} weight="bold" />
              <span>{uploading ? "분석 중..." : "엑셀 파일 선택"}</span>
              <input
                type="file"
                accept=".xlsx"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleSelectExcel(file);
                }}
              />
            </label>
          </div>

          {previewRows && (
            <div className="space-y-3 pt-2 border-t border-[#EAEAEA]">
              <div className="flex items-center justify-between">
                <div className="text-[13px] font-medium text-[#111111]">
                  업로드 미리보기: 총 {previewRows.length}행 (정상{" "}
                  {previewRows.filter((r) => !r.error).length} / 오류{" "}
                  {previewRows.filter((r) => Boolean(r.error)).length})
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewRows(null);
                      setExcelFile(null);
                    }}
                    className="btn-secondary px-3 py-1.5 text-[12px]"
                  >
                    취소
                  </button>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={handleApplyExcel}
                    className="btn-primary px-4 py-1.5 text-[12px]"
                  >
                    검증 완료 · 명단 일괄 반영
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto border border-[#EAEAEA] rounded-md max-h-64">
                <table className="w-full text-[12px] border-collapse">
                  <thead>
                    <tr className="bg-[#F7F6F3] border-b border-[#EAEAEA] text-left">
                      <th className="px-2.5 py-2">행</th>
                      <th className="px-2.5 py-2">성명</th>
                      <th className="px-2.5 py-2">이메일</th>
                      <th className="px-2.5 py-2">권한</th>
                      <th className="px-2.5 py-2">소속 태그</th>
                      <th className="px-2.5 py-2">검증</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAEAEA]">
                    {previewRows.map((r) => (
                      <tr key={r.rowNumber}>
                        <td className="px-2.5 py-1.5 font-mono-meta text-[#787774]">{r.rowNumber}</td>
                        <td className="px-2.5 py-1.5 font-medium text-[#111111]">{r.name}</td>
                        <td className="px-2.5 py-1.5 font-mono-meta">{r.email}</td>
                        <td className="px-2.5 py-1.5 font-mono-meta">{r.role}</td>
                        <td className="px-2.5 py-1.5">
                          {[...r.depts, ...r.grades, ...r.classes, ...r.subjects, ...r.roleTags].join(", ")}
                        </td>
                        <td className="px-2.5 py-1.5">
                          {r.error ? (
                            <span className="inline-flex items-center gap-1 text-[#9F2F2D]">
                              <WarningCircle size={13} weight="bold" />
                              {r.error}
                            </span>
                          ) : (
                            <span className="text-[#346538]">정상</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Individual User Add/Edit Form */}
      {showUserForm && isAdmin && (
        <form onSubmit={handleSaveUser} className="flat-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-[#111111]">
              {editingId ? "교직원 정보 및 소속 수정" : "신규 교직원 등록"}
            </h2>
            <button
              type="button"
              onClick={() => setShowUserForm(false)}
              className="text-[12.5px] text-[#787774] hover:text-[#111111]"
            >
              닫기
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[12px] text-[#5C5B58] mb-1">성명 *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="field-input"
              />
            </div>
            <div>
              <label className="block text-[12px] text-[#5C5B58] mb-1">이메일 *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="field-input"
              />
            </div>
            <div>
              <label className="block text-[12px] text-[#5C5B58] mb-1">직책/표시명</label>
              <input
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                className="field-input"
              />
            </div>
            <div>
              <label className="block text-[12px] text-[#5C5B58] mb-1">시스템 권한</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="field-input"
              >
                <option value="ADMIN">ADMIN (관리자)</option>
                <option value="MANAGER">MANAGER (부장교사)</option>
                <option value="TEACHER">TEACHER (일반교사)</option>
                <option value="STAFF">STAFF (교무행정실무사)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] text-[#5C5B58] mb-1">내선번호</label>
              <input
                type="text"
                value={extensionNumber}
                onChange={(e) => setExtensionNumber(e.target.value)}
                placeholder="예: 201"
                className="field-input font-mono-meta"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[12px] text-[#5C5B58] mb-1">
                세부 담당업무 키워드 (쉼표로 구분)
              </label>
              <input
                type="text"
                value={dutyKeywordsText}
                onChange={(e) => setDutyKeywordsText(e.target.value)}
                placeholder="예: 시간표, 결보강, 컴시간, 1학년1반 담임"
                className="field-input"
              />
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#EAEAEA]">
            <div className="text-[12px] font-medium text-[#111111]">다중 소속 태그 선택</div>
            <div className="space-y-2">
              {(["DEPT", "GRADE", "CLASS", "SUBJECT", "ROLE"] as OrgUnitType[]).map((t) => {
                const group = orgUnits.filter((o) => o.type === t);
                return (
                  <div key={t} className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-mono-meta text-[#787774] w-16 shrink-0">
                      {ORG_TYPE_LABELS[t]}
                    </span>
                    {group.map((unit) => {
                      const active = selectedOrgIds.includes(unit.id);
                      return (
                        <button
                          key={unit.id}
                          type="button"
                          onClick={() =>
                            setSelectedOrgIds((prev) =>
                              prev.includes(unit.id)
                                ? prev.filter((id) => id !== unit.id)
                                : [...prev, unit.id]
                            )
                          }
                          className={`px-2 py-0.5 rounded text-[12px] border ${
                            active
                              ? "bg-[#111111] text-white border-[#111111]"
                              : "bg-white text-[#5C5B58] border-[#EAEAEA]"
                          }`}
                        >
                          {unit.name}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowUserForm(false)}
              className="btn-secondary px-4 py-1.5 text-[13px]"
            >
              취소
            </button>
            <button type="submit" className="btn-primary px-5 py-1.5 text-[13px]">
              저장
            </button>
          </div>
        </form>
      )}

      {/* Matrix Organization Tag Filter & Creator */}
      <section className="flat-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-[14px] font-semibold text-[#111111]">
            조직 태그 필터 ({orgUnits.length}개 등록)
          </div>
          {isAdmin && (
            <form onSubmit={handleCreateOrgUnit} className="flex items-center gap-1.5">
              <select
                value={newOrgType}
                onChange={(e) => setNewOrgType(e.target.value as OrgUnitType)}
                className="field-input py-1 text-[12px] w-28"
              >
                <option value="DEPT">행정 부서</option>
                <option value="GRADE">학년부</option>
                <option value="CLASS">학급</option>
                <option value="SUBJECT">교과</option>
                <option value="ROLE">직책 태그</option>
              </select>
              <input
                type="text"
                value={newOrgName}
                onChange={(e) => setNewOrgName(e.target.value)}
                placeholder="새 조직명"
                className="field-input py-1 text-[12px] w-32"
              />
              <button
                type="submit"
                className="btn-secondary px-2.5 py-1.5 text-[12px] inline-flex items-center gap-1 shrink-0"
              >
                <Plus size={13} weight="bold" />
                <span>추가</span>
              </button>
            </form>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setFilterUnitId("ALL")}
            className={`px-2.5 py-1 rounded text-[12px] border ${
              filterUnitId === "ALL"
                ? "bg-[#111111] text-white border-[#111111]"
                : "bg-white text-[#5C5B58] border-[#EAEAEA]"
            }`}
          >
            전체 ({users.length})
          </button>
          {orgUnits.map((unit) => (
            <button
              key={unit.id}
              type="button"
              onClick={() => setFilterUnitId(unit.id)}
              className={`px-2.5 py-1 rounded text-[12px] border ${
                filterUnitId === unit.id
                  ? "bg-[#111111] text-white border-[#111111]"
                  : "bg-white text-[#5C5B58] border-[#EAEAEA] hover:bg-[#F7F6F3]"
              }`}
            >
              {unit.name}
            </button>
          ))}
        </div>
      </section>

      {/* Staff Table */}
      <section className="flat-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] border-collapse">
            <thead>
              <tr className="bg-[#F7F6F3] border-b border-[#EAEAEA] text-left">
                <th className="px-4 py-2.5 font-medium text-[#2F3437]">성명</th>
                <th className="px-4 py-2.5 font-medium text-[#2F3437]">내선</th>
                <th className="px-4 py-2.5 font-medium text-[#2F3437]">이메일</th>
                <th className="px-4 py-2.5 font-medium text-[#2F3437]">직책 / 권한</th>
                <th className="px-4 py-2.5 font-medium text-[#2F3437]">다중 소속 태그</th>
                {isAdmin && <th className="px-4 py-2.5 font-medium text-[#2F3437] text-right">관리</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {visibleUsers.map((u) => (
                <tr key={u.id} className="hover:bg-[#FBFBFA]">
                  <td className="px-4 py-3 font-semibold text-[#111111] whitespace-nowrap">
                    {u.name}
                  </td>
                  <td className="px-4 py-3 font-mono-meta text-[12px] text-[#111111] whitespace-nowrap">
                    {u.extensionNumber ? (
                      <span className="px-1.5 py-0.5 rounded bg-[#F7F6F3] border border-[#EAEAEA]">
                        {u.extensionNumber}
                      </span>
                    ) : (
                      <span className="text-[#9B9A97]">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono-meta text-[12px] text-[#5C5B58] whitespace-nowrap">
                    {u.email}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="text-[#2F3437]">{u.jobTitle}</span>
                    <span className="ml-1.5 font-mono-meta text-[10px] px-1.5 py-0.5 rounded bg-[#EFECE6] text-[#5C5B58]">
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {u.orgUnitIds.map((id) => {
                        const unit = unitById.get(id);
                        if (!unit) return null;
                        return (
                          <span
                            key={id}
                            className="text-[11px] px-2 py-0.5 rounded bg-[#F7F6F3] border border-[#EAEAEA] text-[#5C5B58]"
                          >
                            {unit.name}
                          </span>
                        );
                      })}
                    </div>
                  </td>
                  {isAdmin && (
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditUserForm(u)}
                        className="text-[12px] text-[#1F6C9F] hover:underline"
                      >
                        편집
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
