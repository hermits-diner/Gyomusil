import { AppShell } from "@/components/layout/AppShell";
import { SupervisionWorkspace } from "@/components/supervision/SupervisionWorkspace";
import { getShellContext } from "@/lib/layout/shell-data";

export const dynamic = "force-dynamic";

export default async function SupervisionPage() {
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
      <SupervisionWorkspace
        currentUserId={user.id}
        currentUserName={user.name}
        canManage={user.role === "ADMIN" || user.role === "MANAGER"}
      />
    </AppShell>
  );
}
