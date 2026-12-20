import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { findUserByEmail, findUserById, getStorageMode, readDatabase } from "@/lib/store/repository";
import type { StaffUser } from "@/types/domain";

export const SESSION_COOKIE_NAME = "gyomusil_uid";

export async function getCurrentUser(): Promise<StaffUser | null> {
  const db = await readDatabase();
  const mode = getStorageMode();

  if (mode === "supabase") {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll() {
            // Read-only in Server Components
          },
        },
      }
    );
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user?.email) return null;
    const matched = findUserByEmail(db, user.email);
    return matched && matched.isActive ? matched : null;
  }

  // Standalone local mode: check cookie, fallback to primary admin for seamless onboarding
  const cookieStore = await cookies();
  const uid = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (uid === "__logged_out__") return null;
  if (uid) {
    const matched = findUserById(db, uid);
    if (matched && matched.isActive) return matched;
  }
  return db.users.find((u) => u.isActive && u.role === "ADMIN") ?? db.users[0] ?? null;
}
