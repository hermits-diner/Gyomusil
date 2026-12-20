import { AppShell } from "@/components/layout/AppShell";
import { CreditSupportWorkspace } from "@/components/credit-support/CreditSupportWorkspace";
import { getShellContext } from "@/lib/layout/shell-data";

export const dynamic = "force-dynamic";

export default async function CreditSupportPage() {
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
      <CreditSupportWorkspace />
    </AppShell>
  );
}
