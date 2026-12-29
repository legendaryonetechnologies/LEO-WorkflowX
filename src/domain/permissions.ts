import type { PermissionKey, RoleId } from './types';

export const ROLE_META: Record<
  RoleId,
  { label: string; shortLabel: string; description: string; badgeClass: string }
> = {
  operations_admin: {
    label: 'Operations Admin',
    shortLabel: 'Admin',
    description: 'Full configuration, publishing, approvals, analytics, and local data backup/reset.',
    badgeClass: 'bg-brand-100 text-brand-800 dark:bg-brand-900/50 dark:text-brand-200',
  },
  workflow_designer: {
    label: 'Workflow Designer',
    shortLabel: 'Designer',
    description: 'Design templates, form schemas, stage graphs, conditions, and automation rules.',
    badgeClass: 'bg-limeaccent-100 text-limeaccent-800 dark:bg-limeaccent-900/40 dark:text-limeaccent-300',
  },
  team_manager: {
    label: 'Team Manager',
    shortLabel: 'Manager',
    description: 'Submit requests, review team queues, approve/reject assigned stages, and export reports.',
    badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200',
  },
  approver: {
    label: 'Approver',
    shortLabel: 'Approver',
    description: 'Inspect request snapshots, approve/reject/return assigned tasks, and review audit logs.',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  },
  requester_demo: {
    label: 'Requester Demo',
    shortLabel: 'Requester',
    description: 'Create and submit dynamic workflow requests and track status history.',
    badgeClass: 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200',
  },
};

export const ALL_ROLES: RoleId[] = [
  'operations_admin',
  'workflow_designer',
  'team_manager',
  'approver',
  'requester_demo',
];

export const PERMISSION_MATRIX: Record<RoleId, PermissionKey[]> = {
  operations_admin: [
    'templates.view',
    'templates.edit',
    'templates.publish',
    'templates.archive',
    'forms.edit',
    'stages.edit',
    'requests.view',
    'requests.create',
    'requests.approve',
    'requests.cancel',
    'automation.view',
    'automation.edit',
    'automation.run',
    'approvals.view',
    'reports.view',
    'reports.export',
    'settings.edit',
    'data.manage',
  ],
  workflow_designer: [
    'templates.view',
    'templates.edit',
    'templates.publish',
    'templates.archive',
    'forms.edit',
    'stages.edit',
    'requests.view',
    'requests.create',
    'automation.view',
    'automation.edit',
    'automation.run',
    'approvals.view',
    'reports.view',
    'reports.export',
  ],
  team_manager: [
    'templates.view',
    'requests.view',
    'requests.create',
    'requests.approve',
    'requests.cancel',
    'automation.view',
    'automation.run',
    'approvals.view',
    'reports.view',
    'reports.export',
  ],
  approver: [
    'templates.view',
    'requests.view',
    'requests.approve',
    'approvals.view',
    'reports.view',
  ],
  requester_demo: [
    'templates.view',
    'requests.view',
    'requests.create',
    'requests.cancel',
    'approvals.view',
  ],
};

export const PERMISSION_LABELS: Record<PermissionKey, string> = {
  'templates.view': 'View Templates',
  'templates.edit': 'Create / Edit Templates',
  'templates.publish': 'Publish Versions',
  'templates.archive': 'Archive / Restore Templates',
  'forms.edit': 'Edit Form Builder Fields',
  'stages.edit': 'Edit Stages & Transitions',
  'requests.view': 'View Requests',
  'requests.create': 'Submit New Requests',
  'requests.approve': 'Approve / Reject / Return',
  'requests.cancel': 'Cancel / Archive Requests',
  'automation.view': 'View Automation Rules',
  'automation.edit': 'Create / Edit Rules',
  'automation.run': 'Run Local Deadline Scan',
  'approvals.view': 'View Approvals & Audit Log',
  'reports.view': 'View Reports & Analytics',
  'reports.export': 'Export CSV / Excel / JSON',
  'settings.edit': 'Edit Workspace Settings',
  'data.manage': 'Backup / Restore / Reset Data',
};

export function hasPermission(role: RoleId, permission: PermissionKey): boolean {
  return PERMISSION_MATRIX[role]?.includes(permission) ?? false;
}
