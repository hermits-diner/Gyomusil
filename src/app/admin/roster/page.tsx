import { AppShell } from "@/components/layout/AppShell";
import { RosterManager } from "@/components/admin/RosterManager";
import { getShellContext } from "@/lib/layout/shell-data";

export const dynamic = "force-dynamic";

export default async function AdminRosterPage() {
  const { db, user, mode, pendingCount, unackedNoticeCount, pendingSwapCount, availableUsers } = await getShellContext();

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
      <RosterManager
        initialUsers={db.users}
        initialOrgUnits={db.orgUnits.sort((a, b) => a.sortOrder - b.sortOrder)}
        isAdmin={user.role === "ADMIN"}
      />
    </AppShell>
  );
}
