"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Archive,
  Bell,
  CheckCircle,
  ClipboardText,
  FileDoc,
  GearSix,
  PaperPlaneTilt,
  ShieldCheck,
  Trash,
  UploadSimple,
  WarningCircle,
} from "@phosphor-icons/react";
import type {
  AcademicYearArchive,
  AuditLogEntry,
  CustomHwpxTemplate,
  CustomHwpxTemplateKey,
  NotificationChannelConfig,
  School,
  UserRole,
} from "@/types/domain";

interface TemplateMeta {
  label: string;
  description: string;
  placeholders: string[];
}

interface SettingsPayload {
  school: School;
  storageMode: "supabase" | "local";
  envStatus: {
    supabaseConfigured: boolean;
    serviceRoleConfigured: boolean;
    resendConfigured: boolean;
    cronSecretConfigured: boolean;
    webhookEnvConfigured: boolean;
    geminiConfigured?: boolean;
    appUrl: string;
  };
  notificationConfig: NotificationChannelConfig;
  customHwpxTemplates: CustomHwpxTemplate[];
  templateMeta: Record<CustomHwpxTemplateKey, TemplateMeta>;
  academicYearArchives: AcademicYearArchive[];
  auditLogs: AuditLogEntry[];
  dbStats: Record<string, number>;
}

const TEMPLATE_KEYS: CustomHwpxTemplateKey[] = [
  "weekly_plan",
  "performance_plan",
  "exam_schedule",
  "substitution_ledger",
];

export function AdminSettingsWorkspace({ currentUserRole }: { currentUserRole: UserRole }) {
  const [tab, setTab] = useState<"infra" | "hwpx" | "rollover" | "audit">("infra");
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [loading, setLoading] = useState(true);

  // School form
  const [schoolName, setSchoolName] = useState("");
  const [schoolDomain, setSchoolDomain] = useState("");
  const [academicYear, setAcademicYear] = useState(2026);
  const [semester, setSemester] = useState<1 | 2>(2);

  // Notification form
  const [notif, setNotif] = useState<NotificationChannelConfig>({
    webhookEnabled: false,
    webhookType: "GOOGLE_CHAT",
    webhookUrl: "",
    resendFromEmail: "",
    notifyOnDeadline: true,
    notifyOnSubstitution: true,
    notifyOnSwap: true,
  });

  // Rollover / Reset
  const [rolloverConfirm, setRolloverConfirm] = useState("");
  const [resetHomerooms, setResetHomerooms] = useState(true);
  const [nextAcademicYear, setNextAcademicYear] = useState(2027);
  const [clearConfirm, setClearConfirm] = useState("");

  // Audit filter
  const [auditQuery, setAuditQuery] = useState("");

  const isAdmin = currentUserRole === "ADMIN";

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 4000);
  }, []);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/admin/settings");
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? "설정을 불러오지 못했습니다.");
      setLoading(false);
      return;
    }
    const payload = json as SettingsPayload;
    setData(payload);
    setSchoolName(payload.school.name);
    setSchoolDomain(payload.school.domain);
    setAcademicYear(payload.school.academicYear);
    setSemester(payload.school.semester === 1 ? 1 : 2);
    setNextAcademicYear(payload.school.academicYear + 1);
    setNotif(payload.notificationConfig);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleSaveSchool(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "update_school",
        name: schoolName,
        domain: schoolDomain,
        academicYear: Number(academicYear),
        semester,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "저장 실패");
      return;
    }
    showToast("학교 기본 정보가 저장되었습니다.");
    await loadData();
  }

  async function handleSaveNotifications(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "update_notifications",
        ...notif,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "알림 설정 저장 실패");
      return;
    }
    showToast("알림 채널 설정이 저장되었습니다.");
    await loadData();
  }

  async function handleTestNotification() {
    const res = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "test_notification" }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "테스트 발송 실패");
      return;
    }
    showToast(`테스트 결과: ${json.result.details}`);
    await loadData();
  }

  async function handleUploadTemplate(key: CustomHwpxTemplateKey, file: File) {
    const fd = new FormData();
    fd.append("kind", "upload_hwpx_template");
    fd.append("templateKey", key);
    fd.append("file", file);
    const res = await fetch("/api/admin/settings", { method: "POST", body: fd });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "서식 업로드 실패");
      return;
    }
    showToast(`${json.template.label} 자체 HWPX 서식이 등록되었습니다.`);
    await loadData();
  }

  async function handleDeleteTemplate(key: CustomHwpxTemplateKey) {
    const res = await fetch(`/api/admin/settings?templateKey=${key}`, { method: "DELETE" });
    if (res.ok) {
      showToast("자체 서식이 삭제되어 표준 공문 양식으로 복귀했습니다.");
      await loadData();
    }
  }

  async function handleRollover(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "rollover_year",
        confirmText: rolloverConfirm,
        resetHomerooms,
        nextAcademicYear: Number(nextAcademicYear),
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "학년도 이월 실패");
      return;
    }
    setRolloverConfirm("");
    showToast(`${json.school.academicYear}학년도 1학기로 이월 완료되었습니다.`);
    await loadData();
  }

  async function handleClearDemo(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "clear_demo_data",
        confirmText: clearConfirm,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "초기화 실패");
      return;
    }
    setClearConfirm("");
    showToast("샘플 데이터가 초기화되었습니다. 실데이터를 등록해 운영을 시작하세요.");
    await loadData();
  }

  if (loading) {
    return (
      <div className="py-20 text-center text-[14px] text-[#787774]">
        학교 설정 및 운영 상태를 불러오는 중...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flat-card p-8 text-center space-y-2">
        <WarningCircle size={28} className="mx-auto text-[#9F2F2D]" />
        <div className="text-[14px] text-[#9F2F2D]">{error || "접근 권한이 없습니다."}</div>
      </div>
    );
  }

  const filteredLogs = data.auditLogs.filter((l) => {
    const q = auditQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      l.actorName.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      l.targetLabel.toLowerCase().includes(q) ||
      l.detail.toLowerCase().includes(q)
    );
  });

  const checklist = [
    {
      label: "데이터 저장소 모드",
      ok: data.envStatus.supabaseConfigured,
      status: data.storageMode === "supabase" ? "SUPABASE 연동됨" : "LOCAL 파일 모드",
      hint: "NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY",
    },
    {
      label: "서버 관리자 키 (Service Role)",
      ok: data.envStatus.serviceRoleConfigured,
      status: data.envStatus.serviceRoleConfigured ? "설정됨" : "미설정",
      hint: "SUPABASE_SERVICE_ROLE_KEY (RLS 보호 테이블 접근용)",
    },
    {
      label: "자동 이메일 알림 (Resend)",
      ok: data.envStatus.resendConfigured,
      status: data.envStatus.resendConfigured ? "설정됨" : "미설정",
      hint: "RESEND_API_KEY, RESEND_FROM_EMAIL",
    },
    {
      label: "마감 알림 Cron 보호 토큰",
      ok: data.envStatus.cronSecretConfigured,
      status: data.envStatus.cronSecretConfigured ? "설정됨" : "미설정",
      hint: "CRON_SECRET (/api/cron/reminders 보호)",
    },
    {
      label: "교내 메신저 웹훅",
      ok: Boolean(
        (data.notificationConfig.webhookEnabled && data.notificationConfig.webhookUrl) ||
          data.envStatus.webhookEnvConfigured
      ),
      status:
        data.notificationConfig.webhookEnabled && data.notificationConfig.webhookUrl
          ? `${data.notificationConfig.webhookType} 활성`
          : data.envStatus.webhookEnvConfigured
          ? "환경변수 활성"
          : "미설정",
      hint: "아래 알림 채널 설정 또는 SCHOOL_WEBHOOK_URL",
    },
    {
      label: "Gemini API (AI 교무 비서)",
      ok: Boolean(data.envStatus.geminiConfigured),
      status: data.envStatus.geminiConfigured ? "설정됨" : "폴백 모드",
      hint: "GEMINI_API_KEY, GEMINI_MODEL (미설정 시 로컬 근거/템플릿 동작)",
    },
  ];

  return (
    <div className="space-y-6">
      <header>
        <div className="text-[11px] font-mono-meta uppercase tracking-wider text-[#787774]">
          Administration · Deployment · Governance
        </div>
        <h1 className="font-editorial text-3xl font-semibold text-[#111111] mt-1">
          학교 설정 · 자체 서식 · 이월 · 감사 로그
        </h1>
        <p className="text-[13.5px] text-[#787774] mt-1">
          Supabase/알림 실연동 상태 점검, 학교 자체 한글(.hwpx) 공문 서식 관리, 신학년도(3월 1일) 이월, 변경 감사 로그를 통합 관리합니다.
        </p>
      </header>

      {toast && (
        <div className="px-4 py-2.5 rounded-md bg-[#111111] text-white text-[13px]">{toast}</div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-[#EAEAEA]">
        {[
          { key: "infra", label: "배포 연동 · 알림", icon: GearSix },
          { key: "hwpx", label: `자체 HWPX 서식 (${data.customHwpxTemplates.length}/4)`, icon: FileDoc },
          { key: "rollover", label: "신학년도 이월 · 초기화", icon: Archive },
          { key: "audit", label: `감사 로그 (${data.auditLogs.length})`, icon: ClipboardText },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key as typeof tab)}
              className={`px-4 py-2.5 text-[13.5px] border-b-2 inline-flex items-center gap-1.5 transition-colors ${
                tab === t.key
                  ? "border-[#111111] text-[#111111] font-semibold"
                  : "border-transparent text-[#787774] hover:text-[#111111]"
              }`}
            >
              <Icon size={15} weight={tab === t.key ? "fill" : "regular"} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Infra & Notifications */}
      {tab === "infra" && (
        <div className="space-y-6">
          <section className="flat-card p-5 space-y-3">
            <div className="flex items-center gap-2 text-[14.5px] font-semibold text-[#111111]">
              <ShieldCheck size={17} weight="bold" />
              운영 배포 연동 체크리스트
            </div>
            <div className="divide-y divide-[#EAEAEA]">
              {checklist.map((item) => (
                <div key={item.label} className="py-2.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[13.5px] font-medium text-[#111111]">{item.label}</div>
                    <div className="text-[11.5px] font-mono-meta text-[#787774]">{item.hint}</div>
                  </div>
                  <span
                    className="text-[11px] font-mono-meta font-medium px-2.5 py-0.5 rounded-full shrink-0"
                    style={
                      item.ok
                        ? { backgroundColor: "#EDF3EC", color: "#346538" }
                        : { backgroundColor: "#FBF3DB", color: "#8A6518" }
                    }
                  >
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={handleSaveSchool} className="flat-card p-5 space-y-4">
              <div className="text-[14.5px] font-semibold text-[#111111]">학교 기본 정보</div>
              <div className="space-y-3">
                <div>
                  <label className="block text-[12px] text-[#5C5B58] mb-1">학교명</label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    className="field-input"
                  />
                </div>
                <div>
                  <label className="block text-[12px] text-[#5C5B58] mb-1">이메일 도메인</label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={schoolDomain}
                    onChange={(e) => setSchoolDomain(e.target.value)}
                    className="field-input font-mono-meta"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] text-[#5C5B58] mb-1">학년도</label>
                    <input
                      type="number"
                      disabled={!isAdmin}
                      value={academicYear}
                      onChange={(e) => setAcademicYear(Number(e.target.value))}
                      className="field-input font-mono-meta"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] text-[#5C5B58] mb-1">학기</label>
                    <select
                      disabled={!isAdmin}
                      value={semester}
                      onChange={(e) => setSemester(Number(e.target.value) === 1 ? 1 : 2)}
                      className="field-input"
                    >
                      <option value={1}>1학기</option>
                      <option value={2}>2학기</option>
                    </select>
                  </div>
                </div>
              </div>
              {isAdmin && (
                <div className="flex justify-end">
                  <button type="submit" className="btn-primary px-4 py-1.5 text-[12.5px]">
                    학교 정보 저장
                  </button>
                </div>
              )}
            </form>

            <form onSubmit={handleSaveNotifications} className="flat-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[14.5px] font-semibold text-[#111111]">
                  <Bell size={16} weight="bold" />
                  알림 채널 (이메일 · 교내 메신저 웹훅)
                </div>
                <button
                  type="button"
                  onClick={handleTestNotification}
                  className="btn-secondary px-2.5 py-1 text-[11.5px] inline-flex items-center gap-1"
                >
                  <PaperPlaneTilt size={12} weight="bold" />
                  테스트 발송
                </button>
              </div>
              <div className="space-y-3 text-[13px]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notif.webhookEnabled}
                    onChange={(e) => setNotif({ ...notif, webhookEnabled: e.target.checked })}
                  />
                  <span>교내 메신저 웹훅 발송 활성화</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={notif.webhookType}
                    onChange={(e) =>
                      setNotif({
                        ...notif,
                        webhookType: e.target.value as NotificationChannelConfig["webhookType"],
                      })
                    }
                    className="field-input col-span-1"
                  >
                    <option value="GOOGLE_CHAT">Google Chat</option>
                    <option value="SLACK">Slack</option>
                    <option value="GENERIC">일반 JSON</option>
                  </select>
                  <input
                    type="url"
                    placeholder="https://chat.googleapis.com/..."
                    value={notif.webhookUrl}
                    onChange={(e) => setNotif({ ...notif, webhookUrl: e.target.value })}
                    className="field-input col-span-2 font-mono-meta text-[12px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] text-[#5C5B58] mb-1">
                    Resend 발신 주소
                  </label>
                  <input
                    type="email"
                    value={notif.resendFromEmail}
                    onChange={(e) => setNotif({ ...notif, resendFromEmail: e.target.value })}
                    className="field-input font-mono-meta text-[12px]"
                  />
                </div>
                <div className="flex flex-wrap gap-4 pt-1 text-[12px] text-[#5C5B58]">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notif.notifyOnDeadline}
                      onChange={(e) => setNotif({ ...notif, notifyOnDeadline: e.target.checked })}
                    />
                    마감 임박 알림
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notif.notifyOnSubstitution}
                      onChange={(e) =>
                        setNotif({ ...notif, notifyOnSubstitution: e.target.checked })
                      }
                    />
                    결·보강 배정 알림
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notif.notifyOnSwap}
                      onChange={(e) => setNotif({ ...notif, notifyOnSwap: e.target.checked })}
                    />
                    감독 교체 알림
                  </label>
                </div>
              </div>
              <div className="flex justify-end">
                <button type="submit" className="btn-primary px-4 py-1.5 text-[12.5px]">
                  알림 설정 저장
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: Custom School HWPX Templates */}
      {tab === "hwpx" && (
        <div className="space-y-4">
          <div className="flat-card p-4 text-[12.5px] text-[#5C5B58]">
            우리 학교 실제 <span className="font-mono-meta text-[#111111]">.hwpx</span> 공문 서식을 올리면 학교 로고·글꼴·표 양식을 보존한 채 데이터를 치환합니다.{" "}
            치환자(<span className="font-mono-meta text-[#111111]">{"{{SCHOOL_NAME}}"}</span>,{" "}
            <span className="font-mono-meta text-[#111111]">{"{{TITLE}}"}</span>,{" "}
            <span className="font-mono-meta text-[#111111]">{"{{DATE_RANGE}}"}</span>,{" "}
            <span className="font-mono-meta text-[#111111]">{"{{SUMMARY}}"}</span>,{" "}
            <span className="font-mono-meta text-[#111111]">{"{{CONTENT}}"}</span>)가 포함된 경우 자동 치환 모드로 동작하며, 없을 경우 검증된 표준 공문 생성기를 사용합니다.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {TEMPLATE_KEYS.map((key) => {
              const meta = data.templateMeta[key];
              const uploaded = data.customHwpxTemplates.find((t) => t.key === key);

              return (
                <div key={key} className="flat-card p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[15px] font-semibold text-[#111111]">{meta.label}</div>
                        <div className="text-[12px] text-[#787774] mt-0.5">{meta.description}</div>
                      </div>
                      <span
                        className="text-[10.5px] font-mono-meta px-2 py-0.5 rounded-full shrink-0"
                        style={
                          uploaded
                            ? { backgroundColor: "#EDF3EC", color: "#346538" }
                            : { backgroundColor: "#EFECE6", color: "#5C5B58" }
                        }
                      >
                        {uploaded ? "자체 서식" : "표준 서식"}
                      </span>
                    </div>

                    {uploaded ? (
                      <div className="p-3 rounded bg-[#FBFBFA] border border-[#EAEAEA] text-[12px] space-y-1">
                        <div className="font-medium text-[#111111] flex items-center gap-1.5">
                          <CheckCircle size={14} weight="fill" className="text-[#346538]" />
                          {uploaded.originalFileName}
                        </div>
                        <div className="font-mono-meta text-[11px] text-[#787774]">
                          {(uploaded.sizeBytes / 1024).toFixed(1)} KB · {uploaded.uploadedBy} ·{" "}
                          {uploaded.uploadedAt.slice(0, 10)}
                        </div>
                        <div className="text-[11px] text-[#5C5B58]">
                          감지된 치환자:{" "}
                          {uploaded.detectedPlaceholders.length > 0
                            ? uploaded.detectedPlaceholders.join(", ")
                            : "없음 (참고용 보관, 출력 시 표준 생성기 사용)"}
                        </div>
                      </div>
                    ) : (
                      <div className="text-[11px] font-mono-meta text-[#9B9A97]">
                        지원 치환자: {meta.placeholders.join(" ")}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    {uploaded && (
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(key)}
                        className="btn-secondary px-2.5 py-1.5 text-[12px] inline-flex items-center gap-1 text-[#9F2F2D]"
                      >
                        <Trash size={13} />
                        표준 복귀
                      </button>
                    )}
                    <label className="btn-primary px-3 py-1.5 text-[12px] inline-flex items-center gap-1 cursor-pointer">
                      <UploadSimple size={13} weight="bold" />
                      {uploaded ? "서식 교체" : "HWPX 업로드"}
                      <input
                        type="file"
                        accept=".hwpx"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadTemplate(key, f);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Rollover & Clean Reset */}
      {tab === "rollover" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={handleRollover} className="flat-card p-5 space-y-4">
              <div className="text-[15px] font-semibold text-[#111111]">
                신학년도(3월 1일) 이월 실행
              </div>
              <p className="text-[12.5px] text-[#5C5B58]">
                현재 <span className="font-semibold text-[#111111]">{data.school.academicYear}학년도 {data.school.semester}학기</span>{" "}
                운영 통계를 아카이브에 저장하고, 열려 있는 취합은 마감 보관 처리합니다.{" "}
                <span className="text-[#346538]">교직원 명부·조직·결재선·학칙·자체 HWPX 서식은 그대로 보존</span>됩니다.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] text-[#5C5B58] mb-1">새 학년도</label>
                  <input
                    type="number"
                    disabled={!isAdmin}
                    value={nextAcademicYear}
                    onChange={(e) => setNextAcademicYear(Number(e.target.value))}
                    className="field-input font-mono-meta"
                  />
                </div>
                <div>
                  <label className="block text-[12px] text-[#5C5B58] mb-1">
                    확인 문구 입력 (<span className="font-semibold">이월</span>)
                  </label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    placeholder="이월"
                    value={rolloverConfirm}
                    onChange={(e) => setRolloverConfirm(e.target.value)}
                    className="field-input"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-[12.5px] text-[#5C5B58] cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={resetHomerooms}
                  onChange={(e) => setResetHomerooms(e.target.checked)}
                />
                기존 담임교사/학반 태그 일괄 해제 (새 학기 담임 배정 준비)
              </label>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!isAdmin || rolloverConfirm !== "이월"}
                  className="btn-primary px-4 py-1.5 text-[12.5px] disabled:opacity-40"
                >
                  신학년도 이월 실행
                </button>
              </div>
            </form>

            <form onSubmit={handleClearDemo} className="flat-card p-5 space-y-4">
              <div className="text-[15px] font-semibold text-[#9F2F2D]">
                데모/샘플 데이터 초기화 (실운영 전환)
              </div>
              <p className="text-[12.5px] text-[#5C5B58]">
                실제 학교 운영을 시작하기 전에 샘플 취합·공지·수당·감독·정기고사·결보강 내역을 비웁니다.{" "}
                교직원 명부·조직·결재선·학칙·자체 HWPX 서식은 유지됩니다.
              </p>
              <div>
                <label className="block text-[12px] text-[#5C5B58] mb-1">
                  확인 문구 입력 (<span className="font-semibold">초기화</span>)
                </label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  placeholder="초기화"
                  value={clearConfirm}
                  onChange={(e) => setClearConfirm(e.target.value)}
                  className="field-input"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!isAdmin || clearConfirm !== "초기화"}
                  className="px-4 py-1.5 rounded-md bg-[#9F2F2D] text-white text-[12.5px] font-medium disabled:opacity-40"
                >
                  샘플 데이터 비우기
                </button>
              </div>
            </form>
          </div>

          <section className="flat-card overflow-hidden">
            <div className="px-4 py-3 border-b border-[#EAEAEA] text-[13.5px] font-semibold text-[#111111]">
              이전 학년도 이월 아카이브
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px] border-collapse">
                <thead>
                  <tr className="bg-[#F7F6F3] border-b border-[#EAEAEA] text-left">
                    <th className="px-4 py-2 font-medium">학년도-학기</th>
                    <th className="px-4 py-2 font-medium">이월 일시 / 처리자</th>
                    <th className="px-4 py-2 font-medium text-right">취합/제출</th>
                    <th className="px-4 py-2 font-medium text-right">공지</th>
                    <th className="px-4 py-2 font-medium text-right">수당활동</th>
                    <th className="px-4 py-2 font-medium text-right">감독슬롯</th>
                    <th className="px-4 py-2 font-medium text-right">결·보강</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEAEA]">
                  {data.academicYearArchives.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-2.5 font-mono-meta font-semibold text-[#111111]">
                        {a.academicYear}-{a.semester}
                      </td>
                      <td className="px-4 py-2.5 text-[#5C5B58]">
                        {a.archivedAt.slice(0, 10)} · {a.archivedBy}
                      </td>
                      <td className="px-4 py-2.5 font-mono-meta text-right">
                        {a.stats.collections} / {a.stats.submissions}
                      </td>
                      <td className="px-4 py-2.5 font-mono-meta text-right">{a.stats.notices}</td>
                      <td className="px-4 py-2.5 font-mono-meta text-right">
                        {a.stats.allowanceActivities}
                      </td>
                      <td className="px-4 py-2.5 font-mono-meta text-right">
                        {a.stats.supervisionSlots}
                      </td>
                      <td className="px-4 py-2.5 font-mono-meta text-right">
                        {a.stats.substitutions}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: Audit Logs */}
      {tab === "audit" && (
        <div className="space-y-3">
          <input
            type="search"
            value={auditQuery}
            onChange={(e) => setAuditQuery(e.target.value)}
            placeholder="작성자, 작업 유형, 대상, 상세 내용 검색..."
            className="field-input max-w-md"
          />
          <section className="flat-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px] border-collapse">
                <thead>
                  <tr className="bg-[#F7F6F3] border-b border-[#EAEAEA] text-left">
                    <th className="px-3 py-2.5 font-medium">일시</th>
                    <th className="px-3 py-2.5 font-medium">수행자</th>
                    <th className="px-3 py-2.5 font-medium">작업</th>
                    <th className="px-3 py-2.5 font-medium">대상</th>
                    <th className="px-3 py-2.5 font-medium">상세</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEAEA]">
                  {filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#FBFBFA]">
                      <td className="px-3 py-2.5 font-mono-meta text-[11.5px] text-[#787774] whitespace-nowrap">
                        {log.createdAt.replace("T", " ").slice(0, 16)}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span className="font-semibold text-[#111111]">{log.actorName}</span>{" "}
                        <span className="font-mono-meta text-[10px] text-[#787774]">
                          {log.actorRole}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-mono-meta text-[11px] text-[#5C5B58] whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="px-3 py-2.5 text-[#111111] whitespace-nowrap">
                        {log.targetLabel}
                      </td>
                      <td className="px-3 py-2.5 text-[#5C5B58]">{log.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
