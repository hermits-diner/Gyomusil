import { notFound } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { CollectionWorkspace } from "@/components/collections/CollectionWorkspace";
import { getShellContext } from "@/lib/layout/shell-data";
import { getCollectionWithSubmissions } from "@/lib/store/repository";

export const dynamic = "force-dynamic";

export default async function CollectionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { db, user, mode, pendingCount, unackedNoticeCount, pendingSwapCount, availableUsers } = await getShellContext();
  const { id } = await params;

  const found = getCollectionWithSubmissions(db, id);
  if (!found) {
    notFound();
  }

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
      <CollectionWorkspace collectionId={id} currentUser={user} />
    </AppShell>
  );
}
