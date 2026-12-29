import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Printer,
  Archive,
  Ban,
  CheckCircle2,
  MessageSquarePlus,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import { useWorkflowStore } from '../store/useWorkflowStore';
import { ROLE_META, hasPermission } from '../domain/permissions';
import { getAvailableTransitions, isRequestOverdue } from '../domain/rulesEngine';
import { formatDisplayDate, formatDisplayDateTime } from '../lib/utils';
import { DynamicFormRenderer } from '../components/DynamicFormRenderer';
import {
  Badge,
  Button,
  Card,
  PageHeader,
  PriorityBadge,
  StatusBadge,
  Textarea,
} from '../components/ui/Primitives';

export const RequestDetailPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [decisionComment, setDecisionComment] = useState('');
  const [noteText, setNoteText] = useState('');

  const {
    requests,
    templates,
    staff,
    auditLogs,
    activeRole,
    settings,
    performTransition,
    addRequestComment,
    cancelRequest,
    archiveRequest,
    addToast,
  } = useWorkflowStore();

  const req = requests.find((r) => r.id === id);
  if (!req) {
    return (
      <div className="space-y-4">
        <Button variant="outline" size="sm" onClick={() => navigate('/requests')}>
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Inbox
        </Button>
        <Card className="p-8 text-center">
          <p className="text-sm font-semibold">Request instance not found.</p>
        </Card>
      </div>
    );
  }

  const tpl = templates.find((t) => t.id === req.templateId);
  const requester = staff.find((m) => m.id === req.requesterId);
  const assignee = staff.find((m) => m.id === req.assigneeId);
  const currentStage = req.snapshot.stages.find((s) => s.key === req.currentStageKey);
  const availableTransitions = getAvailableTransitions(req);
  const reqAudits = auditLogs.filter((a) => a.instanceId === req.id);
  const overdue = isRequestOverdue(req) || req.overdueFlagged;
  const canApprove = hasPermission(activeRole, 'requests.approve');

  const handleTransition = (transitionId: string, label: string) => {
    const res = performTransition(req.id, transitionId, decisionComment);
    if (!res.ok) {
      addToast('Transition blocked', 'error', res.error);
      return;
    }
    setDecisionComment('');
    addToast('Stage transitioned', 'success', `Action "${label}" logged to audit trail.`);
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addRequestComment(req.id, noteText);
    if (!res.ok) {
      addToast('Cannot add comment', 'error', res.error);
      return;
    }
    setNoteText('');
    addToast('Comment recorded', 'success');
  };

  return (
    <div className="space-y-5">
      <div className="no-print flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate('/requests')}>
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Inbox
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" /> Print Summary
          </Button>
          {hasPermission(activeRole, 'requests.cancel') &&
            req.status !== 'approved' &&
            req.status !== 'rejected' &&
            req.status !== 'cancelled' && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const res = cancelRequest(req.id, decisionComment || 'Cancelled by user');
                  if (res.ok) addToast('Request cancelled', 'info', req.refCode);
                  else addToast('Blocked', 'error', res.error);
                }}
              >
                <Ban className="h-3.5 w-3.5 text-rose-500" /> Cancel
              </Button>
            )}
          {hasPermission(activeRole, 'requests.cancel') && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                archiveRequest(req.id, !req.archived);
                addToast(req.archived ? 'Restored from archive' : 'Archived request', 'info', req.refCode);
              }}
            >
              <Archive className="h-3.5 w-3.5" /> {req.archived ? 'Restore' : 'Archive'}
            </Button>
          )}
        </div>
      </div>

      <PageHeader
        title={`${req.refCode} · ${req.title}`}
        subtitle={`${tpl?.name ?? 'Workflow'} · Preserved Snapshot v${req.templateVersionNumber}`}
        badge={
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={req.status} />
            <PriorityBadge priority={req.priority} />
            {overdue && <Badge variant="rose">Overdue SLA</Badge>}
            {req.archived && <Badge variant="slate">Archived</Badge>}
          </div>
        }
      />

      {/* Stage Stepper */}
      <Card className="p-4 overflow-x-auto">
        <div className="flex min-w-[540px] items-center justify-between gap-2">
          {req.snapshot.stages.map((st, idx) => {
            const isCurrent = st.key === req.currentStageKey;
            const visited = reqAudits.some((a) => a.toStage === st.name || a.fromStage === st.name);
            return (
              <React.Fragment key={st.id}>
                <div
                  className={`flex flex-1 flex-col rounded-lg border px-3 py-2 text-xs transition ${
                    isCurrent
                      ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-500/20 dark:bg-brand-950/60'
                      : visited
                      ? 'border-limeaccent-300 bg-limeaccent-50/70 dark:border-limeaccent-800 dark:bg-limeaccent-950/30'
                      : 'border-slate-200 bg-slate-50/60 opacity-70 dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold text-slate-900 dark:text-white truncate">
                      {st.name}
                    </span>
                    {visited && !isCurrent && (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-limeaccent-600" />
                    )}
                    {isCurrent && <Clock className="h-3.5 w-3.5 shrink-0 text-brand-600" />}
                  </div>
                  <span className="mt-0.5 text-[10px] text-slate-500">
                    {ROLE_META[st.assigneeRole].shortLabel}
                    {st.timeoutHours > 0 ? ` · ${st.timeoutHours}h` : ''}
                  </span>
                </div>
                {idx < req.snapshot.stages.length - 1 && (
                  <span className="text-slate-300 dark:text-slate-600">→</span>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Submitted Dynamic Form Snapshot */}
        <div className="space-y-5 lg:col-span-7">
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Submitted Form Responses (Immutable v{req.templateVersionNumber})
              </h2>
              <Badge variant="indigo">{req.snapshot.fields.length} Fields</Badge>
            </div>
            <DynamicFormRenderer
              fields={req.snapshot.fields}
              values={req.responses}
              readOnly
            />
          </Card>

          {/* Audit Timeline */}
          <Card className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
              Request Timeline & Audit History ({reqAudits.length})
            </h2>
            {reqAudits.length === 0 ? (
              <p className="text-xs text-slate-400">No history entries recorded.</p>
            ) : (
              <div className="space-y-3 border-l-2 border-slate-200 pl-4 dark:border-slate-700">
                {reqAudits.map((a) => {
                  const reviewer = staff.find((m) => m.id === a.reviewerId);
                  return (
                    <div key={a.id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-brand-600 ring-4 ring-white dark:ring-slate-900" />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          {a.action}
                          {a.fromStage && a.toStage && a.fromStage !== a.toStage && (
                            <span className="ml-1.5 font-normal text-slate-500">
                              ({a.fromStage} → {a.toStage})
                            </span>
                          )}
                        </span>
                        <StatusBadge status={a.outcome} />
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                        {a.comment}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        {reviewer?.name ?? a.reviewerRole} · {formatDisplayDateTime(a.timestamp)}
                        {a.stageDurationHours > 0 ? ` · ${a.stageDurationHours}h in stage` : ''}
                        {a.exception ? ' · SLA Exception' : ''}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Right: Metadata & Legal Transition Controls */}
        <div className="space-y-4 lg:col-span-5">
          {req.exceptionNotes && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <p className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4" /> Exception Note
              </p>
              <p className="mt-0.5">{req.exceptionNotes}</p>
            </div>
          )}

          <Card className="p-4">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
              Assignment & SLA
            </h2>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-slate-400">Requester</dt>
                <dd className="font-semibold text-slate-800 dark:text-slate-200">{requester?.name ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Current Assignee</dt>
                <dd className="font-semibold text-slate-800 dark:text-slate-200">
                  {assignee?.name ?? ROLE_META[req.assigneeRole].label}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Current Stage</dt>
                <dd className="font-semibold text-slate-800 dark:text-slate-200">{currentStage?.name ?? req.currentStageKey}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Due Date</dt>
                <dd className={`font-semibold ${overdue ? 'text-rose-600' : 'text-slate-800 dark:text-slate-200'}`}>
                  {formatDisplayDate(req.dueDate, settings.dateFormat)}
                </dd>
              </div>
            </dl>
          </Card>

          {/* Legal Transitions Panel */}
          <Card className="no-print p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Workflow Actions
            </h2>
            {availableTransitions.length === 0 ? (
              <p className="text-xs text-slate-400">
                No legal transitions available (this request is in a terminal or closed stage).
              </p>
            ) : !canApprove ? (
              <p className="rounded-lg bg-slate-100 p-3 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                Your active demo role (<strong>{ROLE_META[activeRole].label}</strong>) is read-only for approvals. Switch role in the header to test transitions.
              </p>
            ) : (
              <>
                <Textarea
                  rows={2}
                  value={decisionComment}
                  onChange={(e) => setDecisionComment(e.target.value)}
                  placeholder="Optional reviewer comment recorded with this decision..."
                />
                <div className="flex flex-wrap gap-2">
                  {availableTransitions.map((tr) => {
                    const target = req.snapshot.stages.find((s) => s.key === tr.toStageKey);
                    const isReject = target?.terminalOutcome === 'rejected';
                    const isApprove = target?.terminalOutcome === 'approved';
                    const roleOk =
                      tr.requiredRole === 'any' ||
                      activeRole === 'operations_admin' ||
                      tr.requiredRole === activeRole;
                    return (
                      <Button
                        key={tr.id}
                        size="sm"
                        disabled={!roleOk}
                        variant={isReject ? 'danger' : isApprove ? 'lime' : 'primary'}
                        onClick={() => handleTransition(tr.id, tr.actionLabel)}
                        title={
                          roleOk
                            ? `Move to ${target?.name}`
                            : `Requires role: ${ROLE_META[tr.requiredRole as keyof typeof ROLE_META]?.label}`
                        }
                      >
                        {tr.actionLabel}
                      </Button>
                    );
                  })}
                </div>
                <p className="text-[10px] text-slate-400">
                  Transitions validate stage reachability, explicit field conditions, and active role permissions.
                </p>
              </>
            )}
          </Card>

          {/* Add Comment */}
          <Card className="no-print p-4">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Internal Note / Comment
            </h2>
            <form onSubmit={handleAddComment} className="space-y-2">
              <Textarea
                rows={2}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Add a traceable comment to this request..."
              />
              <Button type="submit" size="sm" variant="outline">
                <MessageSquarePlus className="h-3.5 w-3.5" /> Record Comment
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
};
