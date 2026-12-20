import { AppShell } from "@/components/layout/AppShell";
import { StaffBoardWorkspace } from "@/components/board/StaffBoardWorkspace";
import { getShellContext } from "@/lib/layout/shell-data";

export const dynamic = "force-dynamic";

export default async function BoardPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { db, user, mode, pendingCount, unackedNoticeCount, pendingSwapCount, availableUsers } =
    await getShellContext();
  const params = await searchParams;
  const initialTab = params.tab === "briefings" ? "briefings" : "notices";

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
      <StaffBoardWorkspace initialTab={initialTab} />
    </AppShell>
  );
}
