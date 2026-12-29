import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Plus,
  ArrowUp,
  ArrowDown,
  Trash2,
  Eye,
  Table2,
  CheckCircle2,
  LayoutTemplate,
  AlertCircle,
} from 'lucide-react';
import { useWorkflowStore } from '../store/useWorkflowStore';
import { hasPermission } from '../domain/permissions';
import {
  OPERATOR_LABELS,
  formatCondition,
  validateFormResponses,
} from '../domain/rulesEngine';
import type { ConditionOperator, FieldType, FormField } from '../domain/types';
import { slugifyKey } from '../lib/utils';
import { DynamicFormRenderer } from '../components/DynamicFormRenderer';
import {
  Badge,
  Button,
  Card,
  Input,
  PageHeader,
  Select,
  StatusBadge,
} from '../components/ui/Primitives';

const FIELD_TYPES: { value: FieldType; label: string }[] = [
  { value: 'text', label: 'Short Text' },
  { value: 'textarea', label: 'Long Text (Area)' },
  { value: 'number', label: 'Number / Currency' },
  { value: 'select', label: 'Dropdown Select' },
  { value: 'date', label: 'Date Picker' },
  { value: 'checkbox', label: 'Checkbox / Boolean' },
];

export const FormBuilderPage: React.FC = () => {
  const { templateId } = useParams();
  const navigate = useNavigate();
  const {
    templates,
    activeRole,
    addFormField,
    updateFormField,
    deleteFormField,
    reorderFormField,
    addToast,
  } = useWorkflowStore();

  const activeTpl = templates.find((t) => t.id === templateId) ?? templates[0];
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(
    activeTpl?.fields[0]?.id ?? null
  );
  const [viewMode, setViewMode] = useState<'canvas' | 'table'>('canvas');
  const [previewValues, setPreviewValues] = useState<Record<string, string | number | boolean>>({});
  const [previewErrors, setPreviewErrors] = useState<Record<string, string>>({});
  const [previewValidated, setPreviewValidated] = useState(false);

  const canEdit = hasPermission(activeRole, 'forms.edit');

  const sortedFields = useMemo(
    () => (activeTpl ? [...activeTpl.fields].sort((a, b) => a.order - b.order) : []),
    [activeTpl]
  );

  const selectedField: FormField | undefined =
    sortedFields.find((f) => f.id === selectedFieldId) ?? sortedFields[0];

  if (!activeTpl) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm text-slate-500">Create a workflow template first to design forms.</p>
      </Card>
    );
  }

  const handleAddField = (type: FieldType) => {
    const idx = activeTpl.fields.length + 1;
    const baseLabel = `New ${type.charAt(0).toUpperCase() + type.slice(1)} Field ${idx}`;
    const key = `${slugifyKey(type)}_${idx}_${Date.now().toString(36).slice(-2)}`;
    const res = addFormField(activeTpl.id, {
      key,
      label: baseLabel,
      type,
      required: false,
      defaultValue: type === 'checkbox' ? 'false' : '',
      options: type === 'select' ? ['Option A', 'Option B', 'Option C'] : [],
      min: type === 'number' ? 0 : undefined,
      max: type === 'number' ? 100000 : undefined,
      unit: type === 'number' ? 'INR' : undefined,
      visibilityRule: null,
    });
    if (!res.ok) {
      addToast('Cannot add field', 'error', res.error);
      return;
    }
    if (res.data) setSelectedFieldId(res.data.id);
    addToast('Field added to form schema', 'success', baseLabel);
  };

  const handleValidatePreview = () => {
    const errs = validateFormResponses(sortedFields, previewValues);
    setPreviewErrors(errs);
    setPreviewValidated(true);
    if (Object.keys(errs).length === 0) {
      addToast('Preview validation passed', 'success', 'All visible required and bounded fields are valid.');
    } else {
      addToast('Validation issues found', 'warning', `${Object.keys(errs).length} field(s) need attention.`);
    }
  };

  const otherFields = sortedFields.filter((f) => f.id !== selectedField?.id);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Form Builder"
        subtitle="Configure dynamic fields, numeric bounds, defaults, and safe enumerated visibility rules."
        badge={<StatusBadge status={activeTpl.status} />}
        actions={
          <>
            <div className="w-60">
              <Select
                value={activeTpl.id}
                onChange={(e) => {
                  setPreviewValues({});
                  setPreviewErrors({});
                  setPreviewValidated(false);
                  navigate(`/form-builder/${e.target.value}`);
                }}
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.refCode} · {t.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setViewMode('canvas')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium ${
                  viewMode === 'canvas'
                    ? 'bg-brand-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                <LayoutTemplate className="h-3.5 w-3.5" /> Canvas
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium ${
                  viewMode === 'table'
                    ? 'bg-brand-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" /> Table
              </button>
            </div>
          </>
        }
      />

      {viewMode === 'table' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-950/60">
                <tr>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Field ID</th>
                  <th className="px-4 py-3">Label</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Required</th>
                  <th className="px-4 py-3">Default / Options</th>
                  <th className="px-4 py-3">Bounds</th>
                  <th className="px-4 py-3">Visibility Rule</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {sortedFields.map((f, idx) => (
                  <tr key={f.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono text-slate-500">#{f.order}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-brand-600 dark:text-brand-400">
                      {f.key}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">
                      {f.label}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant="indigo">{f.type}</Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      {f.required ? <Badge variant="lime">Required</Badge> : <Badge variant="slate">Optional</Badge>}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500 max-w-xs truncate">
                      {f.type === 'select' ? f.options.join(', ') : f.defaultValue || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                      {f.type === 'number'
                        ? `${f.min ?? '—'} .. ${f.max ?? '—'} ${f.unit ?? ''}`
                        : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                      {f.visibilityRule?.fieldKey
                        ? formatCondition(f.visibilityRule, sortedFields)
                        : 'Always visible'}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!canEdit || idx === 0}
                        onClick={() => reorderFormField(activeTpl.id, f.id, 'up')}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!canEdit || idx === sortedFields.length - 1}
                        onClick={() => reorderFormField(activeTpl.id, f.id, 'down')}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!canEdit}
                        onClick={() => {
                          deleteFormField(activeTpl.id, f.id);
                          addToast('Field removed', 'info', f.label);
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
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left: Field Palette & Order */}
          <Card className="p-3.5 lg:col-span-3 space-y-4">
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Add Field Type
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {FIELD_TYPES.map((ft) => (
                  <button
                    key={ft.value}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => handleAddField(ft.value)}
                    className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-medium text-slate-700 transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                  >
                    <Plus className="h-3 w-3 shrink-0" />
                    <span className="truncate">{ft.value}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Schema Fields ({sortedFields.length})
              </p>
              <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-0.5">
                {sortedFields.map((f, idx) => {
                  const active = selectedField?.id === f.id;
                  return (
                    <div
                      key={f.id}
                      onClick={() => setSelectedFieldId(f.id)}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs transition ${
                        active
                          ? 'border-brand-500 bg-brand-50/70 dark:border-brand-500 dark:bg-brand-950/50'
                          : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900 dark:text-white">
                          {f.order}. {f.label}
                        </p>
                        <p className="truncate font-mono text-[10px] text-slate-400">
                          {f.key} · {f.type}
                          {f.required ? ' *' : ''}
                        </p>
                      </div>
                      {canEdit && (
                        <div className="flex shrink-0 items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => reorderFormField(activeTpl.id, f.id, 'up')}
                            className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-30 dark:hover:bg-slate-700"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === sortedFields.length - 1}
                            onClick={() => reorderFormField(activeTpl.id, f.id, 'down')}
                            className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-30 dark:hover:bg-slate-700"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </Card>

          {/* Center: Live Validation Preview Canvas */}
          <Card className="canvas-grid p-5 lg:col-span-5">
            <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 shadow-sm dark:border-slate-700 dark:bg-slate-900/95">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-brand-600" />
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  Live Form & Rule Preview
                </span>
              </div>
              <Button size="sm" variant="lime" onClick={handleValidatePreview}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Test Validation
              </Button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
              {previewValidated && Object.keys(previewErrors).length === 0 && (
                <div className="mb-3 flex items-center gap-2 rounded-lg bg-limeaccent-50 px-3 py-2 text-xs font-medium text-limeaccent-800 dark:bg-limeaccent-950/50 dark:text-limeaccent-300">
                  <CheckCircle2 className="h-4 w-4" /> All visible fields passed validation.
                </div>
              )}
              {previewValidated && Object.keys(previewErrors).length > 0 && (
                <div className="mb-3 flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                  <AlertCircle className="h-4 w-4" /> {Object.keys(previewErrors).length} field error(s) below.
                </div>
              )}
              <DynamicFormRenderer
                fields={sortedFields}
                values={previewValues}
                errors={previewErrors}
                showRuleHints
                onChange={(k, v) => {
                  setPreviewValues((prev) => ({ ...prev, [k]: v }));
                  if (previewErrors[k]) {
                    setPreviewErrors((prev) => {
                      const next = { ...prev };
                      delete next[k];
                      return next;
                    });
                  }
                }}
              />
            </div>
          </Card>

          {/* Right: Field Property Inspector */}
          <Card className="p-4 lg:col-span-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5 dark:border-slate-800">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Field Inspector
              </h2>
              {selectedField && canEdit && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    deleteFormField(activeTpl.id, selectedField.id);
                    setSelectedFieldId(null);
                    addToast('Field deleted', 'info', selectedField.label);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                </Button>
              )}
            </div>

            {!selectedField ? (
              <p className="py-10 text-center text-xs text-slate-400">
                Select or add a field to edit its properties.
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Label
                  </label>
                  <Input
                    disabled={!canEdit}
                    value={selectedField.label}
                    onChange={(e) =>
                      updateFormField(activeTpl.id, selectedField.id, { label: e.target.value })
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                      Field ID (Key)
                    </label>
                    <Input
                      disabled={!canEdit}
                      className="font-mono text-xs"
                      value={selectedField.key}
                      onChange={(e) =>
                        updateFormField(activeTpl.id, selectedField.id, {
                          key: slugifyKey(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                      Input Type
                    </label>
                    <Select
                      disabled={!canEdit}
                      value={selectedField.type}
                      onChange={(e) =>
                        updateFormField(activeTpl.id, selectedField.id, {
                          type: e.target.value as FieldType,
                        })
                      }
                    >
                      {FIELD_TYPES.map((ft) => (
                        <option key={ft.value} value={ft.value}>
                          {ft.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={selectedField.required}
                    onChange={(e) =>
                      updateFormField(activeTpl.id, selectedField.id, {
                        required: e.target.checked,
                      })
                    }
                    className="h-4 w-4 rounded border-slate-300 text-brand-600"
                  />
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    Required field before submission
                  </span>
                </label>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Default Value
                  </label>
                  <Input
                    disabled={!canEdit}
                    value={selectedField.defaultValue}
                    onChange={(e) =>
                      updateFormField(activeTpl.id, selectedField.id, {
                        defaultValue: e.target.value,
                      })
                    }
                  />
                </div>

                {selectedField.type === 'select' && (
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                      Options (comma-separated)
                    </label>
                    <Input
                      disabled={!canEdit}
                      value={selectedField.options.join(', ')}
                      onChange={(e) =>
                        updateFormField(activeTpl.id, selectedField.id, {
                          options: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                    />
                  </div>
                )}

                {selectedField.type === 'number' && (
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                        Min
                      </label>
                      <Input
                        type="number"
                        disabled={!canEdit}
                        value={selectedField.min ?? ''}
                        onChange={(e) =>
                          updateFormField(activeTpl.id, selectedField.id, {
                            min: e.target.value === '' ? undefined : Number(e.target.value),
                          })
                        }
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                        Max
                      </label>
                      <Input
                        type="number"
                        disabled={!canEdit}
                        value={selectedField.max ?? ''}
                        onChange={(e) =>
                          updateFormField(activeTpl.id, selectedField.id, {
                            max: e.target.value === '' ? undefined : Number(e.target.value),
                          })
                        }
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                        Unit
                      </label>
                      <Input
                        disabled={!canEdit}
                        value={selectedField.unit ?? ''}
                        placeholder="INR"
                        onChange={(e) =>
                          updateFormField(activeTpl.id, selectedField.id, {
                            unit: e.target.value,
                          })
                        }
                      />
                    </div>
                  </div>
                )}

                {/* Safe Enumerated Visibility Rule */}
                <div className="rounded-lg border border-brand-200/80 bg-brand-50/40 p-3 space-y-2 dark:border-brand-900 dark:bg-brand-950/20">
                  <p className="text-[11px] font-semibold text-brand-800 dark:text-brand-300">
                    Visibility Rule (Safe Deterministic)
                  </p>
                  <Select
                    disabled={!canEdit}
                    value={selectedField.visibilityRule?.fieldKey ?? ''}
                    onChange={(e) => {
                      const fk = e.target.value;
                      updateFormField(activeTpl.id, selectedField.id, {
                        visibilityRule: fk
                          ? { fieldKey: fk, operator: 'equals', value: '' }
                          : null,
                      });
                    }}
                  >
                    <option value="">Always visible</option>
                    {otherFields.map((of) => (
                      <option key={of.id} value={of.key}>
                        Show when: {of.label}
                      </option>
                    ))}
                  </Select>

                  {selectedField.visibilityRule?.fieldKey && (
                    <div className="grid grid-cols-2 gap-2">
                      <Select
                        disabled={!canEdit}
                        value={selectedField.visibilityRule.operator}
                        onChange={(e) =>
                          updateFormField(activeTpl.id, selectedField.id, {
                            visibilityRule: {
                              ...selectedField.visibilityRule!,
                              operator: e.target.value as ConditionOperator,
                            },
                          })
                        }
                      >
                        {Object.entries(OPERATOR_LABELS).map(([op, label]) => (
                          <option key={op} value={op}>
                            {label}
                          </option>
                        ))}
                      </Select>
                      <Input
                        disabled={!canEdit}
                        placeholder="Target value"
                        value={selectedField.visibilityRule.value}
                        onChange={(e) =>
                          updateFormField(activeTpl.id, selectedField.id, {
                            visibilityRule: {
                              ...selectedField.visibilityRule!,
                              value: e.target.value,
                            },
                          })
                        }
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};
