import type {
  Collection,
  CollectionTarget,
  OrgUnit,
  OrgUnitType,
  ResponseMode,
  StaffUser,
} from "@/types/domain";

export type TargetPreset =
  | "ALL_STAFF"
  | "ALL_TEACHERS"
  | "HOMEROOM_TEACHERS"
  | "ALL_DEPTS"
  | "ALL_SUBJECTS"
  | "ALL_CLASSES"
  | "CUSTOM";

export interface TargetFilterInput {
  preset: TargetPreset;
  responseMode: ResponseMode;
  targetUnitType?: OrgUnitType;
  selectedOrgUnitIds?: string[];
  selectedUserIds?: string[];
}

export function resolveCollectionTargets(
  collectionId: string,
  users: StaffUser[],
  orgUnits: OrgUnit[],
  input: TargetFilterInput
): CollectionTarget[] {
  const activeUsers = users.filter((u) => u.isActive);

  if (input.responseMode === "UNIT_REPRESENTATIVE") {
    let units: OrgUnit[] = [];
    if (input.preset === "ALL_DEPTS") {
      units = orgUnits.filter((u) => u.type === "DEPT");
    } else if (input.preset === "ALL_SUBJECTS") {
      units = orgUnits.filter((u) => u.type === "SUBJECT");
    } else if (input.preset === "ALL_CLASSES") {
      units = orgUnits.filter((u) => u.type === "CLASS");
    } else if (input.selectedOrgUnitIds && input.selectedOrgUnitIds.length > 0) {
      const idSet = new Set(input.selectedOrgUnitIds);
      units = orgUnits.filter((u) => idSet.has(u.id));
    } else if (input.targetUnitType) {
      units = orgUnits.filter((u) => u.type === input.targetUnitType);
    }

    return units
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((unit) => ({
        id: `t-${collectionId}-${unit.id}`,
        collectionId,
        orgUnitId: unit.id,
        label: unit.name,
        subLabel:
          unit.type === "DEPT"
            ? "부서 대표 1건"
            : unit.type === "SUBJECT"
            ? "교과 대표 1건"
            : unit.type === "CLASS"
            ? "학급 대표 1건"
            : "조직 대표 1건",
      }));
  }

  // INDIVIDUAL mode
  let matchedUsers: StaffUser[] = [];
  if (input.preset === "ALL_STAFF") {
    matchedUsers = activeUsers;
  } else if (input.preset === "ALL_TEACHERS") {
    matchedUsers = activeUsers.filter((u) => u.role !== "STAFF");
  } else if (input.preset === "HOMEROOM_TEACHERS") {
    const homeroomRole = orgUnits.find((o) => o.type === "ROLE" && o.name.includes("담임"));
    const classIds = new Set(orgUnits.filter((o) => o.type === "CLASS").map((o) => o.id));
    matchedUsers = activeUsers.filter(
      (u) =>
        (homeroomRole && u.orgUnitIds.includes(homeroomRole.id)) ||
        u.orgUnitIds.some((id) => classIds.has(id))
    );
  } else if (input.selectedUserIds && input.selectedUserIds.length > 0) {
    const idSet = new Set(input.selectedUserIds);
    matchedUsers = activeUsers.filter((u) => idSet.has(u.id));
  } else if (input.selectedOrgUnitIds && input.selectedOrgUnitIds.length > 0) {
    const unitSet = new Set(input.selectedOrgUnitIds);
    matchedUsers = activeUsers.filter((u) => u.orgUnitIds.some((id) => unitSet.has(id)));
  } else {
    matchedUsers = activeUsers;
  }

  return matchedUsers.map((u) => ({
    id: `t-${collectionId}-${u.id}`,
    collectionId,
    userId: u.id,
    label: u.name,
    subLabel: u.jobTitle,
  }));
}

export function canUserSubmitForTarget(user: StaffUser, target: CollectionTarget): boolean {
  if (target.userId) {
    return target.userId === user.id || user.role === "ADMIN";
  }
  if (target.orgUnitId) {
    return user.orgUnitIds.includes(target.orgUnitId) || user.role === "ADMIN";
  }
  return false;
}

export function isUserAssignedToTarget(user: StaffUser, target: CollectionTarget): boolean {
  if (target.userId) return target.userId === user.id;
  if (target.orgUnitId) return user.orgUnitIds.includes(target.orgUnitId);
  return false;
}

export function canUserManageCollection(user: StaffUser, collection: Collection): boolean {
  return user.role === "ADMIN" || collection.creatorId === user.id;
}

export function canUserViewAllSubmissions(user: StaffUser, collection: Collection): boolean {
  if (user.role === "ADMIN" || collection.creatorId === user.id) return true;
  if (collection.visibility === "ALL_STAFF") return true;
  if (collection.visibility === "MANAGERS" && user.role === "MANAGER") return true;
  return false;
}

export function buildMessengerReminderText(
  collection: Collection,
  missingLabels: string[],
  baseUrl: string
): string {
  const due = collection.dueAt ? collection.dueAt.slice(0, 16).replace("T", " ") : "기한 확인";
  const unitWord = collection.responseMode === "UNIT_REPRESENTATIVE" ? "미제출 조직" : "미제출 교직원";
  const listText = missingLabels.length > 0 ? missingLabels.join(", ") : "없음 (전원 제출 완료)";
  return [
    `[교무실 취합 안내] ${collection.title}`,
    `- 마감 일시: ${due}`,
    `- ${unitWord} (${missingLabels.length}): ${listText}`,
    `- 제출 링크: ${baseUrl}/collections/${collection.id}`,
    `※ 이미 제출하셨거나 수정이 필요한 경우 위 링크에서 바로 확인하실 수 있습니다.`,
  ].join("\n");
}
