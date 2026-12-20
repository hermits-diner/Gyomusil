import { AppShell } from "@/components/layout/AppShell";
import { RecordsWorkspace } from "@/components/records/RecordsWorkspace";
import { getShellContext } from "@/lib/layout/shell-data";

export const dynamic = "force-dynamic";

export default async function RecordsPage() {
  const {
    db,
    user,
    mode,
    pendingCount,
    unackedNoticeCount,
    pendingSwapCount,
    openSubstitutionCount,
    pendingRecordCheckCount,
    atRiskCreditCount,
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
      pendingRecordCheckCount={pendingRecordCheckCount}
      atRiskCreditCount={atRiskCreditCount}
    >
      <RecordsWorkspace />
    </AppShell>
  );
}
