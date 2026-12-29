import React from 'react';
import type { FormField } from '../domain/types';
import { formatCondition, isFieldVisible } from '../domain/rulesEngine';
import { Input, Select, Textarea } from './ui/Primitives';

interface Props {
  fields: FormField[];
  values: Record<string, string | number | boolean>;
  errors?: Record<string, string>;
  onChange?: (key: string, value: string | number | boolean) => void;
  readOnly?: boolean;
  showRuleHints?: boolean;
}

export const DynamicFormRenderer: React.FC<Props> = ({
  fields,
  values,
  errors = {},
  onChange,
  readOnly = false,
  showRuleHints = false,
}) => {
  const sorted = [...fields].sort((a, b) => a.order - b.order);

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {sorted.map((field) => {
        const visible = isFieldVisible(field, values);
        if (!visible && !showRuleHints) return null;

        const val = values[field.key] ?? field.defaultValue ?? (field.type === 'checkbox' ? false : '');
        const err = errors[field.key];
        const isWide = field.type === 'textarea';

        return (
          <div
            key={field.id}
            className={`${isWide ? 'sm:col-span-2' : ''} ${
              !visible ? 'opacity-50 rounded-lg border border-dashed border-amber-300 p-2.5 bg-amber-50/40 dark:bg-amber-950/20' : ''
            }`}
          >
            {field.type !== 'checkbox' && (
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor={`dyn-${field.key}`}
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {field.label}
                  {field.required && <span className="ml-0.5 text-rose-500">*</span>}
                  {field.unit && (
                    <span className="ml-1.5 text-[10px] font-normal text-slate-400">
                      ({field.unit})
                    </span>
                  )}
                </label>
                {showRuleHints && field.visibilityRule?.fieldKey && (
                  <span className="text-[10px] text-brand-600 dark:text-brand-400">
                    If {formatCondition(field.visibilityRule, fields)}
                  </span>
                )}
              </div>
            )}

            {field.type === 'text' && (
              <Input
                id={`dyn-${field.key}`}
                type="text"
                value={String(val)}
                placeholder={field.placeholder}
                disabled={readOnly}
                onChange={(e) => onChange?.(field.key, e.target.value)}
              />
            )}

            {field.type === 'textarea' && (
              <Textarea
                id={`dyn-${field.key}`}
                rows={3}
                value={String(val)}
                placeholder={field.placeholder}
                disabled={readOnly}
                onChange={(e) => onChange?.(field.key, e.target.value)}
              />
            )}

            {field.type === 'number' && (
              <Input
                id={`dyn-${field.key}`}
                type="number"
                value={String(val)}
                min={field.min}
                max={field.max}
                disabled={readOnly}
                onChange={(e) =>
                  onChange?.(field.key, e.target.value === '' ? '' : Number(e.target.value))
                }
              />
            )}

            {field.type === 'date' && (
              <Input
                id={`dyn-${field.key}`}
                type="date"
                value={String(val)}
                disabled={readOnly}
                onChange={(e) => onChange?.(field.key, e.target.value)}
              />
            )}

            {field.type === 'select' && (
              <Select
                id={`dyn-${field.key}`}
                value={String(val)}
                disabled={readOnly}
                onChange={(e) => onChange?.(field.key, e.target.value)}
              >
                <option value="">Select {field.label}...</option>
                {field.options.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </Select>
            )}

            {field.type === 'checkbox' && (
              <label className="mt-1 flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900/60">
                <input
                  id={`dyn-${field.key}`}
                  type="checkbox"
                  checked={val === true || String(val) === 'true'}
                  disabled={readOnly}
                  onChange={(e) => onChange?.(field.key, e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  {field.label}
                  {field.required && <span className="ml-0.5 text-rose-500">*</span>}
                </span>
              </label>
            )}

            {field.helpText && (
              <p className="mt-1 text-[10px] text-slate-400">{field.helpText}</p>
            )}
            {field.type === 'number' && (field.min !== undefined || field.max !== undefined) && (
              <p className="mt-1 text-[10px] text-slate-400">
                Allowed range: {field.min ?? 'any'} to {field.max ?? 'any'}
                {field.unit ? ` ${field.unit}` : ''}
              </p>
            )}
            {err && <p className="mt-1 text-[11px] font-medium text-rose-600">{err}</p>}
          </div>
        );
      })}
    </div>
  );
};
