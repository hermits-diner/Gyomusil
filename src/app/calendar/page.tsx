import { AppShell } from "@/components/layout/AppShell";
import { SchoolCalendarWorkspace } from "@/components/calendar/SchoolCalendarWorkspace";
import { getShellContext } from "@/lib/layout/shell-data";

export const dynamic = "force-dynamic";

export default async function CalendarPage() {
  const { db, user, mode, pendingCount, unackedNoticeCount, pendingSwapCount, availableUsers } =
    await getShellContext();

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
      <SchoolCalendarWorkspace />
    </AppShell>
  );
}
