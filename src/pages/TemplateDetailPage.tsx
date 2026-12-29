import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  FormInput,
  GitBranch,
  CheckCircle2,
  Plus,
  Copy,
  History,
  AlertTriangle,
} from 'lucide-react';
import { useWorkflowStore } from '../store/useWorkflowStore';
import { canPublishTemplate } from '../domain/rulesEngine';
import { hasPermission } from '../domain/permissions';
import { formatDisplayDateTime } from '../lib/utils';
import {
  Badge,
  Button,
  Card,
  Input,
  PageHeader,
  StatusBadge,
} from '../components/ui/Primitives';

export const TemplateDetailPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [publishNotes, setPublishNotes] = useState('');

  const {
    templates,
    departments,
    staff,
    requests,
    activeRole,
    publishTemplate,
    duplicateTemplate,
    addToast,
  } = useWorkflowStore();

  const tpl = templates.find((t) => t.id === id);
  if (!tpl) {
    return (
      <div className="space-y-4">
        <Button variant="outline" size="sm" onClick={() => navigate('/templates')}>
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Templates
        </Button>
        <Card className="p-8 text-center">
          <p className="text-sm font-semibold text-slate-800 dark:text-white">
            Template not found
          </p>
        </Card>
      </div>
    );
  }

  const dept = departments.find((d) => d.id === tpl.departmentId);
  const owner = staff.find((m) => m.id === tpl.ownerId);
  const relatedRequests = requests.filter((r) => r.templateId === tpl.id);
  const graphCheck = canPublishTemplate(tpl);

  const handlePublish = () => {
    const res = publishTemplate(tpl.id, publishNotes);
    if (!res.ok) {
      addToast('Cannot publish template', 'error', res.error);
      return;
    }
    setPublishNotes('');
    addToast('Template version published', 'success', 'Immutable snapshot saved for new requests.');
  };

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" onClick={() => navigate('/templates')}>
        <ArrowLeft className="h-3.5 w-3.5" /> All Templates
      </Button>

      <PageHeader
        title={`${tpl.refCode} · ${tpl.name}`}
        subtitle={tpl.description}
        badge={
          <div className="flex items-center gap-1.5">
            <StatusBadge status={tpl.status} />
            <Badge variant="indigo">v{tpl.versionNumber}</Badge>
          </div>
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => navigate(`/form-builder/${tpl.id}`)}>
              <FormInput className="h-3.5 w-3.5" /> Form Builder
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate(`/stage-designer/${tpl.id}`)}>
              <GitBranch className="h-3.5 w-3.5" /> Stage Designer
            </Button>
            {hasPermission(activeRole, 'templates.edit') && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const res = duplicateTemplate(tpl.id);
                  if (res.ok && res.data) {
                    addToast('Duplicated as draft', 'success', res.data.refCode);
                    navigate(`/templates/${res.data.id}`);
                  }
                }}
              >
                <Copy className="h-3.5 w-3.5" /> Duplicate
              </Button>
            )}
            {tpl.status === 'published' && hasPermission(activeRole, 'requests.create') && (
              <Button size="sm" onClick={() => navigate(`/requests/new?template=${tpl.id}`)}>
                <Plus className="h-3.5 w-3.5" /> Launch Request
              </Button>
            )}
          </>
        }
      />

      {/* Validation Status Banner */}
      {!graphCheck.valid ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          <p className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-4 w-4" /> Graph validation errors prevent publishing:
          </p>
          <ul className="mt-1 list-disc pl-5">
            {graphCheck.errors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-limeaccent-200 bg-limeaccent-50/70 px-4 py-3 text-xs text-limeaccent-900 dark:border-limeaccent-900 dark:bg-limeaccent-950/30 dark:text-limeaccent-200">
          <span className="flex items-center gap-1.5 font-medium">
            <CheckCircle2 className="h-4 w-4 text-limeaccent-600" />
            All {tpl.stages.length} stages reachable with zero dangling transitions and {tpl.fields.length} form field(s).
          </span>
          {hasPermission(activeRole, 'templates.publish') && tpl.status !== 'archived' && (
            <div className="flex items-center gap-2">
              <Input
                value={publishNotes}
                onChange={(e) => setPublishNotes(e.target.value)}
                placeholder="Release notes (optional)"
                className="h-8 w-52 text-xs"
              />
              <Button variant="lime" size="sm" onClick={handlePublish}>
                Publish v{tpl.snapshots.length === 0 ? tpl.versionNumber : tpl.versionNumber + 1}
              </Button>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="p-4 lg:col-span-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
            Metadata & Ownership
          </h2>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-slate-400">Department</dt>
              <dd className="font-semibold text-slate-800 dark:text-slate-200">{dept?.name ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Owner</dt>
              <dd className="font-semibold text-slate-800 dark:text-slate-200">{owner?.name ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Category</dt>
              <dd className="font-semibold text-slate-800 dark:text-slate-200">{tpl.category}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Last Updated</dt>
              <dd className="font-semibold text-slate-800 dark:text-slate-200">{formatDisplayDateTime(tpl.updatedAt)}</dd>
            </div>
          </dl>

          <h3 className="mt-5 mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
            <History className="h-3.5 w-3.5 text-brand-600" />
            Published Version Snapshots ({tpl.snapshots.length})
          </h3>
          {tpl.snapshots.length === 0 ? (
            <p className="text-xs text-slate-400">No published snapshots yet. Publish to enable request submissions.</p>
          ) : (
            <div className="space-y-2">
              {[...tpl.snapshots].reverse().map((snap) => {
                const pubBy = staff.find((m) => m.id === snap.publishedBy);
                return (
                  <div
                    key={snap.versionNumber}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-950/50"
                  >
                    <div className="flex items-center justify-between">
                      <Badge variant="indigo">v{snap.versionNumber}</Badge>
                      <span className="text-[10px] text-slate-400">
                        {formatDisplayDateTime(snap.publishedAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-700 dark:text-slate-300">{snap.notes}</p>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      By {pubBy?.name ?? snap.publishedBy} · {snap.fields.length} fields · {snap.stages.length} stages
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Related Request Instances ({relatedRequests.length})
            </h2>
            <Link to={`/requests?template=${tpl.id}`} className="text-xs font-medium text-brand-600 hover:underline">
              Open in Inbox →
            </Link>
          </div>
          {relatedRequests.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              No requests submitted against this template yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 dark:bg-slate-950/60">
                  <tr>
                    <th className="px-3 py-2">Ref</th>
                    <th className="px-3 py-2">Title</th>
                    <th className="px-3 py-2">Snapshot</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {relatedRequests.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2 font-mono text-[11px]">
                        <Link to={`/requests/${r.id}`} className="text-brand-600 hover:underline">
                          {r.refCode}
                        </Link>
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">
                        {r.title}
                      </td>
                      <td className="px-3 py-2 text-slate-500">v{r.templateVersionNumber}</td>
                      <td className="px-3 py-2">
                        <StatusBadge status={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
