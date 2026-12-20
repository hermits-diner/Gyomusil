import { AppShell } from "@/components/layout/AppShell";
import { SubstitutionsWorkspace } from "@/components/substitutions/SubstitutionsWorkspace";
import { getShellContext } from "@/lib/layout/shell-data";

export const dynamic = "force-dynamic";

export default async function SubstitutionsPage() {
  const {
    db,
    user,
    mode,
    pendingCount,
    unackedNoticeCount,
    pendingSwapCount,
    openSubstitutionCount,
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
      openSubstitutionCount={openSubstitutionCount}
    >
      <SubstitutionsWorkspace />
    </AppShell>
  );
}
