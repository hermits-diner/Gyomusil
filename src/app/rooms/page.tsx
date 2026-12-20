import { AppShell } from "@/components/layout/AppShell";
import { RoomReservationWorkspace } from "@/components/rooms/RoomReservationWorkspace";
import { getShellContext } from "@/lib/layout/shell-data";

export const dynamic = "force-dynamic";

export default async function RoomsPage() {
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
      <RoomReservationWorkspace
        currentUserId={user.id}
        isAdmin={user.role === "ADMIN"}
      />
    </AppShell>
  );
}
