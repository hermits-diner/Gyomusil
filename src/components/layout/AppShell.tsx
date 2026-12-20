"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  AddressBook,
  ArrowsLeftRight,
  BookBookmark,
  BookOpenText,
  Buildings,
  Bus,
  CalendarBlank,
  CheckSquareOffset,
  ClipboardText,
  Coins,
  DoorOpen,
  Exam,
  FilePlus,
  GearSix,
  GraduationCap,
  House,
  Megaphone,
  MoonStars,
  SignOut,
  Sparkle,
  SquaresFour,
  UsersThree,
} from "@phosphor-icons/react";
import type { School, StaffUser } from "@/types/domain";

interface AppShellProps {
  school: School;
  currentUser: StaffUser;
  storageMode: "supabase" | "local";
  availableUsers: { id: string; name: string; email: string; jobTitle: string; role: string }[];
  pendingCount?: number;
  unackedNoticeCount?: number;
  pendingSwapCount?: number;
  openSubstitutionCount?: number;
  pendingRecordCheckCount?: number;
  atRiskCreditCount?: number;
  children: React.ReactNode;
}

export function AppShell({
  school,
  currentUser,
  storageMode,
  availableUsers,
  pendingCount = 0,
  unackedNoticeCount = 0,
  pendingSwapCount = 0,
  openSubstitutionCount = 0,
  pendingRecordCheckCount = 0,
  atRiskCreditCount = 0,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [switching, setSwitching] = useState(false);

  const navGroups = [
    {
      label: "일상 교무",
      items: [
        { href: "/", label: "내 할 일 · 홈", icon: House, badge: pendingCount > 0 ? pendingCount : undefined },
        { href: "/board", label: "공지 · 조·종례 안내", icon: Megaphone, badge: unackedNoticeCount > 0 ? unackedNoticeCount : undefined },
        { href: "/calendar", label: "통합 학사 캘린더", icon: CalendarBlank },
        { href: "/directory", label: "내선 · 결재선 검색", icon: AddressBook },
        { href: "/templates", label: "표준 템플릿 7종", icon: SquaresFour },
        { href: "/collections/new", label: "새 취합 만들기", icon: FilePlus },
      ],
    },
    {
      label: "학사 · 평가 · 학점제",
      items: [
        { href: "/records", label: "생기부 마감 · 검사기", icon: CheckSquareOffset, badge: pendingRecordCheckCount > 0 ? pendingRecordCheckCount : undefined },
        { href: "/credit-support", label: "고교학점제 최성보", icon: GraduationCap, badge: atRiskCreditCount > 0 ? atRiskCreditCount : undefined },
        { href: "/exams", label: "정기고사 통합 운영", icon: Exam },
        { href: "/activities", label: "창체 · 현장체험학습", icon: Bus },
      ],
    },
    {
      label: "행정 · 운영",
      items: [
        { href: "/substitutions", label: "결·보강 자동 추천", icon: ArrowsLeftRight, badge: openSubstitutionCount > 0 ? openSubstitutionCount : undefined },
        { href: "/allowances", label: "수당 중복 검증", icon: Coins },
        { href: "/supervision", label: "야자 · 급식 감독표", icon: MoonStars, badge: pendingSwapCount > 0 ? pendingSwapCount : undefined },
        { href: "/rooms", label: "특별실 · 기자재 예약", icon: DoorOpen },
      ],
    },
    {
      label: "지식 · AI · 관리",
      items: [
        { href: "/assistant", label: "AI 교무 비서", icon: Sparkle },
        { href: "/regulations", label: "규정 · 지침 검색", icon: BookOpenText },
        { href: "/handbook", label: "월별 매뉴얼 · 인수인계", icon: BookBookmark },
        { href: "/admin/roster", label: "교직원 · 조직 관리", icon: UsersThree },
        { href: "/admin/settings", label: "학교 설정 · 이월 · 감사", icon: GearSix },
      ],
    },
  ];

  async function handleSwitchUser(userId: string) {
    setSwitching(true);
    try {
      await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      router.refresh();
      window.location.reload();
    } finally {
      setSwitching(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/session", { method: "DELETE" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#F7F6F3] text-[#2F3437]">
      <aside className="no-print w-full md:w-64 shrink-0 bg-[#FBFBFA] border-b md:border-b-0 md:border-r border-[#EAEAEA] flex flex-col justify-between">
        <div>
          <div className="px-5 py-5 border-b border-[#EAEAEA]">
            <Link href="/" className="flex items-center gap-2.5 group">
              <div className="w-8 h-8 rounded-md bg-[#111111] text-white flex items-center justify-center">
                <Buildings size={18} weight="bold" />
              </div>
              <div>
                <div className="text-[15px] font-semibold text-[#111111] leading-tight">
                  Gyomusil
                </div>
                <div className="text-[11px] text-[#787774] font-mono-meta">
                  {school.name} · {school.academicYear}-{school.semester}
                </div>
              </div>
            </Link>
          </div>

          <nav className="p-3 space-y-4">
            {navGroups.map((group) => (
              <div key={group.label} className="space-y-0.5">
                <div className="px-3 pb-1 text-[10.5px] font-mono-meta uppercase tracking-wider text-[#9B9A97]">
                  {group.label}
                </div>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center justify-between px-3 py-1.5 rounded-md text-[13px] transition-colors ${
                        isActive
                          ? "bg-[#EFECE6] text-[#111111] font-medium"
                          : "text-[#5C5B58] hover:bg-[#F2F1EE] hover:text-[#111111]"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon size={16} weight={isActive ? "fill" : "regular"} />
                        <span>{item.label}</span>
                      </span>
                      {item.badge !== undefined && (
                        <span
                          className="font-mono-meta text-[10.5px] px-1.5 py-0.5 rounded-full"
                          style={{ backgroundColor: "#FDEBEC", color: "#9F2F2D" }}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="px-3.5 py-2.5 mx-3 mb-3 rounded-lg border border-[#EAEAEA] bg-white">
            <div className="flex items-center justify-between text-[11px] font-mono-meta text-[#787774]">
              <span className="inline-flex items-center gap-1">
                <ClipboardText size={12} weight="bold" />
                저장 모드
              </span>
              <span
                className="text-[10px] px-1.5 py-0.5 rounded-full"
                style={
                  storageMode === "supabase"
                    ? { backgroundColor: "#EDF3EC", color: "#346538" }
                    : { backgroundColor: "#EFECE6", color: "#111111" }
                }
              >
                {storageMode === "supabase" ? "SUPABASE" : "LOCAL"}
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-[#EAEAEA] bg-[#FBFBFA] space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-[#111111] truncate">
                {currentUser.name}
                <span className="ml-1.5 font-mono-meta text-[10px] px-1.5 py-0.5 rounded bg-[#EFECE6] text-[#5C5B58]">
                  {currentUser.role}
                </span>
              </div>
              <div className="text-[12px] text-[#787774] truncate">{currentUser.jobTitle}</div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="로그아웃"
              className="p-1.5 rounded hover:bg-[#EFECE6] text-[#787774] hover:text-[#111111]"
            >
              <SignOut size={16} weight="bold" />
            </button>
          </div>

          {storageMode === "local" && availableUsers.length > 0 && (
            <div className="pt-2 border-t border-[#EAEAEA]">
              <label className="block text-[11px] font-mono-meta text-[#787774] mb-1">
                로컬 테스트 계정 전환
              </label>
              <select
                value={currentUser.id}
                disabled={switching}
                onChange={(e) => handleSwitchUser(e.target.value)}
                className="w-full text-[12px] bg-white border border-[#E2E1DD] rounded px-2 py-1.5 text-[#111111]"
              >
                {availableUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} · {u.jobTitle} ({u.role})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </aside>

      <main className="flex-1 min-w-0">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 py-8 sm:py-10">{children}</div>
      </main>
    </div>
  );
}
