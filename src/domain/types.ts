export type RoleId =
  | 'operations_admin'
  | 'workflow_designer'
  | 'team_manager'
  | 'requester_demo'
  | 'approver';

export type PermissionKey =
  | 'templates.view'
  | 'templates.edit'
  | 'templates.publish'
  | 'templates.archive'
  | 'forms.edit'
  | 'stages.edit'
  | 'requests.view'
  | 'requests.create'
  | 'requests.approve'
  | 'requests.cancel'
  | 'automation.view'
  | 'automation.edit'
  | 'automation.run'
  | 'approvals.view'
  | 'reports.view'
  | 'reports.export'
  | 'settings.edit'
  | 'data.manage';

export type FieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'select'
  | 'date'
  | 'checkbox';

export type ConditionOperator =
  | 'equals'
  | 'not_equals'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'contains'
  | 'is_checked'
  | 'is_empty'
  | 'is_not_empty';

export interface RuleCondition {
  fieldKey: string;
  operator: ConditionOperator;
  value: string;
}

export interface FormField {
  id: string;
  key: string; // field ID / reference key inside template
  label: string;
  type: FieldType;
  required: boolean;
  defaultValue: string;
  placeholder?: string;
  helpText?: string;
  options: string[]; // for select
  min?: number;
  max?: number;
  unit?: string; // e.g., INR, Days, Units
  visibilityRule?: RuleCondition | null;
  order: number;
}

export interface StageNode {
  id: string;
  key: string;
  name: string;
  assigneeRole: RoleId;
  description: string;
  isInitial: boolean;
  isTerminal: boolean;
  terminalOutcome?: 'approved' | 'rejected' | 'cancelled';
  timeoutHours: number;
  color: 'indigo' | 'lime' | 'sky' | 'amber' | 'rose' | 'slate';
  x: number; // canvas coordinates for SVG stage graph
  y: number;
}

export interface TransitionRule {
  id: string;
  fromStageKey: string;
  toStageKey: string;
  actionLabel: string;
  condition?: RuleCondition | null;
  rejectionPathStageKey?: string;
  requiredRole: RoleId | 'any';
  description?: string;
}

export interface TemplateVersionSnapshot {
  versionNumber: number;
  publishedAt: string;
  publishedBy: string; // staff ID
  notes: string;
  fields: FormField[];
  stages: StageNode[];
  transitions: TransitionRule[];
}

export type TemplateStatus = 'draft' | 'published' | 'archived';

export interface WorkflowTemplate {
  id: string;
  refCode: string; // e.g., WFT-1001
  name: string;
  description: string;
  departmentId: string;
  ownerId: string;
  versionNumber: number;
  status: TemplateStatus;
  category: string;
  fields: FormField[];
  stages: StageNode[];
  transitions: TransitionRule[];
  snapshots: TemplateVersionSnapshot[];
  createdAt: string;
  updatedAt: string;
}

export type RequestStatus =
  | 'draft'
  | 'submitted'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'returned'
  | 'cancelled';

export type RequestPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface RequestInstance {
  id: string;
  refCode: string; // e.g., REQ-2026-101
  title: string;
  templateId: string;
  templateVersionNumber: number;
  snapshot: TemplateVersionSnapshot;
  requesterId: string;
  assigneeId: string;
  assigneeRole: RoleId;
  currentStageKey: string;
  status: RequestStatus;
  priority: RequestPriority;
  dueDate: string; // ISO date YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
  stageEnteredAt: string;
  responses: Record<string, string | number | boolean>;
  overdueFlagged: boolean;
  exceptionNotes?: string;
  archived: boolean;
}

export type AuditOutcome =
  | 'submitted'
  | 'approved'
  | 'rejected'
  | 'returned'
  | 'escalated'
  | 'cancelled'
  | 'auto_flagged'
  | 'comment'
  | 'published'
  | 'config_change';

export interface ApprovalAuditEntry {
  id: string;
  refCode: string; // AUD-5001
  instanceId?: string;
  instanceRef?: string;
  templateId?: string;
  templateName: string;
  action: string;
  fromStage?: string;
  toStage?: string;
  reviewerId: string;
  reviewerRole: RoleId;
  comment: string;
  timestamp: string;
  stageDurationHours: number;
  outcome: AuditOutcome;
  exception: boolean;
  period: string; // YYYY-MM
}

export type AutomationTriggerType =
  | 'on_submit'
  | 'on_stage_enter'
  | 'on_approve'
  | 'on_reject'
  | 'deadline_scan'
  | 'manual_test';

export type AutomationActionType =
  | 'assign_role'
  | 'set_priority'
  | 'flag_overdue'
  | 'add_notice'
  | 'escalate_role'
  | 'record_exception';

export interface AutomationRule {
  id: string;
  refCode: string; // AUT-3001
  name: string;
  description: string;
  triggerType: AutomationTriggerType;
  templateId: string | 'all';
  condition?: RuleCondition | null;
  actionType: AutomationActionType;
  targetValue: string; // role ID, priority, or notice text
  timerLabel: string; // e.g., "Startup scan", "SLA > 48h", "Immediate on event"
  enabled: boolean;
  lastRunAt?: string;
  runCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AutomationRunLog {
  id: string;
  refCode: string; // RUN-9001
  ruleId: string;
  ruleName: string;
  triggerType: AutomationTriggerType;
  instanceId?: string;
  instanceRef?: string;
  outcome: 'executed' | 'skipped' | 'no_match' | 'error';
  summary: string;
  timestamp: string;
  simulated: true;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  location: string; // Tamil Nadu fictional office labels
  headId: string;
}

export interface StaffMember {
  id: string;
  alias: string;
  name: string;
  email: string; // synthetic demo address
  phone: string; // fictional Indian format
  role: RoleId;
  departmentId: string;
  title: string;
}

export interface AppNotice {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'success' | 'danger';
  createdAt: string;
  read: boolean;
  linkTo?: string;
}

export interface AppSettings {
  companyName: string;
  productLabel: string;
  tagline: string;
  address: string;
  city: string;
  state: string;
  contactEmail: string;
  contactPhone: string;
  gstLabel: string;
  currency: 'INR' | 'USD';
  dateFormat: 'dd MMM yyyy' | 'yyyy-MM-dd' | 'dd/MM/yyyy';
  defaultSlaHours: number;
  workingHours: string;
  templatePrefix: string;
  requestPrefix: string;
  rulePrefix: string;
  auditPrefix: string;
  notifyOnOverdue: boolean;
  notifyOnApproval: boolean;
  notifyOnAutomation: boolean;
  printFooterNote: string;
  theme: 'light' | 'dark';
}

export interface WorkflowXData {
  schemaVersion: number;
  departments: Department[];
  staff: StaffMember[];
  templates: WorkflowTemplate[];
  requests: RequestInstance[];
  auditLogs: ApprovalAuditEntry[];
  automationRules: AutomationRule[];
  runLogs: AutomationRunLog[];
  notices: AppNotice[];
  settings: AppSettings;
  activeRole: RoleId;
  activeUserId: string;
  lastStartupScanAt?: string;
}
