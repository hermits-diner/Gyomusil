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
  extensionNumber?: string;
  dutyKeywords?: string[];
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

// --- Stage 1 Quick Wins Domain Models ---

export type NoticeTargetPreset = "ALL_STAFF" | "ALL_TEACHERS" | "HOMEROOM_TEACHERS" | "MANAGERS";

export interface NoticeAck {
  userId: string;
  userName: string;
  ackedAt: string;
}

export interface StaffNotice {
  id: string;
  schoolId: string;
  deptName: string;
  authorId: string;
  authorName: string;
  title: string;
  content: string;
  isPinned: boolean;
  requireAck: boolean;
  targetPreset: NoticeTargetPreset;
  targetUserIds: string[];
  acks: NoticeAck[];
  createdAt: string;
}

export type GradeScope = "전체" | "1학년" | "2학년" | "3학년";

export interface StudentBriefing {
  id: string;
  schoolId: string;
  briefingDate: string; // YYYY-MM-DD
  gradeScope: GradeScope;
  deptName: string;
  authorId: string;
  authorName: string;
  title: string;
  content: string;
  createdAt: string;
}

export type ApprovalCategory = "복무" | "출장" | "예산·회계" | "학사·평가" | "기타";

export interface ApprovalStep {
  role: string;
  kind: "DRAFT" | "REVIEW" | "COOP" | "APPROVE";
}

export interface ApprovalLineRule {
  id: string;
  schoolId: string;
  category: ApprovalCategory;
  caseName: string;
  conditionNote: string;
  steps: ApprovalStep[];
  referenceNote: string;
}

export interface CalendarEvent {
  id: string;
  schoolId: string;
  date: string; // YYYY-MM-DD
  endDate?: string;
  timeOrPeriod?: string;
  deptName: string;
  title: string;
  audience?: string;
  place?: string;
  source: "MANUAL" | "WEEKLY_PLAN";
  sourceCollectionId?: string;
  authorName?: string;
  createdAt: string;
}

// --- Stage 2 Core Operational Modules ---

export type AllowanceCategory = "보결수당" | "교과보충" | "최성보" | "방과후";

export type LeaveKind = "출장" | "연가" | "병가" | "조퇴/외출" | "연수/전학공" | "초과근무";

export interface AllowanceConfig {
  minMinutesPerHour: number;
  hourlyRates: Record<AllowanceCategory, number>;
}

export interface AllowanceActivity {
  id: string;
  schoolId: string;
  teacherId?: string;
  teacherName: string;
  category: AllowanceCategory;
  programName: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  note?: string;
}

export interface StaffLeaveRecord {
  id: string;
  schoolId: string;
  teacherId?: string;
  teacherName: string;
  kind: LeaveKind;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
}

export type SupervisionType = "야간자율학습" | "급식지도" | "공강지도";

export interface SupervisionSlot {
  id: string;
  schoolId: string;
  type: SupervisionType;
  date: string; // YYYY-MM-DD
  periodLabel: string;
  location: string;
  teacherId: string;
  teacherName: string;
  isHolidayEve: boolean;
  note?: string;
}

export interface SupervisionSwapRequest {
  id: string;
  schoolId: string;
  slotId: string;
  targetSlotId?: string;
  fromTeacherId: string;
  fromTeacherName: string;
  toTeacherId: string;
  toTeacherName: string;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
  resolvedAt?: string;
}

export type RoomCategory = "특별실" | "교과교실" | "공용기자재";

export interface SpecialRoom {
  id: string;
  schoolId: string;
  name: string;
  category: RoomCategory;
  location: string;
  capacity: number;
  managerName: string;
  note?: string;
}

export interface RoomReservation {
  id: string;
  schoolId: string;
  roomId: string;
  date: string; // YYYY-MM-DD
  period: number; // 1~7교시, 8=방과후
  teacherId: string;
  teacherName: string;
  deptOrClass: string;
  purpose: string;
  createdAt: string;
}

export interface GyomusilDatabase {
  school: School;
  orgUnits: OrgUnit[];
  users: StaffUser[];
  collections: Collection[];
  submissions: Submission[];
  notices: StaffNotice[];
  studentBriefings: StudentBriefing[];
  approvalLines: ApprovalLineRule[];
  calendarEvents: CalendarEvent[];
  allowanceConfig: AllowanceConfig;
  allowanceActivities: AllowanceActivity[];
  staffLeaves: StaffLeaveRecord[];
  supervisionSlots: SupervisionSlot[];
  supervisionSwaps: SupervisionSwapRequest[];
  specialRooms: SpecialRoom[];
  roomReservations: RoomReservation[];
}
