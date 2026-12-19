"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Buildings, EnvelopeSimple, ShieldCheck } from "@phosphor-icons/react";

interface DemoAccount {
  id: string;
  name: string;
  email: string;
  jobTitle: string;
  role: string;
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"local" | "supabase">("local");
  const [accounts, setAccounts] = useState<DemoAccount[]>([]);

  useEffect(() => {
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
    setLoading(true);
    try {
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
            사전 등록된 학교 교직원 이메일 계정으로만 접속할 수 있습니다.
          </p>
        </div>

        <form onSubmit={handleEmailLogin} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#2F3437] mb-1.5">
              학교 교직원 이메일
            </label>
            <div className="relative">
              <EnvelopeSimple
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#787774]"
              />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="dh.kim@hanbit.hs.kr"
                className="field-input pl-9"
              />
            </div>
          </div>

          {error && (
            <div
              className="text-[12.5px] px-3 py-2 rounded-md"
              style={{ backgroundColor: "#FDEBEC", color: "#9F2F2D" }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full py-2.5 text-[14px]"
          >
            {loading ? "확인 중..." : "교직원 명단 인증 로그인"}
          </button>
        </form>

        <div className="flex items-start gap-2 text-[12px] text-[#787774] bg-[#F7F6F3] p-3 rounded-md border border-[#EAEAEA]">
          <ShieldCheck size={16} weight="bold" className="shrink-0 mt-0.5 text-[#346538]" />
          <span>
            {mode === "supabase"
              ? "Supabase 인증 및 학교 명단 화이트리스트가 활성화되어 있습니다."
              : "현재 로컬 독립 실행 모드입니다. 아래 교직원 계정을 클릭해 역할별 화면을 바로 체험할 수 있습니다."}
          </span>
        </div>

        {mode === "local" && accounts.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-[#EAEAEA]">
            <div className="text-[11px] font-mono-meta text-[#787774] uppercase tracking-wider">
              역할별 빠른 접속 (한빛고등학교 샘플)
            </div>
            <div className="grid grid-cols-1 gap-1.5 max-h-56 overflow-y-auto">
              {accounts.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => handleQuickSelect(acc.id)}
                  className="flex items-center justify-between text-left px-3 py-2 rounded-md border border-[#EAEAEA] bg-white hover:bg-[#F7F6F3] transition-colors"
                >
                  <div>
                    <div className="text-[13px] font-medium text-[#111111]">
                      {acc.name}{" "}
                      <span className="text-[12px] font-normal text-[#787774]">
                        · {acc.jobTitle}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono-meta text-[#787774]">{acc.email}</div>
                  </div>
                  <span className="font-mono-meta text-[10px] px-2 py-0.5 rounded-full bg-[#F2F1EE] text-[#5C5B58]">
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
