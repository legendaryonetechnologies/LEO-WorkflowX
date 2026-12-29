import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Send, AlertCircle } from 'lucide-react';
import { addDays, format } from 'date-fns';
import { useWorkflowStore } from '../store/useWorkflowStore';
import { validateFormResponses } from '../domain/rulesEngine';
import type { RequestPriority } from '../domain/types';
import { DynamicFormRenderer } from '../components/DynamicFormRenderer';
import {
  Badge,
  Button,
  Card,
  Input,
  PageHeader,
  Select,
} from '../components/ui/Primitives';

export const NewRequestPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { templates, createRequest, addToast } = useWorkflowStore();

  const publishedTemplates = useMemo(
    () => templates.filter((t) => t.status === 'published' && t.snapshots.length > 0),
    [templates]
  );

  const initialTplId =
    publishedTemplates.find((t) => t.id === searchParams.get('template'))?.id ??
    publishedTemplates[0]?.id ??
    '';

  const [templateId, setTemplateId] = useState(initialTplId);
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<RequestPriority>('medium');
  const [dueDate, setDueDate] = useState(format(addDays(new Date(), 5), 'yyyy-MM-dd'));
  const [responses, setResponses] = useState<Record<string, string | number | boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');

  const activeTpl = publishedTemplates.find((t) => t.id === templateId);
  const latestSnapshot = activeTpl?.snapshots[activeTpl.snapshots.length - 1];

  const handleTemplateChange = (id: string) => {
    setTemplateId(id);
    setResponses({});
    setErrors({});
    setSubmitError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    if (!latestSnapshot || !activeTpl) {
      setSubmitError('Please select a published workflow template.');
      return;
    }

    const fieldErrors = validateFormResponses(latestSnapshot.fields, responses);
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      setSubmitError('Please resolve the highlighted dynamic field validation errors.');
      return;
    }

    const res = createRequest({
      templateId: activeTpl.id,
      title: title.trim() || `${activeTpl.name} Request`,
      priority,
      dueDate,
      responses,
    });
    if (!res.ok) {
      setSubmitError(res.error ?? 'Could not submit request.');
      return;
    }
    addToast(
      'Request submitted',
      'success',
      `${res.data?.refCode} created on v${latestSnapshot.versionNumber} snapshot & local rules evaluated.`
    );
    navigate(`/requests/${res.data?.id}`);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Button variant="ghost" size="sm" onClick={() => navigate('/requests')}>
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Request Inbox
      </Button>

      <PageHeader
        title="Submit New Workflow Request"
        subtitle="Renders the live dynamic form directly from the selected template's published immutable snapshot."
        badge={latestSnapshot && <Badge variant="indigo">Snapshot v{latestSnapshot.versionNumber}</Badge>}
      />

      {publishedTemplates.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            No published workflow templates available. Publish a template first.
          </p>
        </Card>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <Card className="p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              1. Workflow Selection & Metadata
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Workflow Template *
                </label>
                <Select value={templateId} onChange={(e) => handleTemplateChange(e.target.value)}>
                  {publishedTemplates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.refCode} · {t.name} (v{t.versionNumber})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Request Title *
                </label>
                <Input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., CNC Coolant Pump Replacement — Unit I"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Initial Priority
                </label>
                <Select value={priority} onChange={(e) => setPriority(e.target.value as RequestPriority)}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Target Due Date *
                </label>
                <Input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>
            </div>
          </Card>

          {latestSnapshot && (
            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  2. Dynamic Form Responses ({latestSnapshot.fields.length} fields)
                </h2>
                <Badge variant="lime">v{latestSnapshot.versionNumber} Schema</Badge>
              </div>

              <DynamicFormRenderer
                fields={latestSnapshot.fields}
                values={responses}
                errors={errors}
                onChange={(k, v) => {
                  setResponses((prev) => ({ ...prev, [k]: v }));
                  if (errors[k]) {
                    setErrors((prev) => {
                      const next = { ...prev };
                      delete next[k];
                      return next;
                    });
                  }
                }}
              />
            </Card>
          )}

          {submitError && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {submitError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <Button variant="outline" onClick={() => navigate('/requests')}>
              Cancel
            </Button>
            <Button type="submit">
              <Send className="h-3.5 w-3.5" /> Submit Request & Run Rules
            </Button>
          </div>
        </form>
      )}
    </div>
  );
};
