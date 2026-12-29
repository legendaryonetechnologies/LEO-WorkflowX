import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Layers,
  Inbox,
  Clock,
  AlertTriangle,
  Timer,
  Zap,
  Plus,
  ArrowRight,
  GitBranch,
  Play,
  CheckCircle2,
  FormInput,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useWorkflowStore } from '../store/useWorkflowStore';
import { selectDashboardMetrics } from '../store/selectors';
import { isRequestOverdue } from '../domain/rulesEngine';
import { hasPermission } from '../domain/permissions';
import { formatDisplayDate, formatDisplayDateTime } from '../lib/utils';
import {
  Badge,
  Button,
  Card,
  PageHeader,
  PriorityBadge,
  Select,
  StatusBadge,
} from '../components/ui/Primitives';

const PIE_COLORS: Record<string, string> = {
  Submitted: '#6366f1',
  'In Review': '#0ea5e9',
  Approved: '#84cc16',
  Rejected: '#f43f5e',
  Cancelled: '#94a3b8',
};

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [deptFilter, setDeptFilter] = useState('all');

  const {
    templates,
    requests,
    auditLogs,
    runLogs,
    departments,
    staff,
    activeRole,
    runDeadlineScan,
    addToast,
  } = useWorkflowStore();

  const metrics = useMemo(
    () => selectDashboardMetrics({ templates, requests, auditLogs, runLogs }, deptFilter),
    [templates, requests, auditLogs, runLogs, deptFilter]
  );

  const filteredRequests = useMemo(() => {
    const allowedTpls =
      deptFilter === 'all'
        ? null
        : new Set(templates.filter((t) => t.departmentId === deptFilter).map((t) => t.id));
    return requests.filter(
      (r) => !r.archived && (allowedTpls === null || allowedTpls.has(r.templateId))
    );
  }, [requests, templates, deptFilter]);

  const queueItems = useMemo(
    () =>
      filteredRequests
        .filter((r) => r.status === 'submitted' || r.status === 'in_review')
        .sort((a, b) => {
          const ao = isRequestOverdue(a) || a.overdueFlagged ? 0 : 1;
          const bo = isRequestOverdue(b) || b.overdueFlagged ? 0 : 1;
          if (ao !== bo) return ao - bo;
          return a.dueDate.localeCompare(b.dueDate);
        })
        .slice(0, 6),
    [filteredRequests]
  );

  const statusChartData = useMemo(() => {
    const counts = [
      { name: 'Submitted', value: filteredRequests.filter((r) => r.status === 'submitted').length },
      { name: 'In Review', value: filteredRequests.filter((r) => r.status === 'in_review').length },
      { name: 'Approved', value: filteredRequests.filter((r) => r.status === 'approved').length },
      { name: 'Rejected', value: filteredRequests.filter((r) => r.status === 'rejected').length },
      { name: 'Cancelled', value: filteredRequests.filter((r) => r.status === 'cancelled').length },
    ];
    return counts.filter((c) => c.value > 0);
  }, [filteredRequests]);

  const templateVolumeData = useMemo(() => {
    return templates
      .filter((t) => deptFilter === 'all' || t.departmentId === deptFilter)
      .map((t) => ({
        name: t.refCode,
        fullName: t.name,
        requests: filteredRequests.filter((r) => r.templateId === t.id).length,
      }))
      .sort((a, b) => b.requests - a.requests)
      .slice(0, 6);
  }, [templates, filteredRequests, deptFilter]);

  const overdueList = useMemo(
    () => filteredRequests.filter((r) => isRequestOverdue(r) || r.overdueFlagged),
    [filteredRequests]
  );

  const kpis = [
    {
      label: 'Active Workflows',
      value: metrics.activeWorkflows,
      sub: `${metrics.draftWorkflows} draft`,
      icon: Layers,
      to: '/templates?status=published',
      accent: 'text-brand-600 bg-brand-50 dark:bg-brand-950/60 dark:text-brand-300',
    },
    {
      label: 'Submitted Requests',
      value: metrics.submittedRequests,
      sub: `${metrics.approvedCount} approved`,
      icon: Inbox,
      to: '/requests',
      accent: 'text-sky-600 bg-sky-50 dark:bg-sky-950/60 dark:text-sky-300',
    },
    {
      label: 'Pending Approvals',
      value: metrics.pendingApprovals,
      sub: 'Awaiting decision',
      icon: Clock,
      to: '/requests?status=pending',
      accent: 'text-amber-600 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300',
    },
    {
      label: 'Overdue Steps',
      value: metrics.overdueSteps,
      sub: metrics.overdueSteps > 0 ? 'Needs escalation' : 'All within SLA',
      icon: AlertTriangle,
      to: '/requests?status=overdue',
      accent:
        metrics.overdueSteps > 0
          ? 'text-rose-600 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-300'
          : 'text-limeaccent-700 bg-limeaccent-100 dark:bg-limeaccent-950/50 dark:text-limeaccent-300',
    },
    {
      label: 'Avg Stage Duration',
      value: `${metrics.avgStageDurationHours}h`,
      sub: 'From audit trail',
      icon: Timer,
      to: '/approvals',
      accent: 'text-brand-600 bg-brand-50 dark:bg-brand-950/60 dark:text-brand-300',
    },
    {
      label: 'Automation Runs',
      value: metrics.automationRuns,
      sub: 'Local deterministic',
      icon: Zap,
      to: '/automation',
      accent: 'text-limeaccent-700 bg-limeaccent-100 dark:bg-limeaccent-950/50 dark:text-limeaccent-300',
    },
  ];

  const handleScan = () => {
    const res = runDeadlineScan();
    if (res.ok && res.data) {
      addToast(
        'Deadline scan finished',
        res.data.flagged > 0 ? 'warning' : 'success',
        `Flagged ${res.data.flagged} newly overdue request(s).`
      );
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Workflow Operations Dashboard"
        subtitle="Live derived metrics across configurable forms, stage graphs, approvals, and local rule runs."
        badge={<Badge variant="lime">Live Local Store</Badge>}
        actions={
          <>
            <div className="w-44">
              <Select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                aria-label="Filter by department"
              >
                <option value="all">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </div>
            <Button variant="outline" size="sm" onClick={handleScan}>
              <Play className="h-3.5 w-3.5 text-limeaccent-600" />
              Run SLA Scan
            </Button>
            {hasPermission(activeRole, 'requests.create') && (
              <Button variant="primary" size="sm" onClick={() => navigate('/requests/new')}>
                <Plus className="h-3.5 w-3.5" />
                New Request
              </Button>
            )}
          </>
        }
      />

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => navigate(kpi.to)}
              className="group flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-3.5 text-left shadow-sm transition hover:border-brand-300 hover:shadow dark:border-slate-800 dark:bg-slate-900 dark:hover:border-brand-600"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </span>
                <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${kpi.accent}`}>
                  <Icon className="h-3.5 w-3.5" />
                </div>
              </div>
              <div className="mt-2.5">
                <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {kpi.value}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {kpi.sub}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Working Queue + Side Insights */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Priority Approval Queue */}
        <Card className="lg:col-span-7 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Active Approval Queue
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Prioritized by overdue SLA flag and upcoming due date
              </p>
            </div>
            <Link
              to="/requests"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400"
            >
              Open Inbox
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {queueItems.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-limeaccent-500" />
                <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Queue is clear for the selected department.
                </p>
              </div>
            ) : (
              queueItems.map((req) => {
                const tpl = templates.find((t) => t.id === req.templateId);
                const stage = req.snapshot.stages.find((s) => s.key === req.currentStageKey);
                const assignee = staff.find((m) => m.id === req.assigneeId);
                const overdue = isRequestOverdue(req) || req.overdueFlagged;
                return (
                  <Link
                    key={req.id}
                    to={`/requests/${req.id}`}
                    className="flex flex-col gap-2 px-4 py-3 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between dark:hover:bg-slate-800/50"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-brand-600 dark:text-brand-400">
                          {req.refCode}
                        </span>
                        <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                          {req.title}
                        </span>
                        {overdue && <Badge variant="rose">Overdue</Badge>}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {tpl?.name} · Stage: <strong className="font-medium text-slate-700 dark:text-slate-300">{stage?.name ?? req.currentStageKey}</strong> · Assignee: {assignee?.name ?? req.assigneeRole}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <PriorityBadge priority={req.priority} />
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        Due {formatDisplayDate(req.dueDate)}
                      </span>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </Card>

        {/* Designer Quick Actions + Overdue Watchlist */}
        <div className="space-y-4 lg:col-span-5">
          <Card className="p-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Quick Designer Actions
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Jump directly into the form canvas, stage graph, or request submission.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button variant="outline" size="sm" className="justify-start" onClick={() => navigate('/templates')}>
                <Layers className="h-3.5 w-3.5 text-brand-600" />
                Templates
              </Button>
              <Button variant="outline" size="sm" className="justify-start" onClick={() => navigate('/form-builder')}>
                <FormInput className="h-3.5 w-3.5 text-brand-600" />
                Form Builder
              </Button>
              <Button variant="outline" size="sm" className="justify-start" onClick={() => navigate('/stage-designer')}>
                <GitBranch className="h-3.5 w-3.5 text-limeaccent-600" />
                Stage Graph
              </Button>
              <Button variant="outline" size="sm" className="justify-start" onClick={() => navigate('/automation')}>
                <Zap className="h-3.5 w-3.5 text-amber-500" />
                Rule Logs
              </Button>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
                SLA Exceptions & Overdue ({overdueList.length})
              </h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {overdueList.length === 0 ? (
                <p className="px-4 py-5 text-center text-xs text-slate-400">
                  No overdue requests detected.
                </p>
              ) : (
                overdueList.slice(0, 4).map((r) => (
                  <Link
                    key={r.id}
                    to={`/requests/${r.id}`}
                    className="flex items-center justify-between gap-2 px-4 py-2.5 hover:bg-rose-50/50 dark:hover:bg-rose-950/20"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {r.refCode} · {r.title}
                      </p>
                      <p className="text-[10px] text-rose-600 dark:text-rose-400">
                        Due {formatDisplayDate(r.dueDate)}
                        {r.exceptionNotes ? ` · ${r.exceptionNotes}` : ''}
                      </p>
                    </div>
                    <Badge variant="rose">SLA</Badge>
                  </Link>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Requests by Workflow Template
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Click any bar to inspect that template&rsquo;s requests
              </p>
            </div>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={templateVolumeData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(v) => [String(v), 'Requests']}
                  labelFormatter={(label) =>
                    templateVolumeData.find((d) => d.name === label)?.fullName ?? String(label)
                  }
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="requests"
                  fill="#4f46e5"
                  radius={[6, 6, 0, 0]}
                  cursor="pointer"
                  onClick={(entry) => {
                    const tpl = templates.find((t) => t.refCode === entry.name);
                    if (tpl) navigate(`/requests?template=${tpl.id}`);
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4 lg:col-span-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Status Breakdown
          </h2>
          <p className="mb-2 text-[11px] text-slate-500 dark:text-slate-400">
            Click a slice legend to filter Request Inbox
          </p>
          <div className="flex h-56 items-center gap-3">
            <div className="h-full flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusChartData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={44}
                    outerRadius={74}
                    paddingAngle={3}
                  >
                    {statusChartData.map((entry) => (
                      <Cell key={entry.name} fill={PIE_COLORS[entry.name] ?? '#6366f1'} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-1.5 pr-2">
              {statusChartData.map((entry) => (
                <button
                  key={entry.name}
                  type="button"
                  onClick={() =>
                    navigate(`/requests?status=${entry.name.toLowerCase().replace(' ', '_')}`)
                  }
                  className="flex w-full items-center gap-2 rounded px-1.5 py-0.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: PIE_COLORS[entry.name] }}
                  />
                  <span className="text-slate-600 dark:text-slate-300">{entry.name}</span>
                  <span className="ml-auto font-semibold text-slate-900 dark:text-white">
                    {entry.value}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </Card>
      </div>

      {/* Recent Audit Activity */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Recent Workflow & Audit Activity
          </h2>
          <Link
            to="/approvals"
            className="text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400"
          >
            View full trail →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-950/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Ref</th>
                <th className="px-4 py-2.5">Instance / Template</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Reviewer</th>
                <th className="px-4 py-2.5">Outcome</th>
                <th className="px-4 py-2.5">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {auditLogs.slice(0, 6).map((a) => {
                const reviewer = staff.find((m) => m.id === a.reviewerId);
                return (
                  <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                      {a.refCode}
                    </td>
                    <td className="px-4 py-2.5">
                      {a.instanceId ? (
                        <Link
                          to={`/requests/${a.instanceId}`}
                          className="font-medium text-brand-600 hover:underline dark:text-brand-400"
                        >
                          {a.instanceRef}
                        </Link>
                      ) : (
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {a.templateName}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-200">
                      {a.action}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">
                      {reviewer?.name ?? a.reviewerRole}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={a.outcome} />
                    </td>
                    <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                      {formatDisplayDateTime(a.timestamp)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
