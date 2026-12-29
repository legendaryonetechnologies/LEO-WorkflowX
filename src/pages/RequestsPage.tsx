import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  List,
  KanbanSquare,
  Download,
  Inbox,
} from 'lucide-react';
import { useWorkflowStore } from '../store/useWorkflowStore';
import { hasPermission } from '../domain/permissions';
import { isRequestOverdue } from '../domain/rulesEngine';
import { formatDisplayDate } from '../lib/utils';
import { exportToCsv } from '../lib/exports';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  PriorityBadge,
  Select,
  StatusBadge,
} from '../components/ui/Primitives';

export const RequestsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'all');
  const [templateFilter, setTemplateFilter] = useState(searchParams.get('template') || 'all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);

  const { requests, templates, staff, activeRole, settings } = useWorkflowStore();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (!showArchived && r.archived) return false;
      if (templateFilter !== 'all' && r.templateId !== templateFilter) return false;
      if (priorityFilter !== 'all' && r.priority !== priorityFilter) return false;

      if (statusFilter === 'pending') {
        if (r.status !== 'submitted' && r.status !== 'in_review') return false;
      } else if (statusFilter === 'overdue') {
        if (!isRequestOverdue(r) && !r.overdueFlagged) return false;
      } else if (statusFilter !== 'all' && r.status !== statusFilter) {
        return false;
      }

      if (
        q &&
        !r.refCode.toLowerCase().includes(q) &&
        !r.title.toLowerCase().includes(q) &&
        !r.status.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [requests, search, statusFilter, templateFilter, priorityFilter, showArchived]);

  const handleExport = () => {
    exportToCsv(
      filtered as unknown as Record<string, unknown>[],
      [
        { key: 'refCode', label: 'Reference' },
        { key: 'title', label: 'Title' },
        {
          key: 'templateId',
          label: 'Template',
          formatter: (r) => templates.find((t) => t.id === r.templateId)?.name ?? String(r.templateId),
        },
        { key: 'templateVersionNumber', label: 'Version' },
        { key: 'currentStageKey', label: 'Stage' },
        { key: 'status', label: 'Status' },
        { key: 'priority', label: 'Priority' },
        { key: 'dueDate', label: 'Due Date' },
      ],
      'leo-workflowx-requests'
    );
  };

  const kanbanColumns = [
    { key: 'submitted', label: 'Submitted' },
    { key: 'in_review', label: 'In Review' },
    { key: 'approved', label: 'Approved' },
    { key: 'rejected', label: 'Rejected' },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Request Inbox & Instances"
        subtitle="Dynamic workflow requests rendered from versioned snapshots with legal approval transitions."
        badge={<Badge variant="indigo">{filtered.length} Shown</Badge>}
        actions={
          <>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium ${
                  viewMode === 'table' ? 'bg-brand-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <List className="h-3.5 w-3.5" /> Inbox
              </button>
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium ${
                  viewMode === 'kanban' ? 'bg-brand-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <KanbanSquare className="h-3.5 w-3.5" /> Board
              </button>
            </div>
            {hasPermission(activeRole, 'reports.export') && (
              <Button variant="outline" size="sm" onClick={handleExport}>
                <Download className="h-3.5 w-3.5" /> Export CSV
              </Button>
            )}
            {hasPermission(activeRole, 'requests.create') && (
              <Button size="sm" onClick={() => navigate('/requests/new')}>
                <Plus className="h-3.5 w-3.5" /> New Request
              </Button>
            )}
          </>
        }
      />

      <Card className="p-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <div className="relative sm:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search request ref or title..."
              className="pl-9"
            />
          </div>
          <div className="sm:col-span-3">
            <Select value={templateFilter} onChange={(e) => setTemplateFilter(e.target.value)}>
              <option value="all">All Templates</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="pending">Pending Queue</option>
              <option value="overdue">Overdue Only</option>
              <option value="submitted">Submitted</option>
              <option value="in_review">In Review</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
              <option value="all">All Priorities</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>
          </div>
          <label className="flex items-center gap-1.5 text-xs text-slate-600 sm:col-span-1 dark:text-slate-300">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded border-slate-300 text-brand-600"
            />
            <span>Archived</span>
          </label>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Inbox className="h-5 w-5" />}
          title="No requests match your filters"
          description="Try clearing search/status filters or submit a new workflow request."
          action={
            hasPermission(activeRole, 'requests.create') && (
              <Button size="sm" onClick={() => navigate('/requests/new')}>
                <Plus className="h-3.5 w-3.5" /> Submit Request
              </Button>
            )
          }
        />
      ) : viewMode === 'table' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-950/60">
                <tr>
                  <th className="px-4 py-3">Ref</th>
                  <th className="px-4 py-3">Request Title</th>
                  <th className="px-4 py-3">Template / Ver</th>
                  <th className="px-4 py-3">Requester</th>
                  <th className="px-4 py-3">Current Stage</th>
                  <th className="px-4 py-3">Assignee</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((r) => {
                  const tpl = templates.find((t) => t.id === r.templateId);
                  const stage = r.snapshot.stages.find((s) => s.key === r.currentStageKey);
                  const reqUser = staff.find((m) => m.id === r.requesterId);
                  const assignee = staff.find((m) => m.id === r.assigneeId);
                  const overdue = isRequestOverdue(r) || r.overdueFlagged;
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono text-[11px] font-semibold text-brand-600 dark:text-brand-400 whitespace-nowrap">
                        <Link to={`/requests/${r.id}`} className="hover:underline">
                          {r.refCode}
                        </Link>
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <Link
                          to={`/requests/${r.id}`}
                          className="font-semibold text-slate-900 hover:text-brand-600 dark:text-white dark:hover:text-brand-400"
                        >
                          {r.title}
                        </Link>
                        {overdue && <span className="ml-2"><Badge variant="rose">Overdue</Badge></span>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {tpl?.name ?? 'Template'} <span className="text-[10px] text-slate-400">v{r.templateVersionNumber}</span>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {reqUser?.name ?? '—'}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {stage?.name ?? r.currentStageKey}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {assignee?.name ?? r.assigneeRole}
                      </td>
                      <td className="px-4 py-3">
                        <PriorityBadge priority={r.priority} />
                      </td>
                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                        {formatDisplayDate(r.dueDate, settings.dateFormat)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={r.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {kanbanColumns.map((col) => {
            const colItems = filtered.filter((r) => r.status === col.key);
            return (
              <div
                key={col.key}
                className="flex flex-col rounded-xl border border-slate-200 bg-slate-100/70 p-3 dark:border-slate-800 dark:bg-slate-900/50"
              >
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {col.label}
                  </span>
                  <Badge variant="indigo">{colItems.length}</Badge>
                </div>
                <div className="space-y-2">
                  {colItems.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-300 px-3 py-6 text-center text-[11px] text-slate-400 dark:border-slate-700">
                      Empty
                    </p>
                  ) : (
                    colItems.map((r) => {
                      const stage = r.snapshot.stages.find((s) => s.key === r.currentStageKey);
                      const overdue = isRequestOverdue(r) || r.overdueFlagged;
                      return (
                        <Link
                          key={r.id}
                          to={`/requests/${r.id}`}
                          className="block rounded-lg border border-slate-200 bg-white p-3 shadow-sm transition hover:border-brand-400 dark:border-slate-700 dark:bg-slate-900"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] font-semibold text-brand-600 dark:text-brand-400">
                              {r.refCode}
                            </span>
                            <PriorityBadge priority={r.priority} />
                          </div>
                          <p className="mt-1 text-xs font-semibold text-slate-900 dark:text-white line-clamp-2">
                            {r.title}
                          </p>
                          <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500">
                            <span>{stage?.name ?? r.currentStageKey}</span>
                            {overdue ? (
                              <span className="font-semibold text-rose-600">Overdue</span>
                            ) : (
                              <span>{formatDisplayDate(r.dueDate)}</span>
                            )}
                          </div>
                        </Link>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
