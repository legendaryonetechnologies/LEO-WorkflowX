import { z } from 'zod';

export const ruleConditionSchema = z.object({
  fieldKey: z.string(),
  operator: z.enum([
    'equals',
    'not_equals',
    'gt',
    'gte',
    'lt',
    'lte',
    'contains',
    'is_checked',
    'is_empty',
    'is_not_empty',
  ]),
  value: z.string(),
});

export const formFieldSchema = z.object({
  id: z.string().min(1),
  key: z.string().min(1),
  label: z.string().min(1),
  type: z.enum(['text', 'textarea', 'number', 'select', 'date', 'checkbox']),
  required: z.boolean(),
  defaultValue: z.string(),
  placeholder: z.string().optional(),
  helpText: z.string().optional(),
  options: z.array(z.string()),
  min: z.number().optional(),
  max: z.number().optional(),
  unit: z.string().optional(),
  visibilityRule: ruleConditionSchema.nullable().optional(),
  order: z.number(),
});

export const stageNodeSchema = z.object({
  id: z.string().min(1),
  key: z.string().min(1),
  name: z.string().min(1),
  assigneeRole: z.enum([
    'operations_admin',
    'workflow_designer',
    'team_manager',
    'requester_demo',
    'approver',
  ]),
  description: z.string(),
  isInitial: z.boolean(),
  isTerminal: z.boolean(),
  terminalOutcome: z.enum(['approved', 'rejected', 'cancelled']).optional(),
  timeoutHours: z.number().nonnegative(),
  color: z.enum(['indigo', 'lime', 'sky', 'amber', 'rose', 'slate']),
  x: z.number(),
  y: z.number(),
});

export const transitionRuleSchema = z.object({
  id: z.string().min(1),
  fromStageKey: z.string().min(1),
  toStageKey: z.string().min(1),
  actionLabel: z.string().min(1),
  condition: ruleConditionSchema.nullable().optional(),
  rejectionPathStageKey: z.string().optional(),
  requiredRole: z.enum([
    'operations_admin',
    'workflow_designer',
    'team_manager',
    'requester_demo',
    'approver',
    'any',
  ]),
  description: z.string().optional(),
});

export const templateSnapshotSchema = z.object({
  versionNumber: z.number().int().positive(),
  publishedAt: z.string(),
  publishedBy: z.string(),
  notes: z.string(),
  fields: z.array(formFieldSchema),
  stages: z.array(stageNodeSchema),
  transitions: z.array(transitionRuleSchema),
});

export const backupDataSchema = z.object({
  schemaVersion: z.number().int().positive(),
  departments: z.array(
    z.object({
      id: z.string(),
      code: z.string(),
      name: z.string(),
      location: z.string(),
      headId: z.string(),
    })
  ),
  staff: z.array(
    z.object({
      id: z.string(),
      alias: z.string(),
      name: z.string(),
      email: z.string(),
      phone: z.string(),
      role: z.enum([
        'operations_admin',
        'workflow_designer',
        'team_manager',
        'requester_demo',
        'approver',
      ]),
      departmentId: z.string(),
      title: z.string(),
    })
  ),
  templates: z.array(
    z.object({
      id: z.string(),
      refCode: z.string(),
      name: z.string(),
      description: z.string(),
      departmentId: z.string(),
      ownerId: z.string(),
      versionNumber: z.number(),
      status: z.enum(['draft', 'published', 'archived']),
      category: z.string(),
      fields: z.array(formFieldSchema),
      stages: z.array(stageNodeSchema),
      transitions: z.array(transitionRuleSchema),
      snapshots: z.array(templateSnapshotSchema),
      createdAt: z.string(),
      updatedAt: z.string(),
    })
  ),
  requests: z.array(z.any()),
  auditLogs: z.array(z.any()),
  automationRules: z.array(z.any()),
  runLogs: z.array(z.any()),
  notices: z.array(z.any()),
  settings: z.object({
    companyName: z.string().min(1),
    productLabel: z.string().min(1),
    tagline: z.string(),
    address: z.string(),
    city: z.string(),
    state: z.string(),
    contactEmail: z.string(),
    contactPhone: z.string(),
    gstLabel: z.string(),
    currency: z.enum(['INR', 'USD']),
    dateFormat: z.enum(['dd MMM yyyy', 'yyyy-MM-dd', 'dd/MM/yyyy']),
    defaultSlaHours: z.number().positive(),
    workingHours: z.string(),
    templatePrefix: z.string(),
    requestPrefix: z.string(),
    rulePrefix: z.string(),
    auditPrefix: z.string(),
    notifyOnOverdue: z.boolean(),
    notifyOnApproval: z.boolean(),
    notifyOnAutomation: z.boolean(),
    printFooterNote: z.string(),
    theme: z.enum(['light', 'dark']),
  }),
  activeRole: z.enum([
    'operations_admin',
    'workflow_designer',
    'team_manager',
    'requester_demo',
    'approver',
  ]),
  activeUserId: z.string(),
  lastStartupScanAt: z.string().optional(),
});
