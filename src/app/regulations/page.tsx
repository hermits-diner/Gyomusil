import { AppShell } from "@/components/layout/AppShell";
import { RegulationsWorkspace } from "@/components/regulations/RegulationsWorkspace";
import { getShellContext } from "@/lib/layout/shell-data";

export const dynamic = "force-dynamic";

export default async function RegulationsPage() {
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
      <RegulationsWorkspace
        canEdit={user.role === "ADMIN" || user.role === "MANAGER"}
        isAdmin={user.role === "ADMIN"}
      />
    </AppShell>
  );
}
