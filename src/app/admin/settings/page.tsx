import { AppShell } from "@/components/layout/AppShell";
import { AdminSettingsWorkspace } from "@/components/admin/AdminSettingsWorkspace";
import { getShellContext } from "@/lib/layout/shell-data";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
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
      <AdminSettingsWorkspace currentUserRole={user.role} />
    </AppShell>
  );
}
