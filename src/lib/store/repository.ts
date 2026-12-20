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

const DATA_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "gyomusil-db.json");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");

export function getStorageMode(): "supabase" | "local" {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return "supabase";
  }
  return "local";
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

export function readDatabase(): GyomusilDatabase {
  ensureLocalStorage();
  const raw = fs.readFileSync(DB_FILE, "utf8").replace(/^\uFEFF/, "");
  const parsed = JSON.parse(raw) as Partial<GyomusilDatabase> &
    Pick<GyomusilDatabase, "school" | "orgUnits" | "users" | "collections" | "submissions">;

  // 기존 로컬 DB 파일이 있어도 Stage 1 신규 필드들을 안전하게 보강(무중단 마이그레이션)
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

  // Stage 2 신규 컬렉션 무중단 자동 보강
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

  // Stage 3 신규 컬렉션 무중단 자동 보강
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

  const hydrated = parsed as GyomusilDatabase;
  if (mutated) {
    writeDatabase(hydrated);
  }
  return hydrated;
}

export function writeDatabase(db: GyomusilDatabase): void {
  ensureLocalStorage();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf8");
}

export function getUploadAbsolutePath(storagePath: string): string {
  ensureLocalStorage();
  const safeName = path.basename(storagePath);
  return path.join(UPLOADS_DIR, safeName);
}

export function saveUploadedFile(
  fileBuffer: Buffer,
  originalName: string,
  mimeType: string,
  submissionId: string,
  fieldKey: string
): SubmissionFile {
  ensureLocalStorage();
  const id = `file-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const ext = path.extname(originalName) || "";
  const storagePath = `${id}${ext}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, storagePath), fileBuffer);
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

export function readUploadedFileBuffer(storagePath: string): Buffer | null {
  const fullPath = getUploadAbsolutePath(storagePath);
  if (!fs.existsSync(fullPath)) return null;
  return fs.readFileSync(fullPath);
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
