import fs from "node:fs";
import path from "node:path";
import type {
  Collection,
  GyomusilDatabase,
  OrgUnit,
  OrgUnitType,
  StaffUser,
  Submission,
  SubmissionFile,
  SubmissionReview,
} from "@/types/domain";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createInitialSeedDatabase } from "./seed";
import {
  createDefaultApprovalLines,
  createDefaultCalendarEvents,
  createDefaultNotices,
  createDefaultStudentBriefings,
  DEFAULT_USER_EXTENSIONS,
} from "./staffroom-seed";
import {
  createDefaultAllowanceActivities,
  createDefaultAllowanceConfig,
  createDefaultRoomReservations,
  createDefaultSpecialRooms,
  createDefaultStaffLeaves,
  createDefaultSupervisionSlots,
  createDefaultSupervisionSwaps,
} from "./stage2-seed";
import {
  createDefaultExamManualExclusions,
  createDefaultExamPlans,
  createDefaultExamSessions,
  createDefaultRegulations,
} from "./stage3-seed";
import {
  createDefaultAcademicYearArchives,
  createDefaultAuditLogs,
  createDefaultNotificationConfig,
  createDefaultSubstitutions,
  createDefaultTimetableEntries,
} from "./stage4-seed";
import {
  createDefaultClubPrograms,
  createDefaultCreditSupportPrograms,
  createDefaultFieldTrips,
  createDefaultHandbookTasks,
  createDefaultHandoverNotes,
  createDefaultRecordProgressItems,
} from "./stage5-seed";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "gyomusil-db.json");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const DEFAULT_SCHOOL_ID = "school-hanbit-hs";
const MAX_AUDIT_LOGS = 500;

export function getStorageMode(): "supabase" | "local" {
  return isSupabaseConfigured() ? "supabase" : "local";
}

function getStorageBucket(): string {
  return process.env.SUPABASE_STORAGE_BUCKET || "gyomusil-files";
}

function getConfiguredSchoolId(): string {
  return process.env.SCHOOL_ID || DEFAULT_SCHOOL_ID;
}

function ensureLocalStorage() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const seed = createInitialSeedDatabase();
    fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), "utf8");
  }
}

export function hydrateDatabase(
  raw: Partial<GyomusilDatabase> &
    Pick<GyomusilDatabase, "school" | "orgUnits" | "users" | "collections" | "submissions">
): { db: GyomusilDatabase; mutated: boolean } {
  const parsed = raw;
  let mutated = false;

  for (const u of parsed.users) {
    const preset = DEFAULT_USER_EXTENSIONS[u.id];
    if (u.extensionNumber === undefined && preset) {
      u.extensionNumber = preset.extensionNumber;
      mutated = true;
    }
    if (u.dutyKeywords === undefined && preset) {
      u.dutyKeywords = preset.dutyKeywords;
      mutated = true;
    }
  }

  const allUserIds = parsed.users.filter((u) => u.isActive).map((u) => u.id);
  const homeroomIds = parsed.users
    .filter((u) => u.isActive && u.orgUnitIds.includes("role-homeroom"))
    .map((u) => u.id);

  // Stage 1
  if (!Array.isArray(parsed.notices)) {
    parsed.notices = createDefaultNotices(allUserIds, homeroomIds);
    mutated = true;
  }
  if (!Array.isArray(parsed.studentBriefings)) {
    parsed.studentBriefings = createDefaultStudentBriefings();
    mutated = true;
  }
  if (!Array.isArray(parsed.approvalLines)) {
    parsed.approvalLines = createDefaultApprovalLines();
    mutated = true;
  }
  if (!Array.isArray(parsed.calendarEvents)) {
    parsed.calendarEvents = createDefaultCalendarEvents();
    mutated = true;
  }

  // Stage 2
  if (!parsed.allowanceConfig) {
    parsed.allowanceConfig = createDefaultAllowanceConfig();
    mutated = true;
  }
  if (!Array.isArray(parsed.allowanceActivities)) {
    parsed.allowanceActivities = createDefaultAllowanceActivities();
    mutated = true;
  }
  if (!Array.isArray(parsed.staffLeaves)) {
    parsed.staffLeaves = createDefaultStaffLeaves();
    mutated = true;
  }
  if (!Array.isArray(parsed.supervisionSlots)) {
    parsed.supervisionSlots = createDefaultSupervisionSlots();
    mutated = true;
  }
  if (!Array.isArray(parsed.supervisionSwaps)) {
    parsed.supervisionSwaps = createDefaultSupervisionSwaps();
    mutated = true;
  }
  if (!Array.isArray(parsed.specialRooms)) {
    parsed.specialRooms = createDefaultSpecialRooms();
    mutated = true;
  }
  if (!Array.isArray(parsed.roomReservations)) {
    parsed.roomReservations = createDefaultRoomReservations();
    mutated = true;
  }

  // Stage 3
  if (!Array.isArray(parsed.examPlans)) {
    parsed.examPlans = createDefaultExamPlans();
    mutated = true;
  }
  if (!Array.isArray(parsed.examSessions)) {
    parsed.examSessions = createDefaultExamSessions();
    mutated = true;
  }
  if (!Array.isArray(parsed.examManualExclusions)) {
    parsed.examManualExclusions = createDefaultExamManualExclusions();
    mutated = true;
  }
  if (!Array.isArray(parsed.examResults)) {
    parsed.examResults = [];
    mutated = true;
  }
  if (!Array.isArray(parsed.regulations)) {
    parsed.regulations = createDefaultRegulations();
    mutated = true;
  }

  // Stage 4
  if (!Array.isArray(parsed.timetableEntries)) {
    parsed.timetableEntries = createDefaultTimetableEntries(parsed.users, parsed.school.id);
    mutated = true;
  }
  if (!Array.isArray(parsed.substitutions)) {
    parsed.substitutions = createDefaultSubstitutions(parsed.school.id);
    mutated = true;
  }
  if (!parsed.notificationConfig) {
    parsed.notificationConfig = createDefaultNotificationConfig();
    mutated = true;
  }
  if (!Array.isArray(parsed.customHwpxTemplates)) {
    parsed.customHwpxTemplates = [];
    mutated = true;
  }
  if (!Array.isArray(parsed.auditLogs)) {
    parsed.auditLogs = createDefaultAuditLogs(parsed.school.id);
    mutated = true;
  }
  if (!Array.isArray(parsed.academicYearArchives)) {
    parsed.academicYearArchives = createDefaultAcademicYearArchives();
    mutated = true;
  }

  // Stage 5
  if (!Array.isArray(parsed.recordProgressItems)) {
    parsed.recordProgressItems = createDefaultRecordProgressItems(parsed.school.id);
    mutated = true;
  }
  if (!Array.isArray(parsed.creditSupportPrograms)) {
    parsed.creditSupportPrograms = createDefaultCreditSupportPrograms(parsed.school.id);
    mutated = true;
  }
  if (!Array.isArray(parsed.handbookTasks)) {
    parsed.handbookTasks = createDefaultHandbookTasks(parsed.school.id);
    mutated = true;
  }
  if (!Array.isArray(parsed.handoverNotes)) {
    parsed.handoverNotes = createDefaultHandoverNotes(parsed.school.id);
    mutated = true;
  }
  if (!Array.isArray(parsed.clubPrograms)) {
    parsed.clubPrograms = createDefaultClubPrograms(parsed.school.id);
    mutated = true;
  }
  if (!Array.isArray(parsed.fieldTrips)) {
    parsed.fieldTrips = createDefaultFieldTrips(parsed.school.id);
    mutated = true;
  }

  return { db: parsed as GyomusilDatabase, mutated };
}

export async function readDatabase(): Promise<GyomusilDatabase> {
  if (getStorageMode() === "supabase") {
    const supabase = createSupabaseAdminClient();
    if (!supabase) {
      throw new Error("Supabase 클라이언트를 초기화할 수 없습니다.");
    }
    const schoolId = getConfiguredSchoolId();
    const { data, error } = await supabase
      .from("erp_school_state")
      .select("state")
      .eq("school_id", schoolId)
      .maybeSingle();

    if (error) {
      throw new Error(`Supabase DB 조회 실패: ${error.message}`);
    }

    if (!data?.state) {
      const seed = createInitialSeedDatabase();
      seed.school.id = schoolId;
      await writeDatabase(seed);
      return seed;
    }

    const { db, mutated } = hydrateDatabase(
      data.state as Partial<GyomusilDatabase> &
        Pick<GyomusilDatabase, "school" | "orgUnits" | "users" | "collections" | "submissions">
    );
    if (mutated) {
      await writeDatabase(db);
    }
    return db;
  }

  ensureLocalStorage();
  const raw = fs.readFileSync(DB_FILE, "utf8").replace(/^\uFEFF/, "");
  const parsed = JSON.parse(raw) as Partial<GyomusilDatabase> &
    Pick<GyomusilDatabase, "school" | "orgUnits" | "users" | "collections" | "submissions">;
  const { db, mutated } = hydrateDatabase(parsed);
  if (mutated) {
    await writeDatabase(db);
  }
  return db;
}

export async function writeDatabase(db: GyomusilDatabase): Promise<void> {
  if (getStorageMode() === "supabase") {
    const supabase = createSupabaseAdminClient();
    if (!supabase) {
      throw new Error("Supabase 클라이언트를 초기화할 수 없습니다.");
    }
    const { error } = await supabase.from("erp_school_state").upsert(
      {
        school_id: db.school.id,
        state: db,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "school_id" }
    );
    if (error) {
      throw new Error(`Supabase DB 저장 실패: ${error.message}`);
    }
    return;
  }

  ensureLocalStorage();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf8");
}

function normalizeRelativeStoragePath(storagePath: string): string {
  const normalized = storagePath.replace(/\\/g, "/").replace(/^\/+/, "");
  const segments = normalized.split("/").filter((s) => s && s !== "." && s !== "..");
  return segments.join("/");
}

export function getUploadAbsolutePath(storagePath: string): string {
  ensureLocalStorage();
  const safeRel = normalizeRelativeStoragePath(storagePath);
  const fullPath = path.resolve(UPLOADS_DIR, safeRel);
  const rootPath = path.resolve(UPLOADS_DIR);
  if (!fullPath.startsWith(rootPath + path.sep) && fullPath !== rootPath) {
    throw new Error("잘못된 파일 경로입니다.");
  }
  return fullPath;
}

export async function saveBinaryAsset(
  fileBuffer: Buffer,
  folder: string,
  originalName: string,
  mimeType = "application/octet-stream"
): Promise<string> {
  const ext = path.extname(originalName) || "";
  const safeFolder = normalizeRelativeStoragePath(folder);
  const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
  const storagePath = safeFolder ? `${safeFolder}/${fileName}` : fileName;

  if (getStorageMode() === "supabase") {
    const supabase = createSupabaseAdminClient();
    if (!supabase) {
      throw new Error("Supabase Storage 클라이언트를 초기화할 수 없습니다.");
    }
    const { error } = await supabase.storage
      .from(getStorageBucket())
      .upload(storagePath, fileBuffer, {
        contentType: mimeType || "application/octet-stream",
        upsert: true,
      });
    if (error) {
      throw new Error(`Supabase Storage 업로드 실패: ${error.message}`);
    }
    return storagePath;
  }

  const fullPath = getUploadAbsolutePath(storagePath);
  const dir = path.dirname(fullPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(fullPath, fileBuffer);
  return storagePath;
}

export async function readBinaryAsset(storagePath: string): Promise<Buffer | null> {
  const safeRel = normalizeRelativeStoragePath(storagePath);
  if (!safeRel) return null;

  if (getStorageMode() === "supabase") {
    const supabase = createSupabaseAdminClient();
    if (!supabase) return null;
    const { data, error } = await supabase.storage.from(getStorageBucket()).download(safeRel);
    if (error || !data) return null;
    const arr = await data.arrayBuffer();
    return Buffer.from(arr);
  }

  const fullPath = getUploadAbsolutePath(safeRel);
  if (!fs.existsSync(fullPath)) return null;
  return fs.readFileSync(fullPath);
}

export async function deleteBinaryAsset(storagePath: string): Promise<void> {
  const safeRel = normalizeRelativeStoragePath(storagePath);
  if (!safeRel) return;

  if (getStorageMode() === "supabase") {
    const supabase = createSupabaseAdminClient();
    if (!supabase) return;
    await supabase.storage.from(getStorageBucket()).remove([safeRel]);
    return;
  }

  const fullPath = getUploadAbsolutePath(safeRel);
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}

export async function saveUploadedFile(
  fileBuffer: Buffer,
  originalName: string,
  mimeType: string,
  submissionId: string,
  fieldKey: string
): Promise<SubmissionFile> {
  const id = `file-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const storagePath = await saveBinaryAsset(fileBuffer, "submissions", originalName, mimeType);
  return {
    id,
    submissionId,
    fieldKey,
    storagePath,
    originalName,
    mimeType: mimeType || "application/octet-stream",
    sizeBytes: fileBuffer.length,
    createdAt: new Date().toISOString(),
  };
}

export async function readUploadedFileBuffer(storagePath: string): Promise<Buffer | null> {
  return readBinaryAsset(storagePath);
}

export function appendAuditLog(
  db: GyomusilDatabase,
  actor: Pick<StaffUser, "id" | "name" | "role">,
  action: string,
  targetType: string,
  targetLabel: string,
  detail: string
): void {
  if (!Array.isArray(db.auditLogs)) {
    db.auditLogs = [];
  }
  db.auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    schoolId: db.school.id,
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action,
    targetType,
    targetLabel,
    detail,
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > MAX_AUDIT_LOGS) {
    db.auditLogs = db.auditLogs.slice(0, MAX_AUDIT_LOGS);
  }
}

export function findUserById(db: GyomusilDatabase, userId: string): StaffUser | undefined {
  return db.users.find((u) => u.id === userId);
}

export function findUserByEmail(db: GyomusilDatabase, email: string): StaffUser | undefined {
  const normalized = email.trim().toLowerCase();
  return db.users.find((u) => u.email.trim().toLowerCase() === normalized);
}

export function ensureOrgUnit(
  db: GyomusilDatabase,
  type: OrgUnitType,
  name: string
): OrgUnit {
  const cleanName = name.trim();
  const existing = db.orgUnits.find((o) => o.type === type && o.name === cleanName);
  if (existing) return existing;
  const maxSort = db.orgUnits.reduce((acc, o) => Math.max(acc, o.sortOrder), 0);
  const created: OrgUnit = {
    id: `org-${type.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    schoolId: db.school.id,
    type,
    name: cleanName,
    sortOrder: maxSort + 1,
  };
  db.orgUnits.push(created);
  return created;
}

export function getCollectionWithSubmissions(
  db: GyomusilDatabase,
  collectionId: string
): { collection: Collection; submissions: Submission[] } | null {
  const collection = db.collections.find((c) => c.id === collectionId);
  if (!collection) return null;
  const submissions = db.submissions.filter((s) => s.collectionId === collectionId);
  return { collection, submissions };
}

export function upsertSubmission(
  db: GyomusilDatabase,
  payload: {
    collectionId: string;
    targetId: string;
    submittedByUserId: string;
    submittedByName: string;
    status: "DRAFT" | "SUBMITTED";
    answers: Submission["answers"];
    addedFiles?: SubmissionFile[];
    removedFileIds?: string[];
  }
): Submission {
  const now = new Date().toISOString();
  const existingIdx = db.submissions.findIndex(
    (s) => s.collectionId === payload.collectionId && s.targetId === payload.targetId
  );

  if (existingIdx >= 0) {
    const existing = db.submissions[existingIdx];
    const removedSet = new Set(payload.removedFileIds ?? []);
    const nextFiles = [
      ...existing.files.filter((f) => !removedSet.has(f.id)),
      ...(payload.addedFiles ?? []),
    ];
    const updated: Submission = {
      ...existing,
      submittedByUserId: payload.submittedByUserId,
      submittedByName: payload.submittedByName,
      status: payload.status,
      answers: payload.answers,
      files: nextFiles,
      submittedAt: payload.status === "SUBMITTED" ? now : existing.submittedAt,
      updatedAt: now,
    };
    db.submissions[existingIdx] = updated;
    return updated;
  }

  const created: Submission = {
    id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    collectionId: payload.collectionId,
    targetId: payload.targetId,
    submittedByUserId: payload.submittedByUserId,
    submittedByName: payload.submittedByName,
    status: payload.status,
    answers: payload.answers,
    files: payload.addedFiles ?? [],
    reviews: [],
    submittedAt: payload.status === "SUBMITTED" ? now : undefined,
    updatedAt: now,
  };
  db.submissions.push(created);
  return created;
}

export function reviewSubmission(
  db: GyomusilDatabase,
  submissionId: string,
  reviewer: StaffUser,
  action: "APPROVE" | "REJECT",
  comment: string
): Submission | null {
  const submission = db.submissions.find((s) => s.id === submissionId);
  if (!submission) return null;
  const now = new Date().toISOString();
  const review: SubmissionReview = {
    id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    submissionId,
    reviewerId: reviewer.id,
    reviewerName: reviewer.name,
    action,
    comment: comment.trim(),
    createdAt: now,
  };
  submission.reviews.unshift(review);
  submission.status = action === "APPROVE" ? "APPROVED" : "REJECTED";
  submission.updatedAt = now;
  return submission;
}
