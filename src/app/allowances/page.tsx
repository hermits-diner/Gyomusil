import { AppShell } from "@/components/layout/AppShell";
import { AllowancesWorkspace } from "@/components/allowances/AllowancesWorkspace";
import { getShellContext } from "@/lib/layout/shell-data";

export const dynamic = "force-dynamic";

export default async function AllowancesPage() {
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
      <AllowancesWorkspace canEditConfig={user.role === "ADMIN" || user.role === "MANAGER"} />
    </AppShell>
  );
}
