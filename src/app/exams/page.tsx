import { AppShell } from "@/components/layout/AppShell";
import { ExamsWorkspace } from "@/components/exams/ExamsWorkspace";
import { getShellContext } from "@/lib/layout/shell-data";

export const dynamic = "force-dynamic";

export default async function ExamsPage() {
  const {
    db,
    user,
    mode,
    pendingCount,
    unackedNoticeCount,
    pendingSwapCount,
    availableUsers,
  } = await getShellContext();

  return (
    <AppShell
      school={db.school}
      currentUser={user}
      storageMode={mode}
      availableUsers={availableUsers}
      pendingCount={pendingCount}
      unackedNoticeCount={unackedNoticeCount}
      pendingSwapCount={pendingSwapCount}
    >
      <ExamsWorkspace canManage={user.role === "ADMIN" || user.role === "MANAGER"} />
    </AppShell>
  );
}
