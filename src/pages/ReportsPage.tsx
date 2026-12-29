import React, { useMemo, useState } from 'react';
import { Download, Printer, FileSpreadsheet } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { useWorkflowStore } from '../store/useWorkflowStore';
import { hasPermission } from '../domain/permissions';
import { isRequestOverdue } from '../domain/rulesEngine';
import { exportToCsv, exportToExcel } from '../lib/exports';
import {
  Badge,
  Button,
  Card,
  PageHeader,
  Select,
} from '../components/ui/Primitives';

export const ReportsPage: React.FC = () => {
  const [deptFilter, setDeptFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const { templates, requests, auditLogs, runLogs, departments, staff, activeRole } =
    useWorkflowStore();

  const filteredRequests = useMemo(() => {
    const allowedTpls =
      deptFilter === 'all'
        ? null
        : new Set(templates.filter((t) => t.departmentId === deptFilter).map((t) => t.id));
    return requests.filter((r) => {
      if (r.archived) return false;
      if (allowedTpls && !allowedTpls.has(r.templateId)) return false;
      if (statusFilter === 'overdue') return isRequestOverdue(r) || r.overdueFlagged;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      return true;
    });
  }, [requests, templates, deptFilter, statusFilter]);

  const templateSummary = useMemo(() => {
    return templates
      .filter((t) => deptFilter === 'all' || t.departmentId === deptFilter)
      .map((t) => {
        const rs = filteredRequests.filter((r) => r.templateId === t.id);
        const audits = auditLogs.filter((a) => a.templateId === t.id && a.stageDurationHours > 0);
        const avgHrs =
          audits.length > 0
            ? Math.round((audits.reduce((s, a) => s + a.stageDurationHours, 0) / audits.length) * 10) / 10
            : 0;
        return {
          refCode: t.refCode,
          name: t.name,
          status: t.status,
          total: rs.length,
          open: rs.filter((r) => r.status === 'submitted' || r.status === 'in_review').length,
          approved: rs.filter((r) => r.status === 'approved').length,
          rejected: rs.filter((r) => r.status === 'rejected').length,
          overdue: rs.filter((r) => isRequestOverdue(r) || r.overdueFlagged).length,
          avgDurationHours: avgHrs,
        };
      });
  }, [templates, filteredRequests, auditLogs, deptFilter]);

  const reviewerWorkload = useMemo(() => {
    return staff
      .map((m) => ({
        name: m.name.split(' ')[0],
        fullName: m.name,
        actions: auditLogs.filter((a) => a.reviewerId === m.id).length,
        assignedOpen: filteredRequests.filter(
          (r) => r.assigneeId === m.id && (r.status === 'submitted' || r.status === 'in_review')
        ).length,
      }))
      .filter((x) => x.actions > 0 || x.assignedOpen > 0);
  }, [staff, auditLogs, filteredRequests]);

  const canExport = hasPermission(activeRole, 'reports.export');

  const exportCols = [
    { key: 'refCode', label: 'Template Code' },
    { key: 'name', label: 'Workflow Template' },
    { key: 'status', label: 'Status' },
    { key: 'total', label: 'Total Requests' },
    { key: 'open', label: 'Open / Pending' },
    { key: 'approved', label: 'Approved' },
    { key: 'rejected', label: 'Rejected' },
    { key: 'overdue', label: 'Overdue' },
    { key: 'avgDurationHours', label: 'Avg Stage Hours' },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports Centre"
        subtitle="Turnaround analytics, template volume, overdue exceptions, and reviewer workload computed from the live store."
        badge={<Badge variant="indigo">Consistent Filtered Totals</Badge>}
        actions={
          <div className="no-print flex flex-wrap items-center gap-2">
            {canExport && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    exportToCsv(
                      templateSummary as unknown as Record<string, unknown>[],
                      exportCols,
                      'leo-workflowx-report'
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    exportToExcel(
                      templateSummary as unknown as Record<string, unknown>[],
                      exportCols,
                      'leo-workflowx-report',
                      'LEO WorkflowX — Operational Summary Report'
                    )
                  }
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-limeaccent-600" /> Excel
                </Button>
              </>
            )}
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print / PDF
            </Button>
          </div>
        }
      />

      <Card className="no-print p-3">
        <div className="flex flex-wrap gap-3">
          <div className="w-56">
            <Select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
              <option value="all">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </Select>
          </div>
          <div className="w-48">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All Request Statuses</option>
              <option value="submitted">Submitted</option>
              <option value="in_review">In Review</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="overdue">Overdue Only</option>
            </Select>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">
            Average Stage Duration (Hours) by Template
          </h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={templateSummary.filter((t) => t.avgDurationHours > 0)}>
                <XAxis dataKey="refCode" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '12px' }} />
                <Bar dataKey="avgDurationHours" name="Avg Hours" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4">
          <h2 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">
            Reviewer Workload (Recorded Actions vs Open Queue)
          </h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={reviewerWorkload}>
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '12px' }} />
                <Bar dataKey="actions" name="Audit Actions" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                <Bar dataKey="assignedOpen" name="Open Assigned" fill="#84cc16" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden print-card">
        <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Template Throughput & SLA Summary
          </h2>
          <p className="text-[11px] text-slate-500">
            Total local automation runs recorded: {runLogs.length} (executed:{' '}
            {runLogs.filter((l) => l.outcome === 'executed').length})
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-950/60">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Template</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Open</th>
                <th className="px-4 py-3 text-right">Approved</th>
                <th className="px-4 py-3 text-right">Rejected</th>
                <th className="px-4 py-3 text-right">Overdue</th>
                <th className="px-4 py-3 text-right">Avg Stage (h)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {templateSummary.map((row) => (
                <tr key={row.refCode}>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-brand-600">{row.refCode}</td>
                  <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">{row.name}</td>
                  <td className="px-4 py-2.5 text-right font-semibold">{row.total}</td>
                  <td className="px-4 py-2.5 text-right text-brand-600">{row.open}</td>
                  <td className="px-4 py-2.5 text-right text-limeaccent-700">{row.approved}</td>
                  <td className="px-4 py-2.5 text-right text-rose-600">{row.rejected}</td>
                  <td className="px-4 py-2.5 text-right font-semibold text-rose-600">{row.overdue}</td>
                  <td className="px-4 py-2.5 text-right font-mono">{row.avgDurationHours}h</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
