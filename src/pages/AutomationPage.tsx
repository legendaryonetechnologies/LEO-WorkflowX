import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Play,
  Trash2,
  FlaskConical,
  Power,
  Zap,
  History,
} from 'lucide-react';
import { useWorkflowStore } from '../store/useWorkflowStore';
import { hasPermission } from '../domain/permissions';
import { OPERATOR_LABELS, formatCondition } from '../domain/rulesEngine';
import type {
  AutomationActionType,
  AutomationTriggerType,
  ConditionOperator,
} from '../domain/types';
import { formatDisplayDateTime } from '../lib/utils';
import {
  Badge,
  Button,
  Card,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../components/ui/Primitives';

const TRIGGERS: { value: AutomationTriggerType; label: string }[] = [
  { value: 'on_submit', label: 'On Request Submit' },
  { value: 'on_stage_enter', label: 'On Stage Enter' },
  { value: 'on_approve', label: 'On Approval' },
  { value: 'on_reject', label: 'On Rejection' },
  { value: 'deadline_scan', label: 'Deadline Scan (Local)' },
];

const ACTIONS: { value: AutomationActionType; label: string }[] = [
  { value: 'set_priority', label: 'Set Priority (low/medium/high/urgent)' },
  { value: 'assign_role', label: 'Assign Role' },
  { value: 'escalate_role', label: 'Escalate Role & Priority' },
  { value: 'flag_overdue', label: 'Flag Overdue' },
  { value: 'add_notice', label: 'Post Local Notice Banner' },
  { value: 'record_exception', label: 'Record Exception Note' },
];

export const AutomationPage: React.FC = () => {
  const [tab, setTab] = useState<'rules' | 'logs'>('rules');
  const [createOpen, setCreateOpen] = useState(false);
  const [testRuleId, setTestRuleId] = useState<string | null>(null);
  const [testInstanceId, setTestInstanceId] = useState('');

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [triggerType, setTriggerType] = useState<AutomationTriggerType>('on_submit');
  const [templateId, setTemplateId] = useState('all');
  const [actionType, setActionType] = useState<AutomationActionType>('set_priority');
  const [targetValue, setTargetValue] = useState('high');
  const [timerLabel, setTimerLabel] = useState('Immediate on event');
  const [condField, setCondField] = useState('');
  const [condOp, setCondOp] = useState<ConditionOperator>('gte');
  const [condVal, setCondVal] = useState('');

  const {
    automationRules,
    runLogs,
    templates,
    requests,
    activeRole,
    createAutomationRule,
    toggleAutomationRule,
    deleteAutomationRule,
    runDeadlineScan,
    testAutomationRule,
    addToast,
  } = useWorkflowStore();

  const canEdit = hasPermission(activeRole, 'automation.edit');
  const selectedTpl = templates.find((t) => t.id === templateId);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createAutomationRule({
      name: name.trim(),
      description: description.trim() || `${triggerType} → ${actionType}`,
      triggerType,
      templateId,
      condition: condField
        ? { fieldKey: condField, operator: condOp, value: condVal }
        : null,
      actionType,
      targetValue: targetValue.trim(),
      timerLabel,
      enabled: true,
    });
    if (!res.ok) {
      addToast('Cannot create rule', 'error', res.error);
      return;
    }
    setCreateOpen(false);
    setName('');
    setDescription('');
    setCondField('');
    setCondVal('');
    addToast('Automation rule created', 'success', res.data?.refCode);
  };

  const handleScan = () => {
    const res = runDeadlineScan();
    if (res.ok && res.data) {
      addToast(
        'Deadline scan completed',
        res.data.flagged > 0 ? 'warning' : 'success',
        `Flagged ${res.data.flagged} newly overdue request(s).`
      );
      setTab('logs');
    }
  };

  const activeRuleForTest = useMemo(
    () => automationRules.find((r) => r.id === testRuleId),
    [automationRules, testRuleId]
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Automation Rules & Run Logs"
        subtitle="Safe deterministic local rules triggered by workflow events and manual/startup deadline scans. Zero arbitrary JS or external sends."
        badge={<Badge variant="lime">Local Simulation Only</Badge>}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={handleScan}>
              <Play className="h-3.5 w-3.5 text-limeaccent-600" /> Run Deadline Scan
            </Button>
            {canEdit && (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> New Rule
              </Button>
            )}
          </>
        }
      />

      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setTab('rules')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
            tab === 'rules' ? 'bg-brand-600 text-white' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <Zap className="h-3.5 w-3.5" /> Rules ({automationRules.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('logs')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
            tab === 'logs' ? 'bg-brand-600 text-white' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <History className="h-3.5 w-3.5" /> Run Logs ({runLogs.length})
        </button>
      </div>

      {tab === 'rules' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-950/60">
                <tr>
                  <th className="px-4 py-3">Rule ID</th>
                  <th className="px-4 py-3">Name & Scope</th>
                  <th className="px-4 py-3">Trigger</th>
                  <th className="px-4 py-3">Condition</th>
                  <th className="px-4 py-3">Action / Target</th>
                  <th className="px-4 py-3">Runs</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {automationRules.map((rule) => {
                  const tpl =
                    rule.templateId === 'all'
                      ? null
                      : templates.find((t) => t.id === rule.templateId);
                  return (
                    <tr key={rule.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono text-[11px] font-semibold text-brand-600 dark:text-brand-400">
                        {rule.refCode}
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <p className="font-semibold text-slate-900 dark:text-white">{rule.name}</p>
                        <p className="text-[11px] text-slate-500">
                          Scope: {tpl ? tpl.name : 'All Templates'} · {rule.timerLabel}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="indigo">{rule.triggerType}</Badge>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-600 dark:text-slate-300">
                        {formatCondition(rule.condition, tpl?.fields)}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-700 dark:text-slate-200">
                        <strong>{rule.actionType}</strong> → {rule.targetValue}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-300">
                        {rule.runCount}
                      </td>
                      <td className="px-4 py-3">
                        {rule.enabled ? (
                          <Badge variant="lime">Enabled</Badge>
                        ) : (
                          <Badge variant="slate">Paused</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="ghost"
                          title="Dry-run test against a request"
                          onClick={() => {
                            setTestRuleId(rule.id);
                            setTestInstanceId(requests[0]?.id ?? '');
                          }}
                        >
                          <FlaskConical className="h-3.5 w-3.5 text-brand-600" />
                        </Button>
                        {canEdit && (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              title="Toggle enabled"
                              onClick={() => {
                                toggleAutomationRule(rule.id);
                                addToast(
                                  rule.enabled ? 'Rule paused' : 'Rule enabled',
                                  'info',
                                  rule.name
                                );
                              }}
                            >
                              <Power className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              title="Delete rule"
                              onClick={() => {
                                deleteAutomationRule(rule.id);
                                addToast('Rule deleted', 'info', rule.name);
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                            </Button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-950/60">
                <tr>
                  <th className="px-4 py-3">Log Ref</th>
                  <th className="px-4 py-3">Rule</th>
                  <th className="px-4 py-3">Trigger</th>
                  <th className="px-4 py-3">Instance</th>
                  <th className="px-4 py-3">Outcome</th>
                  <th className="px-4 py-3">Summary (Simulated Local)</th>
                  <th className="px-4 py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {runLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                      {log.refCode}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-200">
                      {log.ruleName}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant="indigo">{log.triggerType}</Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      {log.instanceId ? (
                        <Link
                          to={`/requests/${log.instanceId}`}
                          className="font-mono text-[11px] text-brand-600 hover:underline dark:text-brand-400"
                        >
                          {log.instanceRef}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={log.outcome} />
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                      {log.summary}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                      {formatDisplayDateTime(log.timestamp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create Rule Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Local Automation Rule">
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold">Rule Name *</label>
            <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Flag Large Advance Requests" />
          </div>
          <div>
            <label className="mb-1 block font-semibold">Description</label>
            <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold">Trigger Event</label>
              <Select value={triggerType} onChange={(e) => setTriggerType(e.target.value as AutomationTriggerType)}>
                {TRIGGERS.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Template Scope</label>
              <Select value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
                <option value="all">All Templates</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold">Action Type</label>
              <Select value={actionType} onChange={(e) => setActionType(e.target.value as AutomationActionType)}>
                {ACTIONS.map((a) => (
                  <option key={a.value} value={a.value}>{a.label}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Target Value *</label>
              <Input required value={targetValue} onChange={(e) => setTargetValue(e.target.value)} placeholder="urgent / approver / message" />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-semibold">Timer / Label</label>
            <Input value={timerLabel} onChange={(e) => setTimerLabel(e.target.value)} />
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2 dark:border-slate-700 dark:bg-slate-950/60">
            <p className="font-semibold text-slate-700 dark:text-slate-300">Optional Field Condition</p>
            <Input
              placeholder="Field key (e.g., cost_inr)"
              value={condField}
              onChange={(e) => setCondField(e.target.value)}
            />
            {selectedTpl && (
              <p className="text-[10px] text-slate-400">
                Available keys: {selectedTpl.fields.map((f) => f.key).join(', ')}
              </p>
            )}
            {condField && (
              <div className="grid grid-cols-2 gap-2">
                <Select value={condOp} onChange={(e) => setCondOp(e.target.value as ConditionOperator)}>
                  {Object.entries(OPERATOR_LABELS).map(([op, label]) => (
                    <option key={op} value={op}>{label}</option>
                  ))}
                </Select>
                <Input placeholder="Value" value={condVal} onChange={(e) => setCondVal(e.target.value)} />
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Save Rule</Button>
          </div>
        </form>
      </Modal>

      {/* Dry-run Test Modal */}
      <Modal
        open={Boolean(activeRuleForTest)}
        onClose={() => setTestRuleId(null)}
        title="Dry-Run Rule Test"
        subtitle={activeRuleForTest?.name}
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-500">
            Evaluates the rule condition against a stored request instance without modifying the request. The result is logged under Run Logs.
          </p>
          <Select value={testInstanceId} onChange={(e) => setTestInstanceId(e.target.value)}>
            {requests.map((r) => (
              <option key={r.id} value={r.id}>
                {r.refCode} · {r.title}
              </option>
            ))}
          </Select>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setTestRuleId(null)}>Cancel</Button>
            <Button
              variant="lime"
              onClick={() => {
                if (!activeRuleForTest || !testInstanceId) return;
                testAutomationRule(activeRuleForTest.id, testInstanceId);
                setTestRuleId(null);
                setTab('logs');
                addToast('Dry run logged', 'success', 'Check Run Logs for evaluation outcome.');
              }}
            >
              Execute Dry Run
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
