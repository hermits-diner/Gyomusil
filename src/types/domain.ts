export type UserRole = "ADMIN" | "MANAGER" | "TEACHER" | "STAFF";

export type OrgUnitType = "DEPT" | "GRADE" | "CLASS" | "SUBJECT" | "ROLE";

export type ResponseMode = "INDIVIDUAL" | "UNIT_REPRESENTATIVE";

export type VisibilityScope = "CREATOR_ONLY" | "MANAGERS" | "ALL_STAFF";

export type CollectionStatus = "DRAFT" | "OPEN" | "CLOSED" | "ARCHIVED";

export type FieldType =
  | "TEXT"
  | "TEXTAREA"
  | "SELECT"
  | "MULTISELECT"
  | "NUMBER"
  | "DATE"
  | "CHECKBOX"
  | "TABLE"
  | "FILE";

export type SubmissionStatus = "NOT_STARTED" | "DRAFT" | "SUBMITTED" | "REJECTED" | "APPROVED";

export interface School {
  id: string;
  name: string;
  domain: string;
  academicYear: number;
  semester: 1 | 2;
}

export interface OrgUnit {
  id: string;
  schoolId: string;
  type: OrgUnitType;
  name: string;
  sortOrder: number;
}

export interface StaffUser {
  id: string;
  schoolId: string;
  email: string;
  name: string;
  jobTitle: string;
  role: UserRole;
  isActive: boolean;
  orgUnitIds: string[];
  leaderOrgUnitIds: string[];
}

export interface TableColumnSchema {
  key: string;
  label: string;
  type: "TEXT" | "SELECT" | "DATE" | "NUMBER" | "CHECKBOX";
  options?: string[];
  placeholder?: string;
  width?: string;
  required?: boolean;
}

export interface CollectionField {
  id: string;
  fieldKey: string;
  fieldType: FieldType;
  label: string;
  description?: string;
  required: boolean;
  options?: string[];
  columns?: TableColumnSchema[];
  accept?: string[];
  maxFiles?: number;
  sortOrder: number;
}

export interface CollectionTarget {
  id: string;
  collectionId: string;
  userId?: string;
  orgUnitId?: string;
  label: string;
  subLabel?: string;
}

export interface SubmissionFile {
  id: string;
  submissionId: string;
  fieldKey: string;
  storagePath: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface SubmissionReview {
  id: string;
  submissionId: string;
  reviewerId: string;
  reviewerName: string;
  action: "APPROVE" | "REJECT";
  comment: string;
  createdAt: string;
}

export type AnswerValue =
  | string
  | number
  | boolean
  | string[]
  | Record<string, string | number | boolean>[];

export interface Submission {
  id: string;
  collectionId: string;
  targetId: string;
  submittedByUserId?: string;
  submittedByName?: string;
  status: Exclude<SubmissionStatus, "NOT_STARTED">;
  answers: Record<string, AnswerValue>;
  files: SubmissionFile[];
  reviews: SubmissionReview[];
  submittedAt?: string;
  updatedAt: string;
}

export interface Collection {
  id: string;
  schoolId: string;
  creatorId: string;
  creatorName: string;
  templateKey?: string;
  title: string;
  description: string;
  responseMode: ResponseMode;
  targetUnitType?: OrgUnitType;
  visibility: VisibilityScope;
  requireReview: boolean;
  status: CollectionStatus;
  dueAt: string;
  supportsHwpx: boolean;
  hwpxProfile?: "WEEKLY_PLAN" | "PERFORMANCE_ASSESSMENT" | "GENERIC_REPORT";
  fields: CollectionField[];
  targets: CollectionTarget[];
  createdAt: string;
  updatedAt: string;
}

export interface StandardTemplate {
  key: string;
  category: string;
  title: string;
  subtitle: string;
  description: string;
  responseMode: ResponseMode;
  defaultTargetUnitType?: OrgUnitType;
  defaultTargetPreset:
    | "ALL_STAFF"
    | "ALL_TEACHERS"
    | "HOMEROOM_TEACHERS"
    | "ALL_DEPTS"
    | "ALL_SUBJECTS"
    | "ALL_CLASSES";
  defaultVisibility: VisibilityScope;
  requireReview: boolean;
  supportsHwpx: boolean;
  hwpxProfile?: "WEEKLY_PLAN" | "PERFORMANCE_ASSESSMENT" | "GENERIC_REPORT";
  outputFormats: ("XLSX" | "HWPX" | "ZIP" | "PRINT")[];
  fields: Omit<CollectionField, "id">[];
}

export interface GyomusilDatabase {
  school: School;
  orgUnits: OrgUnit[];
  users: StaffUser[];
  collections: Collection[];
  submissions: Submission[];
}
