import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Copy,
  Archive,
  RotateCcw,
  CheckCircle2,
  FormInput,
  GitBranch,
  Eye,
} from 'lucide-react';
import { useWorkflowStore } from '../store/useWorkflowStore';
import { hasPermission } from '../domain/permissions';
import { formatDisplayDate } from '../lib/utils';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../components/ui/Primitives';

export const TemplatesPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);

  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCategory, setNewCategory] = useState('Operations');
  const [newDept, setNewDept] = useState('dept-ops');
  const [formError, setFormError] = useState('');

  const {
    templates,
    departments,
    staff,
    requests,
    activeRole,
    settings,
    createTemplate,
    duplicateTemplate,
    publishTemplate,
    archiveTemplate,
    restoreTemplate,
    addToast,
  } = useWorkflowStore();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (deptFilter !== 'all' && t.departmentId !== deptFilter) return false;
      if (
        q &&
        !t.name.toLowerCase().includes(q) &&
        !t.refCode.toLowerCase().includes(q) &&
        !t.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [templates, search, statusFilter, deptFilter]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const res = createTemplate({
      name: newName,
      description: newDesc,
      category: newCategory,
      departmentId: newDept,
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Could not create template.');
      return;
    }
    setCreateOpen(false);
    setNewName('');
    setNewDesc('');
    addToast('Draft template created', 'success', `${res.data?.refCode} ready for form & stage design.`);
    if (res.data) navigate(`/templates/${res.data.id}`);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Workflow Templates & Versions"
        subtitle="Versioned templates with immutable snapshots preserved for active request instances."
        badge={<Badge variant="indigo">{templates.length} Templates</Badge>}
        actions={
          hasPermission(activeRole, 'templates.edit') && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              New Template
            </Button>
          )
        }
      />

      {/* Filter Toolbar */}
      <Card className="p-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <div className="relative sm:col-span-6">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search template ref, name, or description..."
              className="pl-9"
            />
          </div>
          <div className="sm:col-span-3">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </Select>
          </div>
          <div className="sm:col-span-3">
            <Select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
              <option value="all">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      {/* Templates Table */}
      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Plus className="h-5 w-5" />}
              title="No templates match filters"
              description="Clear search filters or create a new draft workflow template."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-950/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Template ID</th>
                  <th className="px-4 py-3">Name & Description</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Version</th>
                  <th className="px-4 py-3">Schema</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((t) => {
                  const dept = departments.find((d) => d.id === t.departmentId);
                  const owner = staff.find((m) => m.id === t.ownerId);
                  const linkedCount = requests.filter((r) => r.templateId === t.id).length;
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono text-[11px] font-semibold text-brand-600 dark:text-brand-400 whitespace-nowrap">
                        <Link to={`/templates/${t.id}`} className="hover:underline">
                          {t.refCode}
                        </Link>
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <Link
                          to={`/templates/${t.id}`}
                          className="font-semibold text-slate-900 hover:text-brand-600 dark:text-white dark:hover:text-brand-400"
                        >
                          {t.name}
                        </Link>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {t.description || 'No description'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {dept?.name ?? '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Badge variant="indigo">v{t.versionNumber}</Badge>
                        {t.snapshots.length > 0 && (
                          <span className="ml-1 text-[10px] text-slate-400">
                            ({t.snapshots.length} snap)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-500 whitespace-nowrap">
                        {t.fields.length} fields · {t.stages.length} stages · {linkedCount} req
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {owner?.name ?? '—'}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                        {formatDisplayDate(t.updatedAt, settings.dateFormat)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            title="View Details"
                            onClick={() => navigate(`/templates/${t.id}`)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Open Form Builder"
                            onClick={() => navigate(`/form-builder/${t.id}`)}
                          >
                            <FormInput className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Open Stage Designer"
                            onClick={() => navigate(`/stage-designer/${t.id}`)}
                          >
                            <GitBranch className="h-3.5 w-3.5" />
                          </Button>
                          {hasPermission(activeRole, 'templates.edit') && (
                            <Button
                              size="sm"
                              variant="ghost"
                              title="Duplicate template"
                              onClick={() => {
                                const res = duplicateTemplate(t.id);
                                if (res.ok) addToast('Template duplicated', 'success', `${res.data?.refCode} created as draft.`);
                                else addToast('Action blocked', 'error', res.error);
                              }}
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {hasPermission(activeRole, 'templates.publish') && t.status !== 'archived' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              title="Publish new version snapshot"
                              onClick={() => {
                                const res = publishTemplate(t.id);
                                if (res.ok) addToast('Version published', 'success', `${t.name} snapshot saved.`);
                                else addToast('Validation failed', 'error', res.error);
                              }}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-limeaccent-600" />
                            </Button>
                          )}
                          {hasPermission(activeRole, 'templates.archive') &&
                            (t.status === 'archived' ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                title="Restore template"
                                onClick={() => {
                                  restoreTemplate(t.id);
                                  addToast('Template restored', 'info', t.name);
                                }}
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="ghost"
                                title="Archive template"
                                onClick={() => {
                                  archiveTemplate(t.id);
                                  addToast('Template archived', 'info', t.name);
                                }}
                              >
                                <Archive className="h-3.5 w-3.5 text-slate-500" />
                              </Button>
                            ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Workflow Template"
        subtitle="Starts as a draft with default intake, approval, and rejection stages."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
              Template Name *
            </label>
            <Input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., Fleet Maintenance Work Order"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
              Description
            </label>
            <Textarea
              rows={3}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Describe what this workflow governs and key approval criteria."
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Department
              </label>
              <Select value={newDept} onChange={(e) => setNewDept(e.target.value)}>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Category
              </label>
              <Select value={newCategory} onChange={(e) => setNewCategory(e.target.value)}>
                <option>Operations</option>
                <option>Finance</option>
                <option>IT Operations</option>
                <option>Procurement</option>
                <option>HR & Admin</option>
                <option>Quality</option>
              </Select>
            </div>
          </div>
          {formError && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
              {formError}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Draft Template</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
