import { NextResponse } from "next/server";
import { getCurrentUser, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { findUserByEmail, findUserById, getStorageMode, readDatabase } from "@/lib/store/repository";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const db = await readDatabase();
  const user = await getCurrentUser();
  return NextResponse.json({
    mode: getStorageMode(),
    school: db.school,
    user,
    availableUsers:
      getStorageMode() === "local"
        ? db.users
            .filter((u) => u.isActive)
            .map((u) => ({
              id: u.id,
              name: u.name,
              email: u.email,
              jobTitle: u.jobTitle,
              role: u.role,
            }))
        : [],
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { userId?: string; email?: string };
  const db = await readDatabase();

  const targetUser = body.userId
    ? findUserById(db, body.userId)
    : body.email
    ? findUserByEmail(db, body.email)
    : undefined;

  if (!targetUser || !targetUser.isActive) {
    return NextResponse.json(
      { error: "사전 등록된 학교 교직원 명단에서 계정을 찾을 수 없습니다. 교무기획부 관리자에게 등록을 요청하세요." },
      { status: 403 }
    );
  }

  const res = NextResponse.json({ user: targetUser });
  res.cookies.set(SESSION_COOKIE_NAME, targetUser.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
  return res;
}

export async function DELETE() {
  if (getStorageMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    await supabase?.auth.signOut();
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, "__logged_out__", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
  return res;
}
