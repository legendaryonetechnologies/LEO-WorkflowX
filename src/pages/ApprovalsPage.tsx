import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, FileJson, Search } from 'lucide-react';
import { useWorkflowStore } from '../store/useWorkflowStore';
import { ROLE_META, hasPermission } from '../domain/permissions';
import { formatDisplayDateTime } from '../lib/utils';
import { exportToCsv, exportToJson } from '../lib/exports';
import {
  Badge,
  Button,
  Card,
  Input,
  PageHeader,
  Select,
  StatusBadge,
} from '../components/ui/Primitives';

export const ApprovalsPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState('all');
  const [periodFilter, setPeriodFilter] = useState('all');
  const [exceptionsOnly, setExceptionsOnly] = useState(false);

  const { auditLogs, staff, activeRole } = useWorkflowStore();

  const periods = useMemo(
    () => Array.from(new Set(auditLogs.map((a) => a.period))).sort().reverse(),
    [auditLogs]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((a) => {
      if (outcomeFilter !== 'all' && a.outcome !== outcomeFilter) return false;
      if (periodFilter !== 'all' && a.period !== periodFilter) return false;
      if (exceptionsOnly && !a.exception) return false;
      if (
        q &&
        !a.refCode.toLowerCase().includes(q) &&
        !a.action.toLowerCase().includes(q) &&
        !a.comment.toLowerCase().includes(q) &&
        !(a.instanceRef ?? '').toLowerCase().includes(q) &&
        !a.templateName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [auditLogs, search, outcomeFilter, periodFilter, exceptionsOnly]);

  const avgDuration = useMemo(() => {
    const d = filtered.map((a) => a.stageDurationHours).filter((v) => v > 0);
    return d.length > 0 ? Math.round((d.reduce((s, v) => s + v, 0) / d.length) * 10) / 10 : 0;
  }, [filtered]);

  const exceptionCount = filtered.filter((a) => a.exception).length;

  const canExport = hasPermission(activeRole, 'reports.export');

  return (
    <div className="space-y-4">
      <PageHeader
        title="Approvals & Audit Analytics"
        subtitle="Traceable approval history, stage completion durations, exception flags, and role-aware exports."
        badge={<Badge variant="indigo">{filtered.length} Events</Badge>}
        actions={
          canExport && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  exportToCsv(
                    filtered as unknown as Record<string, unknown>[],
                    [
                      { key: 'refCode', label: 'Audit Ref' },
                      { key: 'instanceRef', label: 'Instance' },
                      { key: 'templateName', label: 'Template' },
                      { key: 'action', label: 'Action' },
                      {
                        key: 'reviewerId',
                        label: 'Reviewer',
                        formatter: (r) => staff.find((m) => m.id === r.reviewerId)?.name ?? String(r.reviewerId),
                      },
                      { key: 'outcome', label: 'Outcome' },
                      { key: 'stageDurationHours', label: 'Stage Duration (h)' },
                      { key: 'exception', label: 'Exception' },
                      { key: 'comment', label: 'Comment' },
                      { key: 'timestamp', label: 'Timestamp' },
                    ],
                    'leo-workflowx-audit-trail'
                  )
                }
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => exportToJson(filtered, 'leo-workflowx-audit-trail.json')}
              >
                <FileJson className="h-3.5 w-3.5" /> JSON
              </Button>
            </>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-3.5">
          <p className="text-[11px] text-slate-500">Filtered Events</p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{filtered.length}</p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11px] text-slate-500">Approved Decisions</p>
          <p className="mt-1 text-xl font-bold text-limeaccent-700 dark:text-limeaccent-400">
            {filtered.filter((a) => a.outcome === 'approved').length}
          </p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11px] text-slate-500">Avg Stage Duration</p>
          <p className="mt-1 text-xl font-bold text-brand-600 dark:text-brand-400">{avgDuration}h</p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11px] text-slate-500">Exceptions Flagged</p>
          <p className="mt-1 text-xl font-bold text-rose-600 dark:text-rose-400">{exceptionCount}</p>
        </Card>
      </div>

      <Card className="p-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <div className="relative sm:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search audit ref, instance, action, or comment..."
              className="pl-9"
            />
          </div>
          <div className="sm:col-span-3">
            <Select value={outcomeFilter} onChange={(e) => setOutcomeFilter(e.target.value)}>
              <option value="all">All Outcomes</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="submitted">Submitted</option>
              <option value="auto_flagged">Auto Flagged</option>
              <option value="cancelled">Cancelled</option>
              <option value="published">Published</option>
              <option value="comment">Comment</option>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Select value={periodFilter} onChange={(e) => setPeriodFilter(e.target.value)}>
              <option value="all">All Periods</option>
              {periods.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </Select>
          </div>
          <label className="flex items-center gap-1.5 text-xs text-slate-600 sm:col-span-2 dark:text-slate-300">
            <input
              type="checkbox"
              checked={exceptionsOnly}
              onChange={(e) => setExceptionsOnly(e.target.checked)}
              className="rounded border-slate-300 text-brand-600"
            />
            <span>Exceptions only</span>
          </label>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-950/60">
              <tr>
                <th className="px-4 py-3">Audit Ref</th>
                <th className="px-4 py-3">Instance</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Reviewer</th>
                <th className="px-4 py-3">Comment</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Outcome</th>
                <th className="px-4 py-3">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((a) => {
                const reviewer = staff.find((m) => m.id === a.reviewerId);
                return (
                  <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {a.refCode}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {a.instanceId ? (
                        <Link to={`/requests/${a.instanceId}`} className="font-mono text-[11px] font-semibold text-brand-600 hover:underline dark:text-brand-400">
                          {a.instanceRef}
                        </Link>
                      ) : (
                        <span className="text-slate-500">{a.templateName}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                      {a.action}
                      {a.exception && <span className="ml-1.5"><Badge variant="rose">SLA</Badge></span>}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="text-slate-800 dark:text-slate-200">{reviewer?.name ?? a.reviewerId}</span>
                      <span className="block text-[10px] text-slate-400">{ROLE_META[a.reviewerRole].shortLabel}</span>
                    </td>
                    <td className="px-4 py-2.5 max-w-xs truncate text-slate-600 dark:text-slate-300" title={a.comment}>
                      {a.comment}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {a.stageDurationHours > 0 ? `${a.stageDurationHours}h` : '—'}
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
