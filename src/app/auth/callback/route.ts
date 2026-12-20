import { NextResponse } from "next/server";
import { findUserByEmail, readDatabase } from "@/lib/store/repository";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const nextPath = searchParams.get("next") || "/";
  const safeNext = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/";

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=missing_code`);
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(`${origin}/login`);
  }

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user?.email) {
    return NextResponse.redirect(`${origin}/login?error=auth_failed`);
  }

  const db = await readDatabase();
  const matched = findUserByEmail(db, data.user.email);
  if (!matched || !matched.isActive) {
    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}/login?error=not_whitelisted`);
  }

  return NextResponse.redirect(`${origin}${safeNext}`);
}
