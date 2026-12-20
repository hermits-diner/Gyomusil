import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getStorageMode, readDatabase } from "@/lib/store/repository";
import { isUserAssignedToTarget } from "@/lib/targeting/resolve";

export async function getShellContext() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const db = await readDatabase();
  const mode = getStorageMode();

  let pendingCount = 0;
  for (const col of db.collections) {
    if (col.status !== "OPEN") continue;
    const myTargets = col.targets.filter((t) => isUserAssignedToTarget(user, t));
    if (myTargets.length === 0) continue;
    const subs = db.submissions.filter((s) => s.collectionId === col.id);
    const subByTarget = new Map(subs.map((s) => [s.targetId, s]));
    const needsAction = myTargets.some((t) => {
      const s = subByTarget.get(t.id);
      return !s || s.status === "DRAFT" || s.status === "REJECTED";
    });
    if (needsAction) pendingCount += 1;
  }

  const unackedNoticeCount = db.notices.filter(
    (n) =>
      n.requireAck &&
      n.targetUserIds.includes(user.id) &&
      !n.acks.some((a) => a.userId === user.id)
  ).length;

  const pendingSwapCount = db.supervisionSwaps.filter(
    (sw) =>
      sw.status === "PENDING" &&
      (sw.toTeacherId === user.id || user.role === "ADMIN" || user.role === "MANAGER")
  ).length;

  const openSubstitutionCount = db.substitutions.filter(
    (sub) => sub.status === "OPEN" || sub.status === "REQUESTED"
  ).length;

  const pendingRecordCheckCount = db.recordProgressItems.filter(
    (it) => it.status === "READY_FOR_CHECK" || it.status === "NEEDS_FIX"
  ).length;

  const atRiskCreditCount = db.creditSupportPrograms.filter((p) => {
    const done = p.sessions.filter((s) => s.status === "DONE").length;
    return p.status !== "COMPLETED" && done < p.requiredHours;
  }).length;

  return {
    db,
    user,
    mode,
    pendingCount,
    unackedNoticeCount,
    pendingSwapCount,
    openSubstitutionCount,
    pendingRecordCheckCount,
    atRiskCreditCount,
    availableUsers:
      mode === "local"
        ? db.users
            .filter((u) => u.isActive)
            .map((u) => ({
              id: u.id,
              name: u.name,
              email: u.email,
              jobTitle: u.jobTitle,
              role: u.role,
            }))
        : [],
  };
}
