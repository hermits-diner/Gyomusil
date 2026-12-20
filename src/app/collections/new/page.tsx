import { AppShell } from "@/components/layout/AppShell";
import { CollectionBuilder } from "@/components/collections/CollectionBuilder";
import { getShellContext } from "@/lib/layout/shell-data";
import { getStandardTemplateByKey, STANDARD_TEMPLATES } from "@/lib/templates/standard-templates";

export const dynamic = "force-dynamic";

export default async function NewCollectionPage({
  searchParams,
}: {
  searchParams: Promise<{ template?: string }>;
}) {
  const { db, user, mode, pendingCount, unackedNoticeCount, pendingSwapCount, availableUsers } = await getShellContext();
  const params = await searchParams;
  const initialTemplate = params.template ? getStandardTemplateByKey(params.template) : undefined;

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
      <CollectionBuilder
        orgUnits={db.orgUnits}
        users={db.users.filter((u) => u.isActive)}
        templates={STANDARD_TEMPLATES}
        initialTemplate={initialTemplate}
      />
    </AppShell>
  );
}
