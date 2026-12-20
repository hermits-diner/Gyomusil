import { AppShell } from "@/components/layout/AppShell";
import { DirectoryWorkspace } from "@/components/directory/DirectoryWorkspace";
import { getShellContext } from "@/lib/layout/shell-data";

export const dynamic = "force-dynamic";

export default async function DirectoryPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { db, user, mode, pendingCount, unackedNoticeCount, pendingSwapCount, availableUsers } =
    await getShellContext();
  const params = await searchParams;
  const initialTab = params.tab === "approval" ? "approval" : "staff";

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
      <DirectoryWorkspace isAdmin={user.role === "ADMIN"} initialTab={initialTab} />
    </AppShell>
  );
}
