import type { WorkflowXData } from '../domain/types';
import { isRequestOverdue } from '../domain/rulesEngine';

export interface DashboardMetrics {
  activeWorkflows: number;
  draftWorkflows: number;
  submittedRequests: number;
  pendingApprovals: number;
  overdueSteps: number;
  approvedCount: number;
  rejectedCount: number;
  avgStageDurationHours: number;
  automationRuns: number;
}

export function selectDashboardMetrics(
  state: Pick<WorkflowXData, 'templates' | 'requests' | 'auditLogs' | 'runLogs'>,
  departmentFilter: string = 'all'
): DashboardMetrics {
  const deptTemplateIds =
    departmentFilter === 'all'
      ? null
      : new Set(state.templates.filter((t) => t.departmentId === departmentFilter).map((t) => t.id));

  const templates = state.templates.filter(
    (t) => departmentFilter === 'all' || t.departmentId === departmentFilter
  );
  const requests = state.requests.filter(
    (r) => !r.archived && (deptTemplateIds === null || deptTemplateIds.has(r.templateId))
  );
  const audits = state.auditLogs.filter(
    (a) => deptTemplateIds === null || (a.templateId && deptTemplateIds.has(a.templateId))
  );

  const durations = audits
    .map((a) => a.stageDurationHours)
    .filter((d) => Number.isFinite(d) && d > 0);
  const avgStageDurationHours =
    durations.length > 0
      ? Math.round((durations.reduce((acc, v) => acc + v, 0) / durations.length) * 10) / 10
      : 0;

  return {
    activeWorkflows: templates.filter((t) => t.status === 'published').length,
    draftWorkflows: templates.filter((t) => t.status === 'draft').length,
    submittedRequests: requests.length,
    pendingApprovals: requests.filter((r) => r.status === 'submitted' || r.status === 'in_review').length,
    overdueSteps: requests.filter((r) => isRequestOverdue(r) || r.overdueFlagged).length,
    approvedCount: requests.filter((r) => r.status === 'approved').length,
    rejectedCount: requests.filter((r) => r.status === 'rejected').length,
    avgStageDurationHours,
    automationRuns: state.runLogs.length,
  };
}
