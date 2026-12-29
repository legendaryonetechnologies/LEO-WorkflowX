import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  GitBranch,
} from 'lucide-react';
import { useWorkflowStore } from '../store/useWorkflowStore';
import { ALL_ROLES, ROLE_META, hasPermission } from '../domain/permissions';
import {
  OPERATOR_LABELS,
  formatCondition,
  validateWorkflowGraph,
} from '../domain/rulesEngine';
import type { ConditionOperator, RoleId, StageNode } from '../domain/types';
import { slugifyKey } from '../lib/utils';
import {
  Badge,
  Button,
  Card,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
} from '../components/ui/Primitives';

const NODE_COLORS: Record<StageNode['color'], { fill: string; stroke: string; text: string }> = {
  indigo: { fill: '#eef2ff', stroke: '#4f46e5', text: '#312e81' },
  lime: { fill: '#f7fee7', stroke: '#65a30d', text: '#365314' },
  sky: { fill: '#f0f9ff', stroke: '#0284c7', text: '#0c4a6e' },
  amber: { fill: '#fffbeb', stroke: '#d97706', text: '#78350f' },
  rose: { fill: '#fff1f2', stroke: '#e11d48', text: '#881337' },
  slate: { fill: '#f1f5f9', stroke: '#64748b', text: '#1e293b' },
};

export const StageDesignerPage: React.FC = () => {
  const { templateId } = useParams();
  const navigate = useNavigate();
  const {
    templates,
    activeRole,
    addStage,
    deleteStage,
    addTransition,
    deleteTransition,
    publishTemplate,
    addToast,
  } = useWorkflowStore();

  const activeTpl = templates.find((t) => t.id === templateId) ?? templates[0];
  const canEdit = hasPermission(activeRole, 'stages.edit');

  const [stageModalOpen, setStageModalOpen] = useState(false);
  const [trModalOpen, setTrModalOpen] = useState(false);

  const [stgName, setStgName] = useState('');
  const [stgRole, setStgRole] = useState<RoleId>('approver');
  const [stgTimeout, setStgTimeout] = useState(48);
  const [stgColor, setStgColor] = useState<StageNode['color']>('sky');
  const [stgInitial, setStgInitial] = useState(false);
  const [stgTerminal, setStgTerminal] = useState(false);
  const [stgOutcome, setStgOutcome] = useState<'approved' | 'rejected'>('approved');

  const [trFrom, setTrFrom] = useState('');
  const [trTo, setTrTo] = useState('');
  const [trLabel, setTrLabel] = useState('');
  const [trRole, setTrRole] = useState<RoleId | 'any'>('approver');
  const [trCondField, setTrCondField] = useState('');
  const [trCondOp, setTrCondOp] = useState<ConditionOperator>('gte');
  const [trCondVal, setTrCondVal] = useState('');

  const validation = useMemo(
    () => (activeTpl ? validateWorkflowGraph(activeTpl.stages, activeTpl.transitions) : null),
    [activeTpl]
  );

  if (!activeTpl || !validation) return null;

  const handleAddStage = (e: React.FormEvent) => {
    e.preventDefault();
    const key = slugifyKey(stgName);
    const count = activeTpl.stages.length;
    const res = addStage(activeTpl.id, {
      key,
      name: stgName.trim(),
      assigneeRole: stgRole,
      description: `${stgName.trim()} review stage.`,
      isInitial: stgInitial,
      isTerminal: stgTerminal,
      terminalOutcome: stgTerminal ? stgOutcome : undefined,
      timeoutHours: stgTerminal ? 0 : Number(stgTimeout) || 24,
      color: stgColor,
      x: 110 + (count % 4) * 210,
      y: 90 + Math.floor(count / 4) * 140,
    });
    if (!res.ok) {
      addToast('Could not add stage', 'error', res.error);
      return;
    }
    setStageModalOpen(false);
    setStgName('');
    addToast('Stage added', 'success', res.data?.name);
  };

  const handleAddTransition = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addTransition(activeTpl.id, {
      fromStageKey: trFrom || activeTpl.stages[0]?.key || '',
      toStageKey: trTo || activeTpl.stages[1]?.key || '',
      actionLabel: trLabel.trim(),
      requiredRole: trRole,
      condition: trCondField
        ? { fieldKey: trCondField, operator: trCondOp, value: trCondVal }
        : null,
    });
    if (!res.ok) {
      addToast('Could not add transition', 'error', res.error);
      return;
    }
    setTrModalOpen(false);
    setTrLabel('');
    setTrCondField('');
    setTrCondVal('');
    addToast('Transition added', 'success');
  };

  const stageByKey = new Map(activeTpl.stages.map((s) => [s.key, s]));
  const nodeW = 156;
  const nodeH = 62;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Stages & Transition Designer"
        subtitle="Validate workflow reachability, eliminate dangling destinations, and define safe explicit conditions."
        badge={<StatusBadge status={activeTpl.status} />}
        actions={
          <>
            <div className="w-60">
              <Select
                value={activeTpl.id}
                onChange={(e) => navigate(`/stage-designer/${e.target.value}`)}
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.refCode} · {t.name}
                  </option>
                ))}
              </Select>
            </div>
            {canEdit && (
              <>
                <Button variant="outline" size="sm" onClick={() => setStageModalOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Add Stage
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setTrFrom(activeTpl.stages[0]?.key ?? '');
                    setTrTo(activeTpl.stages[1]?.key ?? '');
                    setTrModalOpen(true);
                  }}
                >
                  <GitBranch className="h-3.5 w-3.5" /> Add Transition
                </Button>
              </>
            )}
            {hasPermission(activeRole, 'templates.publish') && validation.valid && (
              <Button
                variant="lime"
                size="sm"
                onClick={() => {
                  const res = publishTemplate(activeTpl.id, 'Published after stage graph validation.');
                  if (res.ok) addToast('Template published', 'success', activeTpl.name);
                  else addToast('Publish blocked', 'error', res.error);
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Publish
              </Button>
            )}
          </>
        }
      />

      {/* Reachability Validator Banner */}
      {!validation.valid ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          <p className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-4 w-4" /> Graph Validation Errors ({validation.errors.length})
          </p>
          <ul className="mt-1 list-disc pl-5 space-y-0.5">
            {validation.errors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-limeaccent-200 bg-limeaccent-50/70 px-4 py-2.5 text-xs text-limeaccent-900 dark:border-limeaccent-900 dark:bg-limeaccent-950/30 dark:text-limeaccent-200">
          <span className="flex items-center gap-1.5 font-medium">
            <CheckCircle2 className="h-4 w-4 text-limeaccent-600" />
            Reachability verified: all {activeTpl.stages.length} stages reachable, 0 dangling transitions.
          </span>
          {validation.warnings.length > 0 && (
            <span className="text-amber-700 dark:text-amber-300">
              {validation.warnings[0]}
            </span>
          )}
        </div>
      )}

      {/* Interactive SVG Stage Graph */}
      <Card className="canvas-grid overflow-x-auto p-4">
        <svg
          viewBox="0 0 960 320"
          className="h-[300px] w-full min-w-[760px]"
          role="img"
          aria-label="Workflow Stage Graph"
        >
          <defs>
            <marker
              id="arrowhead"
              markerWidth="8"
              markerHeight="6"
              refX="7"
              refY="3"
              orient="auto"
            >
              <polygon points="0 0, 8 3, 0 6" fill="#4f46e5" />
            </marker>
          </defs>

          {/* Transition edges */}
          {activeTpl.transitions.map((tr) => {
            const from = stageByKey.get(tr.fromStageKey);
            const to = stageByKey.get(tr.toStageKey);
            if (!from || !to) return null;
            const x1 = from.x + nodeW;
            const y1 = from.y + nodeH / 2;
            const x2 = to.x;
            const y2 = to.y + nodeH / 2;
            const mx = (x1 + x2) / 2;
            const my = (y1 + y2) / 2 - 8;
            return (
              <g key={tr.id}>
                <path
                  d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke="#6366f1"
                  strokeWidth={2}
                  markerEnd="url(#arrowhead)"
                />
                <rect
                  x={mx - 48}
                  y={my - 10}
                  width={96}
                  height={18}
                  rx={9}
                  fill="#ffffff"
                  stroke="#c7d2fe"
                />
                <text
                  x={mx}
                  y={my + 2}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="600"
                  fill="#3730a3"
                >
                  {tr.actionLabel.slice(0, 17)}
                </text>
              </g>
            );
          })}

          {/* Stage Nodes */}
          {activeTpl.stages.map((st) => {
            const palette = NODE_COLORS[st.color] ?? NODE_COLORS.indigo;
            const isUnreachable = validation.unreachableStages.includes(st.key);
            return (
              <g key={st.id} transform={`translate(${st.x}, ${st.y})`}>
                <rect
                  width={nodeW}
                  height={nodeH}
                  rx={12}
                  fill={palette.fill}
                  stroke={isUnreachable ? '#e11d48' : palette.stroke}
                  strokeWidth={isUnreachable ? 2.5 : 1.75}
                  strokeDasharray={isUnreachable ? '5 3' : undefined}
                />
                <text
                  x={12}
                  y={23}
                  fontSize="12"
                  fontWeight="700"
                  fill={palette.text}
                >
                  {st.name.slice(0, 20)}
                </text>
                <text x={12} y={40} fontSize="10" fill="#475569">
                  {ROLE_META[st.assigneeRole].shortLabel}
                  {st.timeoutHours > 0 ? ` · ${st.timeoutHours}h SLA` : ' · Terminal'}
                </text>
                {st.isInitial && (
                  <text x={nodeW - 10} y={14} textAnchor="end" fontSize="9" fontWeight="700" fill="#4f46e5">
                    START
                  </text>
                )}
                {st.isTerminal && (
                  <text
                    x={nodeW - 10}
                    y={14}
                    textAnchor="end"
                    fontSize="9"
                    fontWeight="700"
                    fill={st.terminalOutcome === 'rejected' ? '#be123c' : '#4d7c0f'}
                  >
                    END
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </Card>

      {/* Tables: Stages & Transitions */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="overflow-hidden lg:col-span-5">
          <div className="border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Configured Stages ({activeTpl.stages.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 dark:bg-slate-950/60">
                <tr>
                  <th className="px-3 py-2">Stage</th>
                  <th className="px-3 py-2">Assignee Role</th>
                  <th className="px-3 py-2">SLA</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeTpl.stages.map((st) => (
                  <tr key={st.id}>
                    <td className="px-3 py-2">
                      <span className="font-semibold text-slate-900 dark:text-white">{st.name}</span>
                      <div className="flex gap-1 mt-0.5">
                        {st.isInitial && <Badge variant="indigo">Initial</Badge>}
                        {st.isTerminal && (
                          <Badge variant={st.terminalOutcome === 'rejected' ? 'rose' : 'lime'}>
                            {st.terminalOutcome ?? 'Terminal'}
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                      {ROLE_META[st.assigneeRole].shortLabel}
                    </td>
                    <td className="px-3 py-2 text-slate-500">
                      {st.timeoutHours > 0 ? `${st.timeoutHours}h` : '—'}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!canEdit || st.isInitial}
                        onClick={() => {
                          deleteStage(activeTpl.id, st.id);
                          addToast('Stage deleted', 'info', st.name);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="overflow-hidden lg:col-span-7">
          <div className="border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Transitions & Conditions Matrix ({activeTpl.transitions.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 dark:bg-slate-950/60">
                <tr>
                  <th className="px-3 py-2">From → To</th>
                  <th className="px-3 py-2">Action Label</th>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">Condition</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeTpl.transitions.map((tr) => {
                  const fromName = stageByKey.get(tr.fromStageKey)?.name ?? tr.fromStageKey;
                  const toName = stageByKey.get(tr.toStageKey)?.name ?? tr.toStageKey;
                  return (
                    <tr key={tr.id}>
                      <td className="px-3 py-2 whitespace-nowrap font-medium text-slate-800 dark:text-slate-200">
                        {fromName} <ArrowRight className="inline h-3 w-3 text-brand-500" /> {toName}
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant="indigo">{tr.actionLabel}</Badge>
                      </td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                        {tr.requiredRole === 'any'
                          ? 'Any'
                          : ROLE_META[tr.requiredRole].shortLabel}
                      </td>
                      <td className="px-3 py-2 text-[11px] text-slate-500">
                        {formatCondition(tr.condition, activeTpl.fields)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={!canEdit}
                          onClick={() => {
                            deleteTransition(activeTpl.id, tr.id);
                            addToast('Transition removed', 'info');
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Add Stage Modal */}
      <Modal open={stageModalOpen} onClose={() => setStageModalOpen(false)} title="Add Workflow Stage">
        <form onSubmit={handleAddStage} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold">Stage Name *</label>
            <Input required value={stgName} onChange={(e) => setStgName(e.target.value)} placeholder="e.g., Legal Compliance Review" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold">Assignee Role</label>
              <Select value={stgRole} onChange={(e) => setStgRole(e.target.value as RoleId)}>
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>{ROLE_META[r].label}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Timeout SLA (Hours)</label>
              <Input type="number" min={0} value={stgTimeout} onChange={(e) => setStgTimeout(Number(e.target.value))} />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-semibold">Node Accent Color</label>
            <Select value={stgColor} onChange={(e) => setStgColor(e.target.value as StageNode['color'])}>
              <option value="indigo">Indigo</option>
              <option value="sky">Sky</option>
              <option value="amber">Amber</option>
              <option value="lime">Lime</option>
              <option value="rose">Rose</option>
              <option value="slate">Slate</option>
            </Select>
          </div>
          <div className="flex flex-wrap gap-4 pt-1">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={stgInitial} onChange={(e) => setStgInitial(e.target.checked)} />
              <span>Initial (start) stage</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={stgTerminal} onChange={(e) => setStgTerminal(e.target.checked)} />
              <span>Terminal (closing) stage</span>
            </label>
          </div>
          {stgTerminal && (
            <div>
              <label className="mb-1 block font-semibold">Terminal Outcome</label>
              <Select value={stgOutcome} onChange={(e) => setStgOutcome(e.target.value as 'approved' | 'rejected')}>
                <option value="approved">Approved / Completed</option>
                <option value="rejected">Rejected / Declined</option>
              </Select>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setStageModalOpen(false)}>Cancel</Button>
            <Button type="submit">Add Stage</Button>
          </div>
        </form>
      </Modal>

      {/* Add Transition Modal */}
      <Modal open={trModalOpen} onClose={() => setTrModalOpen(false)} title="Add Transition Rule">
        <form onSubmit={handleAddTransition} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold">From Stage</label>
              <Select value={trFrom} onChange={(e) => setTrFrom(e.target.value)}>
                {activeTpl.stages.map((s) => (
                  <option key={s.key} value={s.key}>{s.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Allowed Next Stage</label>
              <Select value={trTo} onChange={(e) => setTrTo(e.target.value)}>
                {activeTpl.stages.map((s) => (
                  <option key={s.key} value={s.key}>{s.name}</option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold">Action Label *</label>
              <Input required value={trLabel} onChange={(e) => setTrLabel(e.target.value)} placeholder="e.g., Approve & Escalate" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Required Role</label>
              <Select value={trRole} onChange={(e) => setTrRole(e.target.value as RoleId | 'any')}>
                <option value="any">Any permitted reviewer</option>
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>{ROLE_META[r].label}</option>
                ))}
              </Select>
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2 dark:border-slate-700 dark:bg-slate-950/60">
            <p className="font-semibold text-slate-700 dark:text-slate-300">Optional Explicit Condition</p>
            <Select value={trCondField} onChange={(e) => setTrCondField(e.target.value)}>
              <option value="">Always allowed (no condition)</option>
              {activeTpl.fields.map((f) => (
                <option key={f.key} value={f.key}>{f.label} ({f.key})</option>
              ))}
            </Select>
            {trCondField && (
              <div className="grid grid-cols-2 gap-2">
                <Select value={trCondOp} onChange={(e) => setTrCondOp(e.target.value as ConditionOperator)}>
                  {Object.entries(OPERATOR_LABELS).map(([op, label]) => (
                    <option key={op} value={op}>{label}</option>
                  ))}
                </Select>
                <Input placeholder="Value" value={trCondVal} onChange={(e) => setTrCondVal(e.target.value)} />
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setTrModalOpen(false)}>Cancel</Button>
            <Button type="submit">Add Transition</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
