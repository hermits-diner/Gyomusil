"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Buildings,
  CheckCircle,
  EnvelopeSimple,
  GoogleLogo,
  ShieldCheck,
  WarningCircle,
} from "@phosphor-icons/react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface DemoAccount {
  id: string;
  name: string;
  email: string;
  jobTitle: string;
  role: string;
}

const ERROR_MESSAGES: Record<string, string> = {
  not_whitelisted:
    "등록된 학교 교직원 명단에 없는 이메일입니다. 교무기획부 관리자에게 등록을 요청하세요.",
  auth_failed: "인증에 실패했거나 만료된 로그인 링크입니다. 다시 시도해 주세요.",
  missing_code: "인증 코드가 누락되었습니다. 다시 로그인해 주세요.",
};

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"local" | "supabase">("local");
  const [accounts, setAccounts] = useState<DemoAccount[]>([]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const errKey = params.get("error");
    if (errKey && ERROR_MESSAGES[errKey]) {
      setError(ERROR_MESSAGES[errKey]);
    }

    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((data) => {
        setMode(data.mode ?? "local");
        setAccounts(data.availableUsers ?? []);
      })
      .catch(() => {});
  }, []);

  async function handleEmailLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      if (mode === "supabase") {
        const supabase = createSupabaseBrowserClient();
        if (!supabase) {
          setError("Supabase 클라이언트 설정을 확인하세요.");
          return;
        }
        const redirectTo = `${window.location.origin}/auth/callback`;
        const { error: otpError } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: { emailRedirectTo: redirectTo },
        });
        if (otpError) {
          setError(`인증 메일 발송 실패: ${otpError.message}`);
          return;
        }
        setNotice("입력하신 학교 이메일로 로그인 링크(Magic Link)를 발송했습니다. 메일함을 확인해 주세요.");
        return;
      }

      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "로그인에 실패했습니다.");
        return;
      }
      router.push("/");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        setError("Supabase 환경변수가 설정되지 않았습니다.");
        return;
      }
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (oauthError) {
        setError(`Google 로그인 오류: ${oauthError.message}`);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleQuickSelect(userId: string) {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      if (res.ok) {
        router.push("/");
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F6F3] flex items-center justify-center p-6">
      <div className="w-full max-w-md flat-card p-8 space-y-6">
        <div className="space-y-2">
          <div className="w-10 h-10 rounded-md bg-[#111111] text-white flex items-center justify-center">
            <Buildings size={22} weight="bold" />
          </div>
          <h1 className="font-editorial text-2xl font-semibold text-[#111111]">
            Gyomusil 교무실 ERP
          </h1>
          <p className="text-[13.5px] text-[#787774]">
            사전 등록된 학교 교직원 이메일 화이트리스트 기반 로그인입니다.
          </p>
        </div>

        <form onSubmit={handleEmailLogin} className="space-y-3">
          <div>
            <label className="block text-[12px] font-medium text-[#5C5B58] mb-1">
              학교 이메일 주소
            </label>
            <div className="relative">
              <EnvelopeSimple
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9B9A97]"
              />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="dh.kim@hanbit.hs.kr"
                className="w-full pl-9 pr-3 py-2.5 text-[14px] bg-white border border-[#E2E1DD] rounded-md text-[#111111] focus:outline-none focus:border-[#111111]"
              />
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 text-[12.5px] px-3 py-2 rounded bg-[#FDEBEC] text-[#9F2F2D]">
              <WarningCircle size={16} className="shrink-0 mt-0.5" weight="bold" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2 text-[12.5px] px-3 py-2 rounded bg-[#EDF3EC] text-[#346538]">
              <CheckCircle size={16} className="shrink-0 mt-0.5" weight="bold" />
              <span>{notice}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-md bg-[#111111] text-white text-[14px] font-medium hover:bg-[#2A2A2A] transition-colors disabled:opacity-50"
          >
            {loading
              ? "처리 중..."
              : mode === "supabase"
              ? "이메일 로그인 링크 받기 (Magic Link)"
              : "화이트리스트 이메일로 로그인"}
          </button>
        </form>

        {mode === "supabase" && (
          <div className="space-y-3">
            <div className="relative flex items-center justify-center">
              <div className="border-t border-[#EAEAEA] w-full" />
              <span className="absolute bg-white px-2 text-[11px] text-[#9B9A97]">또는</span>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleLogin}
              className="w-full py-2.5 rounded-md border border-[#E2E1DD] bg-white text-[#111111] text-[13.5px] font-medium hover:bg-[#F7F6F3] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <GoogleLogo size={17} weight="bold" />
              <span>학교 Google 계정으로 로그인</span>
            </button>
          </div>
        )}

        <div className="flex items-start gap-2 p-3 rounded-md bg-[#F7F6F3] border border-[#EAEAEA] text-[12px] text-[#5C5B58]">
          <ShieldCheck size={16} className="shrink-0 mt-0.5 text-[#346538]" weight="bold" />
          <div>
            현재 실행 모드:{" "}
            <span className="font-mono-meta font-semibold text-[#111111]">
              {mode === "supabase" ? "SUPABASE 운영 모드" : "LOCAL 독립 실행 모드"}
            </span>
            <br />
            {mode === "supabase"
              ? "Supabase Auth(Magic Link / Google OAuth) + DB·Storage 실연동으로 보호됩니다."
              : "Supabase 환경변수를 설정하면 자동으로 운영 Auth/DB/Storage 모드로 전환됩니다."}
          </div>
        </div>

        {mode === "local" && accounts.length > 0 && (
          <div className="pt-3 border-t border-[#EAEAEA] space-y-2">
            <div className="text-[11px] font-mono-meta uppercase tracking-wider text-[#787774]">
              빠른 역할 테스트 (로컬 데모)
            </div>
            <div className="grid grid-cols-1 gap-1.5 max-h-56 overflow-y-auto pr-1">
              {accounts.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  disabled={loading}
                  onClick={() => handleQuickSelect(acc.id)}
                  className="flex items-center justify-between px-3 py-2 text-left rounded-md border border-[#EAEAEA] bg-white hover:bg-[#F7F6F3] transition-colors"
                >
                  <div>
                    <div className="text-[13px] font-medium text-[#111111]">{acc.name}</div>
                    <div className="text-[11.5px] text-[#787774]">{acc.jobTitle}</div>
                  </div>
                  <span className="font-mono-meta text-[10px] px-1.5 py-0.5 rounded bg-[#EFECE6] text-[#5C5B58]">
                    {acc.role}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
