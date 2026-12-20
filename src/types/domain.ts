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

// --- Stage 3 Advanced ERP Modules ---

export type ExamRoomType = "HOMEROOM" | "MOVING_ELECTIVE" | "SELF_STUDY";

export interface ExamPlan {
  id: string;
  schoolId: string;
  title: string;
  startDate: string;
  endDate: string;
  proctorsPerRoom: 1 | 2;
  hallwayProctorsPerSlot: number;
  linkedExclusionCollectionId?: string;
}

export interface ExamSessionSlot {
  id: string;
  examPlanId: string;
  date: string; // YYYY-MM-DD
  period: number; // 1~4교시
  grade: string;
  roomName: string;
  roomType: ExamRoomType;
  subjectName: string;
  subjectDept: string;
  homeroomClass?: string;
  examineeCount: number;
  roomDeskCapacity: number;
}

export interface ExamManualExclusion {
  id: string;
  examPlanId: string;
  teacherId: string;
  teacherName: string;
  date: string; // YYYY-MM-DD
  periods: number[];
  reason: string;
}

export interface ExamProctorAssignment {
  slotId: string;
  date: string;
  period: number;
  grade: string;
  roomName: string;
  roomType: ExamRoomType;
  subjectName: string;
  primaryProctorId?: string;
  primaryProctorName?: string;
  secondaryProctorId?: string;
  secondaryProctorName?: string;
  warnings: string[];
}

export interface ExamHallwayAssignment {
  date: string;
  period: number;
  proctorId: string;
  proctorName: string;
  zone: string;
}

export interface ExamFairnessRow {
  teacherId: string;
  teacherName: string;
  mainCount: number;
  subCount: number;
  selfStudyCount: number;
  hallwayCount: number;
  totalCount: number;
}

export interface ExamDeskTransferRow {
  slotId: string;
  date: string;
  period: number;
  roomName: string;
  roomType: ExamRoomType;
  subjectName: string;
  examineeCount: number;
  roomDeskCapacity: number;
  deltaDesks: number;
  actionNote: string;
}

export interface ExamScheduleResult {
  examPlanId: string;
  generatedAt: string;
  assignments: ExamProctorAssignment[];
  hallwayAssignments: ExamHallwayAssignment[];
  fairness: ExamFairnessRow[];
  deskTransferPlan: ExamDeskTransferRow[];
  syncedExclusionsCount: number;
  unassignedWarnings: string[];
}

export type RegulationCategory =
  | "학업성적관리규정"
  | "출결·복무규정"
  | "생활기록부기재요령"
  | "학교생활규정"
  | "예산·행정지침";

export interface RegulationArticle {
  id: string;
  schoolId: string;
  category: RegulationCategory;
  docTitle: string;
  articleNo: string;
  title: string;
  content: string;
  keywords: string[];
  effectiveDate: string;
  updatedBy: string;
  updatedAt: string;
}

// --- Stage 4 Production Infrastructure, Substitutions & Governance ---

export type WeekdayKey = "MON" | "TUE" | "WED" | "THU" | "FRI";

export interface TimetableEntry {
  id: string;
  schoolId: string;
  teacherId: string;
  teacherName: string;
  subjectDept: string;
  weekday: WeekdayKey;
  period: number; // 1~7
  className: string; // e.g. "1-1", "2-3(이동)"
  subjectName: string;
  roomName?: string;
}

export type SubstitutionKind = "SUBSTITUTE" | "SWAP";
export type SubstitutionStatus =
  | "OPEN"
  | "REQUESTED"
  | "ACCEPTED"
  | "COMPLETED"
  | "CANCELLED";

export interface SubstitutionRecord {
  id: string;
  schoolId: string;
  date: string; // YYYY-MM-DD
  weekday: WeekdayKey;
  period: number;
  className: string;
  subjectName: string;
  subjectDept: string;
  absentTeacherId: string;
  absentTeacherName: string;
  absenceReason: string;
  linkedLeaveId?: string;
  kind: SubstitutionKind;
  substituteTeacherId?: string;
  substituteTeacherName?: string;
  swapDate?: string;
  swapPeriod?: number;
  status: SubstitutionStatus;
  linkedAllowanceActivityId?: string;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export type CustomHwpxTemplateKey =
  | "weekly_plan"
  | "performance_plan"
  | "exam_schedule"
  | "substitution_ledger";

export interface CustomHwpxTemplate {
  key: CustomHwpxTemplateKey;
  label: string;
  originalFileName: string;
  storagePath: string;
  sizeBytes: number;
  uploadedBy: string;
  uploadedAt: string;
  detectedPlaceholders: string[];
}

export interface NotificationChannelConfig {
  webhookEnabled: boolean;
  webhookType: "GOOGLE_CHAT" | "SLACK" | "GENERIC";
  webhookUrl: string;
  resendFromEmail: string;
  notifyOnDeadline: boolean;
  notifyOnSubstitution: boolean;
  notifyOnSwap: boolean;
}

export interface AuditLogEntry {
  id: string;
  schoolId: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  targetType: string;
  targetLabel: string;
  detail: string;
  createdAt: string;
}

export interface AcademicYearArchive {
  id: string;
  academicYear: number;
  semester: number;
  archivedAt: string;
  archivedBy: string;
  stats: {
    collections: number;
    submissions: number;
    notices: number;
    allowanceActivities: number;
    supervisionSlots: number;
    examPlans: number;
    substitutions: number;
  };
}

// --- Stage 5 Student Record Cross-Check & High School Credit System Support ---

export type RecordAreaType =
  | "교과세특"
  | "자율활동"
  | "동아리활동"
  | "진로활동"
  | "행동특성"
  | "개인별세특";

export type RecordCheckStatus =
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "READY_FOR_CHECK"
  | "CHECK_1_DONE"
  | "NEEDS_FIX"
  | "APPROVED";

export interface RecordProgressItem {
  id: string;
  schoolId: string;
  grade: string;
  className: string;
  area: RecordAreaType;
  subjectName: string;
  subjectDept: string;
  authorId: string;
  authorName: string;
  totalStudents: number;
  completedStudents: number;
  status: RecordCheckStatus;
  reviewer1Id?: string;
  reviewer1Name?: string;
  reviewer2Id?: string;
  reviewer2Name?: string;
  reviewNote?: string;
  dueDate: string; // YYYY-MM-DD
  updatedAt: string;
}

export type CreditSupportType = "예방지도" | "보충지도";
export type CreditSupportProgramStatus = "PLANNED" | "IN_PROGRESS" | "COMPLETED";
export type CreditSupportSessionStatus = "SCHEDULED" | "DONE" | "CANCELLED";

export interface CreditSupportSession {
  id: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  topic: string;
  attendedCount: number;
  targetCount: number;
  status: CreditSupportSessionStatus;
  linkedAllowanceActivityId?: string;
  note?: string;
}

export interface CreditSupportProgram {
  id: string;
  schoolId: string;
  grade: string;
  subjectName: string;
  subjectDept: string;
  type: CreditSupportType;
  teacherId: string;
  teacherName: string;
  requiredHours: number;
  targetStudentCodes: string[];
  completedStudentCodes: string[];
  status: CreditSupportProgramStatus;
  sessions: CreditSupportSession[];
  createdAt: string;
  updatedAt: string;
}

export interface HandbookTask {
  id: string;
  schoolId: string;
  month: number; // 1~12
  deptName: string;
  title: string;
  description: string;
  linkedPath?: string;
  isOnboarding?: boolean;
  completed: boolean;
  completedBy?: string;
  completedAt?: string;
}

export interface HandoverNote {
  id: string;
  schoolId: string;
  deptName: string;
  roleTag: string;
  title: string;
  content: string;
  tips: string[];
  authorName: string;
  updatedAt: string;
}

export type ClubCategory = "창체동아리" | "자율동아리" | "진로활동";

export interface ClubProgram {
  id: string;
  schoolId: string;
  category: ClubCategory;
  name: string;
  advisorId: string;
  advisorName: string;
  roomName: string;
  memberCount: number;
  plannedHours: number;
  completedHours: number;
  summary: string;
}

export interface FieldTripBus {
  busNo: string;
  classScope: string;
  headcount: number;
  leadTeacherName: string;
  subTeacherName: string;
  safetyOfficerName: string;
}

export interface FieldTripChecklistItem {
  id: string;
  label: string;
  category: "사전답사" | "안전·차량" | "행정·심의";
  done: boolean;
  ownerName?: string;
}

export type FieldTripStatus = "PLANNING" | "APPROVED" | "COMPLETED";

export interface FieldTripPlan {
  id: string;
  schoolId: string;
  title: string;
  grade: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  destination: string;
  totalStudents: number;
  status: FieldTripStatus;
  buses: FieldTripBus[];
  checklist: FieldTripChecklistItem[];
  createdAt: string;
  updatedAt: string;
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
  examPlans: ExamPlan[];
  examSessions: ExamSessionSlot[];
  examManualExclusions: ExamManualExclusion[];
  examResults: ExamScheduleResult[];
  regulations: RegulationArticle[];
  timetableEntries: TimetableEntry[];
  substitutions: SubstitutionRecord[];
  notificationConfig: NotificationChannelConfig;
  customHwpxTemplates: CustomHwpxTemplate[];
  auditLogs: AuditLogEntry[];
  academicYearArchives: AcademicYearArchive[];
  recordProgressItems: RecordProgressItem[];
  creditSupportPrograms: CreditSupportProgram[];
  handbookTasks: HandbookTask[];
  handoverNotes: HandoverNote[];
  clubPrograms: ClubProgram[];
  fieldTrips: FieldTripPlan[];
}
