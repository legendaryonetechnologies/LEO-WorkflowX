import { create } from 'zustand';
import { createSeedData, SCHEMA_VERSION } from '../data/seedData';
import { hasPermission } from '../domain/permissions';
import {
  canPublishTemplate,
  computeHoursBetween,
  evaluateCondition,
  isRequestOverdue,
  validateFormResponses,
} from '../domain/rulesEngine';
import { backupDataSchema } from '../domain/validation';
import type {
  AppNotice,
  AppSettings,
  ApprovalAuditEntry,
  AutomationRule,
  AutomationRunLog,
  AutomationTriggerType,
  FormField,
  RequestInstance,
  RequestPriority,
  RoleId,
  StageNode,
  TemplateVersionSnapshot,
  TransitionRule,
  WorkflowTemplate,
  WorkflowXData,
} from '../domain/types';
import { generateId, nextRefCode } from '../lib/utils';

export const STORAGE_KEY = 'leo_workflowx_state_v1';

export interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

function loadInitialState(): WorkflowXData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createSeedData();
    }
    const parsed = JSON.parse(raw);
    const validated = backupDataSchema.safeParse(parsed);
    if (!validated.success) {
      console.warn('LEO WorkflowX: Stored state invalid, falling back to seed data.');
      return createSeedData();
    }
    return parsed as WorkflowXData;
  } catch {
    return createSeedData();
  }
}

function persistState(data: WorkflowXData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('LEO WorkflowX: Failed to persist state to localStorage', err);
  }
}

interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  type: 'success' | 'error' | 'info' | 'warning';
}

interface WorkflowStore extends WorkflowXData {
  toasts: ToastMessage[];
  addToast: (title: string, type?: ToastMessage['type'], description?: string) => void;
  dismissToast: (id: string) => void;

  // Role & Theme
  setActiveRole: (role: RoleId) => void;
  toggleTheme: () => void;

  // Templates
  createTemplate: (input: {
    name: string;
    description: string;
    departmentId: string;
    category: string;
    ownerId?: string;
  }) => ActionResult<WorkflowTemplate>;
  updateTemplate: (id: string, patch: Partial<Pick<WorkflowTemplate, 'name' | 'description' | 'departmentId' | 'category' | 'ownerId'>>) => ActionResult;
  duplicateTemplate: (id: string) => ActionResult<WorkflowTemplate>;
  publishTemplate: (id: string, notes?: string) => ActionResult;
  archiveTemplate: (id: string) => ActionResult;
  restoreTemplate: (id: string) => ActionResult;

  // Form Builder
  addFormField: (templateId: string, field: Omit<FormField, 'id' | 'order'>) => ActionResult<FormField>;
  updateFormField: (templateId: string, fieldId: string, patch: Partial<FormField>) => ActionResult;
  deleteFormField: (templateId: string, fieldId: string) => ActionResult;
  reorderFormField: (templateId: string, fieldId: string, direction: 'up' | 'down') => ActionResult;

  // Stage & Transition Designer
  addStage: (templateId: string, stage: Omit<StageNode, 'id'>) => ActionResult<StageNode>;
  updateStage: (templateId: string, stageId: string, patch: Partial<StageNode>) => ActionResult;
  deleteStage: (templateId: string, stageId: string) => ActionResult;
  addTransition: (templateId: string, transition: Omit<TransitionRule, 'id'>) => ActionResult<TransitionRule>;
  updateTransition: (templateId: string, transitionId: string, patch: Partial<TransitionRule>) => ActionResult;
  deleteTransition: (templateId: string, transitionId: string) => ActionResult;

  // Requests
  createRequest: (input: {
    templateId: string;
    title: string;
    priority: RequestPriority;
    dueDate: string;
    responses: Record<string, string | number | boolean>;
  }) => ActionResult<RequestInstance>;
  performTransition: (instanceId: string, transitionId: string, comment: string) => ActionResult;
  addRequestComment: (instanceId: string, comment: string) => ActionResult;
  cancelRequest: (instanceId: string, reason: string) => ActionResult;
  archiveRequest: (instanceId: string, archived: boolean) => ActionResult;

  // Automation
  createAutomationRule: (rule: Omit<AutomationRule, 'id' | 'refCode' | 'runCount' | 'createdAt' | 'updatedAt' | 'lastRunAt'>) => ActionResult<AutomationRule>;
  updateAutomationRule: (id: string, patch: Partial<AutomationRule>) => ActionResult;
  deleteAutomationRule: (id: string) => ActionResult;
  toggleAutomationRule: (id: string) => ActionResult;
  runDeadlineScan: () => ActionResult<{ flagged: number; logsAdded: number }>;
  testAutomationRule: (ruleId: string, instanceId: string) => ActionResult;

  // Notices & Settings
  markNoticeRead: (id: string) => void;
  markAllNoticesRead: () => void;
  updateSettings: (patch: Partial<AppSettings>) => ActionResult;
  addDepartment: (dept: { code: string; name: string; location: string; headId: string }) => ActionResult;

  // Data Management
  importBackupJson: (jsonText: string) => ActionResult<{ templates: number; requests: number }>;
  resetDemoData: () => void;
}

function runAutomationForEvent(
  state: WorkflowXData,
  trigger: AutomationTriggerType,
  instance: RequestInstance,
  nowIso: string
): {
  updatedInstance: RequestInstance;
  updatedRules: AutomationRule[];
  newRunLogs: AutomationRunLog[];
  newNotices: AppNotice[];
} {
  let req = { ...instance };
  const newRunLogs: AutomationRunLog[] = [];
  const newNotices: AppNotice[] = [];
  const existingRunRefs = state.runLogs.map((r) => r.refCode);

  const updatedRules = state.automationRules.map((rule) => {
    if (!rule.enabled || rule.triggerType !== trigger) return rule;
    if (rule.templateId !== 'all' && rule.templateId !== req.templateId) return rule;

    const matched = evaluateCondition(rule.condition, req.responses);
    const refCode = nextRefCode('RUN', [...existingRunRefs, ...newRunLogs.map((l) => l.refCode)], 9001);

    if (!matched) {
      newRunLogs.push({
        id: generateId('run'),
        refCode,
        ruleId: rule.id,
        ruleName: rule.name,
        triggerType: trigger,
        instanceId: req.id,
        instanceRef: req.refCode,
        outcome: 'no_match',
        summary: `Condition did not match for ${req.refCode}.`,
        timestamp: nowIso,
        simulated: true,
      });
      return { ...rule, lastRunAt: nowIso };
    }

    let summary = '';
    switch (rule.actionType) {
      case 'set_priority': {
        const p = rule.targetValue as RequestPriority;
        if (['low', 'medium', 'high', 'urgent'].includes(p)) {
          req = { ...req, priority: p };
          summary = `Priority set to "${p}" on ${req.refCode}.`;
        } else {
          summary = `Skipped invalid priority "${rule.targetValue}".`;
        }
        break;
      }
      case 'assign_role': {
        const role = rule.targetValue as RoleId;
        const staffForRole = state.staff.find((s) => s.role === role);
        req = {
          ...req,
          assigneeRole: role,
          assigneeId: staffForRole?.id ?? req.assigneeId,
        };
        summary = `Assigned role "${role}"${staffForRole ? ` (${staffForRole.name})` : ''} to ${req.refCode}.`;
        break;
      }
      case 'escalate_role': {
        const role = rule.targetValue as RoleId;
        const staffForRole = state.staff.find((s) => s.role === role);
        req = {
          ...req,
          assigneeRole: role,
          assigneeId: staffForRole?.id ?? req.assigneeId,
          priority: req.priority === 'low' ? 'high' : 'urgent',
        };
        summary = `Escalated ${req.refCode} to "${role}" and elevated priority.`;
        break;
      }
      case 'flag_overdue': {
        req = { ...req, overdueFlagged: true };
        summary = `Marked ${req.refCode} overdue via rule "${rule.name}".`;
        break;
      }
      case 'record_exception': {
        req = {
          ...req,
          exceptionNotes: req.exceptionNotes
            ? `${req.exceptionNotes} | ${rule.targetValue}`
            : rule.targetValue,
        };
        summary = `Recorded exception note on ${req.refCode}.`;
        break;
      }
      case 'add_notice': {
        newNotices.push({
          id: generateId('ntc'),
          title: `Rule: ${rule.name}`,
          message: `${rule.targetValue} (${req.refCode})`,
          severity: 'warning',
          createdAt: nowIso,
          read: false,
          linkTo: `/requests/${req.id}`,
        });
        summary = `Created local notice for ${req.refCode}.`;
        break;
      }
      default:
        summary = `Rule "${rule.name}" executed (local demo).`;
    }

    newRunLogs.push({
      id: generateId('run'),
      refCode,
      ruleId: rule.id,
      ruleName: rule.name,
      triggerType: trigger,
      instanceId: req.id,
      instanceRef: req.refCode,
      outcome: 'executed',
      summary,
      timestamp: nowIso,
      simulated: true,
    });

    return {
      ...rule,
      lastRunAt: nowIso,
      runCount: rule.runCount + 1,
      updatedAt: nowIso,
    };
  });

  return { updatedInstance: req, updatedRules, newRunLogs, newNotices };
}

function extractPersistable(state: WorkflowStore): WorkflowXData {
  return {
    schemaVersion: SCHEMA_VERSION,
    departments: state.departments,
    staff: state.staff,
    templates: state.templates,
    requests: state.requests,
    auditLogs: state.auditLogs,
    automationRules: state.automationRules,
    runLogs: state.runLogs,
    notices: state.notices,
    settings: state.settings,
    activeRole: state.activeRole,
    activeUserId: state.activeUserId,
    lastStartupScanAt: state.lastStartupScanAt,
  };
}

const initial = loadInitialState();

export const useWorkflowStore = create<WorkflowStore>((set, get) => ({
  ...initial,
  toasts: [],

  addToast: (title, type = 'info', description) => {
    const id = generateId('toast');
    set((s) => ({ toasts: [...s.toasts, { id, title, description, type }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 3800);
  },

  dismissToast: (id) => {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },

  setActiveRole: (role) => {
    set((s) => {
      const match = s.staff.find((m) => m.role === role);
      const next = {
        ...s,
        activeRole: role,
        activeUserId: match?.id ?? s.activeUserId,
      };
      persistState(extractPersistable(next));
      return { activeRole: role, activeUserId: next.activeUserId };
    });
  },

  toggleTheme: () => {
    set((s) => {
      const nextTheme: 'light' | 'dark' = s.settings.theme === 'dark' ? 'light' : 'dark';
      const settings = { ...s.settings, theme: nextTheme };
      const next = { ...s, settings };
      persistState(extractPersistable(next));
      return { settings };
    });
  },

  createTemplate: (input) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'templates.edit')) {
      return { ok: false, error: 'Current role cannot create or edit workflow templates.' };
    }
    if (!input.name.trim()) {
      return { ok: false, error: 'Template name is required.' };
    }
    const now = new Date().toISOString();
    const refCode = nextRefCode(s.settings.templatePrefix, s.templates.map((t) => t.refCode), 1001);
    const tpl: WorkflowTemplate = {
      id: generateId('tpl'),
      refCode,
      name: input.name.trim(),
      description: input.description.trim(),
      departmentId: input.departmentId,
      ownerId: input.ownerId ?? s.activeUserId,
      versionNumber: 1,
      status: 'draft',
      category: input.category || 'Operations',
      fields: [
        {
          id: generateId('fld'),
          key: 'summary',
          label: 'Request Summary',
          type: 'text',
          required: true,
          defaultValue: '',
          placeholder: 'Describe this request briefly',
          options: [],
          order: 1,
        },
      ],
      stages: [
        {
          id: generateId('stg'),
          key: 'submitted',
          name: 'Submitted',
          assigneeRole: 'team_manager',
          description: 'Initial intake review stage.',
          isInitial: true,
          isTerminal: false,
          timeoutHours: s.settings.defaultSlaHours,
          color: 'indigo',
          x: 100,
          y: 140,
        },
        {
          id: generateId('stg'),
          key: 'approved',
          name: 'Approved',
          assigneeRole: 'approver',
          description: 'Approved completion stage.',
          isInitial: false,
          isTerminal: true,
          terminalOutcome: 'approved',
          timeoutHours: 0,
          color: 'lime',
          x: 420,
          y: 80,
        },
        {
          id: generateId('stg'),
          key: 'rejected',
          name: 'Rejected',
          assigneeRole: 'approver',
          description: 'Declined terminal stage.',
          isInitial: false,
          isTerminal: true,
          terminalOutcome: 'rejected',
          timeoutHours: 0,
          color: 'rose',
          x: 420,
          y: 220,
        },
      ],
      transitions: [
        {
          id: generateId('tr'),
          fromStageKey: 'submitted',
          toStageKey: 'approved',
          actionLabel: 'Approve',
          requiredRole: 'approver',
          rejectionPathStageKey: 'rejected',
        },
        {
          id: generateId('tr'),
          fromStageKey: 'submitted',
          toStageKey: 'rejected',
          actionLabel: 'Reject',
          requiredRole: 'approver',
        },
      ],
      snapshots: [],
      createdAt: now,
      updatedAt: now,
    };

    const templates = [tpl, ...s.templates];
    const next = { ...s, templates };
    persistState(extractPersistable(next));
    set({ templates });
    return { ok: true, data: tpl };
  },

  updateTemplate: (id, patch) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'templates.edit')) {
      return { ok: false, error: 'Current role cannot edit templates.' };
    }
    const now = new Date().toISOString();
    const templates = s.templates.map((t) =>
      t.id === id ? { ...t, ...patch, updatedAt: now } : t
    );
    const next = { ...s, templates };
    persistState(extractPersistable(next));
    set({ templates });
    return { ok: true };
  },

  duplicateTemplate: (id) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'templates.edit')) {
      return { ok: false, error: 'Current role cannot duplicate templates.' };
    }
    const src = s.templates.find((t) => t.id === id);
    if (!src) return { ok: false, error: 'Template not found.' };
    const now = new Date().toISOString();
    const refCode = nextRefCode(s.settings.templatePrefix, s.templates.map((t) => t.refCode), 1001);
    const copy: WorkflowTemplate = {
      ...JSON.parse(JSON.stringify(src)),
      id: generateId('tpl'),
      refCode,
      name: `${src.name} (Copy)`,
      versionNumber: 1,
      status: 'draft',
      snapshots: [],
      createdAt: now,
      updatedAt: now,
    };
    const templates = [copy, ...s.templates];
    const next = { ...s, templates };
    persistState(extractPersistable(next));
    set({ templates });
    return { ok: true, data: copy };
  },

  publishTemplate: (id, notes) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'templates.publish')) {
      return { ok: false, error: 'Current role cannot publish workflow versions.' };
    }
    const tpl = s.templates.find((t) => t.id === id);
    if (!tpl) return { ok: false, error: 'Template not found.' };

    const validation = canPublishTemplate(tpl);
    if (!validation.valid) {
      return { ok: false, error: validation.errors.join(' ') };
    }

    const now = new Date().toISOString();
    const nextVer = tpl.snapshots.length === 0 ? tpl.versionNumber : tpl.versionNumber + 1;
    const snapshot: TemplateVersionSnapshot = {
      versionNumber: nextVer,
      publishedAt: now,
      publishedBy: s.activeUserId,
      notes: notes?.trim() || `Published v${nextVer} snapshot.`,
      fields: JSON.parse(JSON.stringify(tpl.fields)),
      stages: JSON.parse(JSON.stringify(tpl.stages)),
      transitions: JSON.parse(JSON.stringify(tpl.transitions)),
    };

    const templates = s.templates.map((t) =>
      t.id === id
        ? {
            ...t,
            status: 'published' as const,
            versionNumber: nextVer,
            snapshots: [...t.snapshots, snapshot],
            updatedAt: now,
          }
        : t
    );

    const auditEntry: ApprovalAuditEntry = {
      id: generateId('aud'),
      refCode: nextRefCode(s.settings.auditPrefix, s.auditLogs.map((a) => a.refCode), 5001),
      templateId: tpl.id,
      templateName: tpl.name,
      action: `Published Version ${nextVer}`,
      reviewerId: s.activeUserId,
      reviewerRole: s.activeRole,
      comment: snapshot.notes,
      timestamp: now,
      stageDurationHours: 0,
      outcome: 'published',
      exception: false,
      period: now.slice(0, 7),
    };
    const auditLogs = [auditEntry, ...s.auditLogs];
    const next = { ...s, templates, auditLogs };
    persistState(extractPersistable(next));
    set({ templates, auditLogs });
    return { ok: true };
  },

  archiveTemplate: (id) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'templates.archive')) {
      return { ok: false, error: 'Current role cannot archive templates.' };
    }
    const templates = s.templates.map((t) =>
      t.id === id ? { ...t, status: 'archived' as const, updatedAt: new Date().toISOString() } : t
    );
    const next = { ...s, templates };
    persistState(extractPersistable(next));
    set({ templates });
    return { ok: true };
  },

  restoreTemplate: (id) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'templates.archive')) {
      return { ok: false, error: 'Current role cannot restore templates.' };
    }
    const templates = s.templates.map((t) =>
      t.id === id
        ? {
            ...t,
            status: (t.snapshots.length > 0 ? 'published' : 'draft') as WorkflowTemplate['status'],
            updatedAt: new Date().toISOString(),
          }
        : t
    );
    const next = { ...s, templates };
    persistState(extractPersistable(next));
    set({ templates });
    return { ok: true };
  },

  addFormField: (templateId, field) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'forms.edit')) {
      return { ok: false, error: 'Current role cannot edit form schemas.' };
    }
    const tpl = s.templates.find((t) => t.id === templateId);
    if (!tpl) return { ok: false, error: 'Template not found.' };
    if (tpl.fields.some((f) => f.key === field.key)) {
      return { ok: false, error: `Field key "${field.key}" already exists in this template.` };
    }
    const created: FormField = {
      ...field,
      id: generateId('fld'),
      order: tpl.fields.length + 1,
    };
    const templates = s.templates.map((t) =>
      t.id === templateId
        ? { ...t, fields: [...t.fields, created], updatedAt: new Date().toISOString() }
        : t
    );
    const next = { ...s, templates };
    persistState(extractPersistable(next));
    set({ templates });
    return { ok: true, data: created };
  },

  updateFormField: (templateId, fieldId, patch) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'forms.edit')) {
      return { ok: false, error: 'Current role cannot edit form schemas.' };
    }
    const tpl = s.templates.find((t) => t.id === templateId);
    if (!tpl) return { ok: false, error: 'Template not found.' };
    if (patch.key && tpl.fields.some((f) => f.id !== fieldId && f.key === patch.key)) {
      return { ok: false, error: `Field key "${patch.key}" is already used.` };
    }
    const templates = s.templates.map((t) =>
      t.id === templateId
        ? {
            ...t,
            fields: t.fields.map((f) => (f.id === fieldId ? { ...f, ...patch } : f)),
            updatedAt: new Date().toISOString(),
          }
        : t
    );
    const next = { ...s, templates };
    persistState(extractPersistable(next));
    set({ templates });
    return { ok: true };
  },

  deleteFormField: (templateId, fieldId) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'forms.edit')) {
      return { ok: false, error: 'Current role cannot edit form schemas.' };
    }
    const templates = s.templates.map((t) => {
      if (t.id !== templateId) return t;
      const filtered = t.fields
        .filter((f) => f.id !== fieldId)
        .map((f, idx) => ({ ...f, order: idx + 1 }));
      return { ...t, fields: filtered, updatedAt: new Date().toISOString() };
    });
    const next = { ...s, templates };
    persistState(extractPersistable(next));
    set({ templates });
    return { ok: true };
  },

  reorderFormField: (templateId, fieldId, direction) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'forms.edit')) {
      return { ok: false, error: 'Current role cannot reorder form fields.' };
    }
    const templates = s.templates.map((t) => {
      if (t.id !== templateId) return t;
      const list = [...t.fields].sort((a, b) => a.order - b.order);
      const idx = list.findIndex((f) => f.id === fieldId);
      if (idx === -1) return t;
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= list.length) return t;
      [list[idx], list[swapIdx]] = [list[swapIdx], list[idx]];
      const reindexed = list.map((f, i) => ({ ...f, order: i + 1 }));
      return { ...t, fields: reindexed, updatedAt: new Date().toISOString() };
    });
    const next = { ...s, templates };
    persistState(extractPersistable(next));
    set({ templates });
    return { ok: true };
  },

  addStage: (templateId, stage) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'stages.edit')) {
      return { ok: false, error: 'Current role cannot edit stages.' };
    }
    const tpl = s.templates.find((t) => t.id === templateId);
    if (!tpl) return { ok: false, error: 'Template not found.' };
    if (tpl.stages.some((st) => st.key === stage.key)) {
      return { ok: false, error: `Stage key "${stage.key}" already exists.` };
    }
    const created: StageNode = { ...stage, id: generateId('stg') };
    const templates = s.templates.map((t) =>
      t.id === templateId
        ? {
            ...t,
            stages: [
              ...t.stages.map((st) => (created.isInitial ? { ...st, isInitial: false } : st)),
              created,
            ],
            updatedAt: new Date().toISOString(),
          }
        : t
    );
    const next = { ...s, templates };
    persistState(extractPersistable(next));
    set({ templates });
    return { ok: true, data: created };
  },

  updateStage: (templateId, stageId, patch) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'stages.edit')) {
      return { ok: false, error: 'Current role cannot edit stages.' };
    }
    const templates = s.templates.map((t) => {
      if (t.id !== templateId) return t;
      return {
        ...t,
        stages: t.stages.map((st) => {
          if (st.id === stageId) return { ...st, ...patch };
          if (patch.isInitial) return { ...st, isInitial: false };
          return st;
        }),
        updatedAt: new Date().toISOString(),
      };
    });
    const next = { ...s, templates };
    persistState(extractPersistable(next));
    set({ templates });
    return { ok: true };
  },

  deleteStage: (templateId, stageId) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'stages.edit')) {
      return { ok: false, error: 'Current role cannot delete stages.' };
    }
    const tpl = s.templates.find((t) => t.id === templateId);
    if (!tpl) return { ok: false, error: 'Template not found.' };
    const target = tpl.stages.find((st) => st.id === stageId);
    if (!target) return { ok: false, error: 'Stage not found.' };
    const templates = s.templates.map((t) =>
      t.id === templateId
        ? {
            ...t,
            stages: t.stages.filter((st) => st.id !== stageId),
            transitions: t.transitions.filter(
              (tr) => tr.fromStageKey !== target.key && tr.toStageKey !== target.key
            ),
            updatedAt: new Date().toISOString(),
          }
        : t
    );
    const next = { ...s, templates };
    persistState(extractPersistable(next));
    set({ templates });
    return { ok: true };
  },

  addTransition: (templateId, transition) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'stages.edit')) {
      return { ok: false, error: 'Current role cannot edit transitions.' };
    }
    const created: TransitionRule = { ...transition, id: generateId('tr') };
    const templates = s.templates.map((t) =>
      t.id === templateId
        ? { ...t, transitions: [...t.transitions, created], updatedAt: new Date().toISOString() }
        : t
    );
    const next = { ...s, templates };
    persistState(extractPersistable(next));
    set({ templates });
    return { ok: true, data: created };
  },

  updateTransition: (templateId, transitionId, patch) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'stages.edit')) {
      return { ok: false, error: 'Current role cannot edit transitions.' };
    }
    const templates = s.templates.map((t) =>
      t.id === templateId
        ? {
            ...t,
            transitions: t.transitions.map((tr) =>
              tr.id === transitionId ? { ...tr, ...patch } : tr
            ),
            updatedAt: new Date().toISOString(),
          }
        : t
    );
    const next = { ...s, templates };
    persistState(extractPersistable(next));
    set({ templates });
    return { ok: true };
  },

  deleteTransition: (templateId, transitionId) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'stages.edit')) {
      return { ok: false, error: 'Current role cannot delete transitions.' };
    }
    const templates = s.templates.map((t) =>
      t.id === templateId
        ? {
            ...t,
            transitions: t.transitions.filter((tr) => tr.id !== transitionId),
            updatedAt: new Date().toISOString(),
          }
        : t
    );
    const next = { ...s, templates };
    persistState(extractPersistable(next));
    set({ templates });
    return { ok: true };
  },

  createRequest: (input) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'requests.create')) {
      return { ok: false, error: 'Current role cannot create or submit requests.' };
    }
    const tpl = s.templates.find((t) => t.id === input.templateId);
    if (!tpl || tpl.status !== 'published' || tpl.snapshots.length === 0) {
      return { ok: false, error: 'Select a published workflow template with a valid snapshot.' };
    }
    const snapshot = tpl.snapshots[tpl.snapshots.length - 1];
    const fieldErrors = validateFormResponses(snapshot.fields, input.responses);
    if (Object.keys(fieldErrors).length > 0) {
      const firstErr = Object.values(fieldErrors)[0];
      return { ok: false, error: firstErr };
    }
    const initialStage = snapshot.stages.find((st) => st.isInitial) ?? snapshot.stages[0];
    if (!initialStage) {
      return { ok: false, error: 'Published snapshot has no initial stage.' };
    }

    const now = new Date().toISOString();
    const assignee = s.staff.find((m) => m.role === initialStage.assigneeRole) ?? s.staff[0];
    const refCode = nextRefCode(s.settings.requestPrefix, s.requests.map((r) => r.refCode), 101);

    let instance: RequestInstance = {
      id: generateId('req'),
      refCode,
      title: input.title.trim() || `${tpl.name} — ${refCode}`,
      templateId: tpl.id,
      templateVersionNumber: snapshot.versionNumber,
      snapshot: JSON.parse(JSON.stringify(snapshot)),
      requesterId: s.activeUserId,
      assigneeId: assignee.id,
      assigneeRole: initialStage.assigneeRole,
      currentStageKey: initialStage.key,
      status: 'submitted',
      priority: input.priority,
      dueDate: input.dueDate,
      createdAt: now,
      updatedAt: now,
      stageEnteredAt: now,
      responses: { ...input.responses },
      overdueFlagged: false,
      archived: false,
    };

    const autoRes = runAutomationForEvent(s, 'on_submit', instance, now);
    instance = autoRes.updatedInstance;

    const auditEntry: ApprovalAuditEntry = {
      id: generateId('aud'),
      refCode: nextRefCode(s.settings.auditPrefix, s.auditLogs.map((a) => a.refCode), 5001),
      instanceId: instance.id,
      instanceRef: instance.refCode,
      templateId: tpl.id,
      templateName: tpl.name,
      action: 'Submitted',
      toStage: initialStage.name,
      reviewerId: s.activeUserId,
      reviewerRole: s.activeRole,
      comment: `Request submitted against ${tpl.refCode} v${snapshot.versionNumber}.`,
      timestamp: now,
      stageDurationHours: 0,
      outcome: 'submitted',
      exception: false,
      period: now.slice(0, 7),
    };

    const requests = [instance, ...s.requests];
    const auditLogs = [auditEntry, ...s.auditLogs];
    const automationRules = autoRes.updatedRules;
    const runLogs = [...autoRes.newRunLogs, ...s.runLogs];
    const notices = [...autoRes.newNotices, ...s.notices];

    const next = { ...s, requests, auditLogs, automationRules, runLogs, notices };
    persistState(extractPersistable(next));
    set({ requests, auditLogs, automationRules, runLogs, notices });
    return { ok: true, data: instance };
  },

  performTransition: (instanceId, transitionId, comment) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'requests.approve')) {
      return { ok: false, error: 'Current role is not permitted to perform approval transitions.' };
    }
    const inst = s.requests.find((r) => r.id === instanceId);
    if (!inst) return { ok: false, error: 'Request not found.' };
    if (inst.archived) return { ok: false, error: 'Cannot transition an archived request.' };

    const tr = inst.snapshot.transitions.find((t) => t.id === transitionId);
    if (!tr || tr.fromStageKey !== inst.currentStageKey) {
      return { ok: false, error: 'Transition is not legal from the current stage.' };
    }
    if (!evaluateCondition(tr.condition, inst.responses)) {
      return { ok: false, error: 'Transition condition is not satisfied by current field values.' };
    }
    if (tr.requiredRole !== 'any' && s.activeRole !== 'operations_admin' && tr.requiredRole !== s.activeRole) {
      return { ok: false, error: `This action requires role "${tr.requiredRole.replace('_', ' ')}".` };
    }

    const fromStage = inst.snapshot.stages.find((st) => st.key === inst.currentStageKey);
    const toStage = inst.snapshot.stages.find((st) => st.key === tr.toStageKey);
    if (!toStage) return { ok: false, error: 'Destination stage missing from snapshot.' };

    const now = new Date().toISOString();
    const durationHrs = computeHoursBetween(inst.stageEnteredAt, now);
    const isRejected = toStage.terminalOutcome === 'rejected';
    const isApproved = toStage.terminalOutcome === 'approved';
    const nextStatus: RequestInstance['status'] = isApproved
      ? 'approved'
      : isRejected
      ? 'rejected'
      : 'in_review';
    const assignee = s.staff.find((m) => m.role === toStage.assigneeRole) ?? s.staff[0];

    let updatedReq: RequestInstance = {
      ...inst,
      currentStageKey: toStage.key,
      status: nextStatus,
      assigneeId: assignee.id,
      assigneeRole: toStage.assigneeRole,
      updatedAt: now,
      stageEnteredAt: now,
      overdueFlagged: toStage.isTerminal ? false : inst.overdueFlagged,
    };

    const eventTrigger: AutomationTriggerType = isRejected
      ? 'on_reject'
      : isApproved
      ? 'on_approve'
      : 'on_stage_enter';
    const autoRes = runAutomationForEvent(s, eventTrigger, updatedReq, now);
    updatedReq = autoRes.updatedInstance;

    const tplName = s.templates.find((t) => t.id === inst.templateId)?.name ?? 'Workflow';
    const auditEntry: ApprovalAuditEntry = {
      id: generateId('aud'),
      refCode: nextRefCode(s.settings.auditPrefix, s.auditLogs.map((a) => a.refCode), 5001),
      instanceId: inst.id,
      instanceRef: inst.refCode,
      templateId: inst.templateId,
      templateName: tplName,
      action: tr.actionLabel,
      fromStage: fromStage?.name ?? inst.currentStageKey,
      toStage: toStage.name,
      reviewerId: s.activeUserId,
      reviewerRole: s.activeRole,
      comment: comment.trim() || `${tr.actionLabel} executed.`,
      timestamp: now,
      stageDurationHours: durationHrs,
      outcome: isRejected ? 'rejected' : 'approved',
      exception: Boolean(fromStage && fromStage.timeoutHours > 0 && durationHrs > fromStage.timeoutHours),
      period: now.slice(0, 7),
    };

    const requests = s.requests.map((r) => (r.id === instanceId ? updatedReq : r));
    const auditLogs = [auditEntry, ...s.auditLogs];
    const automationRules = autoRes.updatedRules;
    const runLogs = [...autoRes.newRunLogs, ...s.runLogs];
    const notices = [...autoRes.newNotices, ...s.notices];

    if (s.settings.notifyOnApproval && toStage.isTerminal) {
      notices.unshift({
        id: generateId('ntc'),
        title: `${inst.refCode} ${isApproved ? 'Approved' : 'Rejected'}`,
        message: `${inst.title} moved to ${toStage.name}.`,
        severity: isApproved ? 'success' : 'warning',
        createdAt: now,
        read: false,
        linkTo: `/requests/${inst.id}`,
      });
    }

    const next = { ...s, requests, auditLogs, automationRules, runLogs, notices };
    persistState(extractPersistable(next));
    set({ requests, auditLogs, automationRules, runLogs, notices });
    return { ok: true };
  },

  addRequestComment: (instanceId, comment) => {
    const s = get();
    if (!comment.trim()) return { ok: false, error: 'Comment cannot be empty.' };
    const inst = s.requests.find((r) => r.id === instanceId);
    if (!inst) return { ok: false, error: 'Request not found.' };
    const now = new Date().toISOString();
    const tplName = s.templates.find((t) => t.id === inst.templateId)?.name ?? 'Workflow';
    const stageName = inst.snapshot.stages.find((st) => st.key === inst.currentStageKey)?.name ?? inst.currentStageKey;
    const auditEntry: ApprovalAuditEntry = {
      id: generateId('aud'),
      refCode: nextRefCode(s.settings.auditPrefix, s.auditLogs.map((a) => a.refCode), 5001),
      instanceId: inst.id,
      instanceRef: inst.refCode,
      templateId: inst.templateId,
      templateName: tplName,
      action: 'Comment Added',
      fromStage: stageName,
      toStage: stageName,
      reviewerId: s.activeUserId,
      reviewerRole: s.activeRole,
      comment: comment.trim(),
      timestamp: now,
      stageDurationHours: 0,
      outcome: 'comment',
      exception: false,
      period: now.slice(0, 7),
    };
    const auditLogs = [auditEntry, ...s.auditLogs];
    const next = { ...s, auditLogs };
    persistState(extractPersistable(next));
    set({ auditLogs });
    return { ok: true };
  },

  cancelRequest: (instanceId, reason) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'requests.cancel')) {
      return { ok: false, error: 'Current role cannot cancel requests.' };
    }
    const inst = s.requests.find((r) => r.id === instanceId);
    if (!inst) return { ok: false, error: 'Request not found.' };
    if (inst.status === 'approved' || inst.status === 'rejected' || inst.status === 'cancelled') {
      return { ok: false, error: 'Closed requests cannot be cancelled.' };
    }
    const now = new Date().toISOString();
    const durationHrs = computeHoursBetween(inst.stageEnteredAt, now);
    const requests = s.requests.map((r) =>
      r.id === instanceId
        ? { ...r, status: 'cancelled' as const, overdueFlagged: false, updatedAt: now }
        : r
    );
    const tplName = s.templates.find((t) => t.id === inst.templateId)?.name ?? 'Workflow';
    const auditEntry: ApprovalAuditEntry = {
      id: generateId('aud'),
      refCode: nextRefCode(s.settings.auditPrefix, s.auditLogs.map((a) => a.refCode), 5001),
      instanceId: inst.id,
      instanceRef: inst.refCode,
      templateId: inst.templateId,
      templateName: tplName,
      action: 'Cancelled / Reversed',
      fromStage: inst.currentStageKey,
      toStage: 'Cancelled',
      reviewerId: s.activeUserId,
      reviewerRole: s.activeRole,
      comment: reason.trim() || 'Cancelled locally by user.',
      timestamp: now,
      stageDurationHours: durationHrs,
      outcome: 'cancelled',
      exception: false,
      period: now.slice(0, 7),
    };
    const auditLogs = [auditEntry, ...s.auditLogs];
    const next = { ...s, requests, auditLogs };
    persistState(extractPersistable(next));
    set({ requests, auditLogs });
    return { ok: true };
  },

  archiveRequest: (instanceId, archived) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'requests.cancel')) {
      return { ok: false, error: 'Current role cannot archive requests.' };
    }
    const requests = s.requests.map((r) =>
      r.id === instanceId ? { ...r, archived, updatedAt: new Date().toISOString() } : r
    );
    const next = { ...s, requests };
    persistState(extractPersistable(next));
    set({ requests });
    return { ok: true };
  },

  createAutomationRule: (input) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'automation.edit')) {
      return { ok: false, error: 'Current role cannot create automation rules.' };
    }
    const now = new Date().toISOString();
    const rule: AutomationRule = {
      ...input,
      id: generateId('aut'),
      refCode: nextRefCode(s.settings.rulePrefix, s.automationRules.map((r) => r.refCode), 3001),
      runCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    const automationRules = [rule, ...s.automationRules];
    const next = { ...s, automationRules };
    persistState(extractPersistable(next));
    set({ automationRules });
    return { ok: true, data: rule };
  },

  updateAutomationRule: (id, patch) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'automation.edit')) {
      return { ok: false, error: 'Current role cannot edit automation rules.' };
    }
    const automationRules = s.automationRules.map((r) =>
      r.id === id ? { ...r, ...patch, updatedAt: new Date().toISOString() } : r
    );
    const next = { ...s, automationRules };
    persistState(extractPersistable(next));
    set({ automationRules });
    return { ok: true };
  },

  deleteAutomationRule: (id) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'automation.edit')) {
      return { ok: false, error: 'Current role cannot delete automation rules.' };
    }
    const automationRules = s.automationRules.filter((r) => r.id !== id);
    const next = { ...s, automationRules };
    persistState(extractPersistable(next));
    set({ automationRules });
    return { ok: true };
  },

  toggleAutomationRule: (id) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'automation.edit')) {
      return { ok: false, error: 'Current role cannot toggle automation rules.' };
    }
    const automationRules = s.automationRules.map((r) =>
      r.id === id ? { ...r, enabled: !r.enabled, updatedAt: new Date().toISOString() } : r
    );
    const next = { ...s, automationRules };
    persistState(extractPersistable(next));
    set({ automationRules });
    return { ok: true };
  },

  runDeadlineScan: () => {
    const s = get();
    const now = new Date();
    const nowIso = now.toISOString();
    let flagged = 0;
    const newRunLogs: AutomationRunLog[] = [];
    const newAudits: ApprovalAuditEntry[] = [];
    const existingRunRefs = s.runLogs.map((r) => r.refCode);
    const existingAuditRefs = s.auditLogs.map((a) => a.refCode);

    const requests = s.requests.map((r) => {
      if (isRequestOverdue(r, now) && !r.overdueFlagged) {
        flagged += 1;
        const tplName = s.templates.find((t) => t.id === r.templateId)?.name ?? 'Workflow';
        newRunLogs.push({
          id: generateId('run'),
          refCode: nextRefCode('RUN', [...existingRunRefs, ...newRunLogs.map((l) => l.refCode)], 9001),
          ruleId: 'aut-2',
          ruleName: 'Startup Overdue Deadline Scan',
          triggerType: 'deadline_scan',
          instanceId: r.id,
          instanceRef: r.refCode,
          outcome: 'executed',
          summary: `Flagged ${r.refCode} as overdue (due ${r.dueDate}).`,
          timestamp: nowIso,
          simulated: true,
        });
        newAudits.push({
          id: generateId('aud'),
          refCode: nextRefCode(s.settings.auditPrefix, [...existingAuditRefs, ...newAudits.map((a) => a.refCode)], 5001),
          instanceId: r.id,
          instanceRef: r.refCode,
          templateId: r.templateId,
          templateName: tplName,
          action: 'Auto Overdue Flag',
          fromStage: r.currentStageKey,
          toStage: r.currentStageKey,
          reviewerId: s.activeUserId,
          reviewerRole: s.activeRole,
          comment: `Local deadline scan flagged past-due date (${r.dueDate}).`,
          timestamp: nowIso,
          stageDurationHours: computeHoursBetween(r.stageEnteredAt, nowIso),
          outcome: 'auto_flagged',
          exception: true,
          period: nowIso.slice(0, 7),
        });
        return { ...r, overdueFlagged: true, updatedAt: nowIso };
      }
      return r;
    });

    if (newRunLogs.length === 0) {
      newRunLogs.push({
        id: generateId('run'),
        refCode: nextRefCode('RUN', existingRunRefs, 9001),
        ruleId: 'aut-2',
        ruleName: 'Startup Overdue Deadline Scan',
        triggerType: 'deadline_scan',
        outcome: 'no_match',
        summary: 'Scan completed. No newly overdue requests found.',
        timestamp: nowIso,
        simulated: true,
      });
    }

    const automationRules = s.automationRules.map((rule) =>
      rule.triggerType === 'deadline_scan' && rule.enabled
        ? { ...rule, lastRunAt: nowIso, runCount: rule.runCount + 1 }
        : rule
    );

    const notices = [...s.notices];
    if (flagged > 0 && s.settings.notifyOnOverdue) {
      notices.unshift({
        id: generateId('ntc'),
        title: `${flagged} New Overdue Request${flagged > 1 ? 's' : ''}`,
        message: 'Local deadline scan flagged active requests past their due date.',
        severity: 'danger',
        createdAt: nowIso,
        read: false,
        linkTo: '/requests?status=overdue',
      });
    }

    const runLogs = [...newRunLogs, ...s.runLogs];
    const auditLogs = [...newAudits, ...s.auditLogs];
    const next = {
      ...s,
      requests,
      runLogs,
      auditLogs,
      automationRules,
      notices,
      lastStartupScanAt: nowIso,
    };
    persistState(extractPersistable(next));
    set({ requests, runLogs, auditLogs, automationRules, notices, lastStartupScanAt: nowIso });
    return { ok: true, data: { flagged, logsAdded: newRunLogs.length } };
  },

  testAutomationRule: (ruleId, instanceId) => {
    const s = get();
    const rule = s.automationRules.find((r) => r.id === ruleId);
    const inst = s.requests.find((r) => r.id === instanceId);
    if (!rule || !inst) return { ok: false, error: 'Rule or request not found.' };
    const matched = evaluateCondition(rule.condition, inst.responses);
    const nowIso = new Date().toISOString();
    const log: AutomationRunLog = {
      id: generateId('run'),
      refCode: nextRefCode('RUN', s.runLogs.map((l) => l.refCode), 9001),
      ruleId: rule.id,
      ruleName: rule.name,
      triggerType: 'manual_test',
      instanceId: inst.id,
      instanceRef: inst.refCode,
      outcome: matched ? 'executed' : 'no_match',
      summary: matched
        ? `DRY RUN MATCHED: Would run "${rule.actionType}" (${rule.targetValue}) on ${inst.refCode}.`
        : `DRY RUN NO MATCH: Condition not met on ${inst.refCode}.`,
      timestamp: nowIso,
      simulated: true,
    };
    const runLogs = [log, ...s.runLogs];
    const next = { ...s, runLogs };
    persistState(extractPersistable(next));
    set({ runLogs });
    return { ok: true };
  },

  markNoticeRead: (id) => {
    set((s) => {
      const notices = s.notices.map((n) => (n.id === id ? { ...n, read: true } : n));
      const next = { ...s, notices };
      persistState(extractPersistable(next));
      return { notices };
    });
  },

  markAllNoticesRead: () => {
    set((s) => {
      const notices = s.notices.map((n) => ({ ...n, read: true }));
      const next = { ...s, notices };
      persistState(extractPersistable(next));
      return { notices };
    });
  },

  updateSettings: (patch) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'settings.edit')) {
      return { ok: false, error: 'Current role cannot modify workspace settings.' };
    }
    const settings = { ...s.settings, ...patch };
    const next = { ...s, settings };
    persistState(extractPersistable(next));
    set({ settings });
    return { ok: true };
  },

  addDepartment: (dept) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'settings.edit')) {
      return { ok: false, error: 'Current role cannot add departments.' };
    }
    if (!dept.code.trim() || !dept.name.trim()) {
      return { ok: false, error: 'Department code and name are required.' };
    }
    if (s.departments.some((d) => d.code.toLowerCase() === dept.code.trim().toLowerCase())) {
      return { ok: false, error: `Department code "${dept.code}" already exists.` };
    }
    const departments = [
      ...s.departments,
      {
        id: generateId('dept'),
        code: dept.code.trim().toUpperCase(),
        name: dept.name.trim(),
        location: dept.location.trim() || 'Chennai HQ',
        headId: dept.headId || s.activeUserId,
      },
    ];
    const next = { ...s, departments };
    persistState(extractPersistable(next));
    set({ departments });
    return { ok: true };
  },

  importBackupJson: (jsonText) => {
    const s = get();
    if (!hasPermission(s.activeRole, 'data.manage')) {
      return { ok: false, error: 'Current role cannot import workspace backups.' };
    }
    try {
      const parsed = JSON.parse(jsonText);
      const result = backupDataSchema.safeParse(parsed);
      if (!result.success) {
        return {
          ok: false,
          error: `Invalid backup schema: ${result.error.issues[0]?.message ?? 'check structure.'}`,
        };
      }
      const incoming = parsed as WorkflowXData;
      persistState(incoming);
      set({ ...incoming });
      return {
        ok: true,
        data: { templates: incoming.templates.length, requests: incoming.requests.length },
      };
    } catch {
      return { ok: false, error: 'File is not valid JSON. Existing data was not modified.' };
    }
  },

  resetDemoData: () => {
    const fresh = createSeedData();
    persistState(fresh);
    set({ ...fresh });
  },
}));
