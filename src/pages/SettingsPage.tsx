import React, { useRef, useState } from 'react';
import {
  Save,
  Download,
  Upload,
  RotateCcw,
  Building2,
  Shield,
  Database,
  Sliders,
  Plus,
  Check,
  X,
} from 'lucide-react';
import { useWorkflowStore } from '../store/useWorkflowStore';
import {
  ALL_ROLES,
  PERMISSION_LABELS,
  ROLE_META,
  hasPermission,
} from '../domain/permissions';
import type { PermissionKey } from '../domain/types';
import { exportToJson } from '../lib/exports';
import { backupDataSchema } from '../domain/validation';
import {
  Badge,
  Button,
  Card,
  Input,
  Modal,
  PageHeader,
  Select,
} from '../components/ui/Primitives';

const ALL_PERMS = Object.keys(PERMISSION_LABELS) as PermissionKey[];

export const SettingsPage: React.FC = () => {
  const [tab, setTab] = useState<'profile' | 'departments' | 'roles' | 'rules' | 'data'>('profile');
  const [resetOpen, setResetOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<{
    raw: string;
    templates: number;
    requests: number;
    auditLogs: number;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const state = useWorkflowStore();
  const { settings, departments, staff, activeRole, updateSettings, addDepartment, importBackupJson, resetDemoData, addToast } = state;

  const [form, setForm] = useState(settings);
  const [deptCode, setDeptCode] = useState('');
  const [deptName, setDeptName] = useState('');
  const [deptLoc, setDeptLoc] = useState('');

  const canEdit = hasPermission(activeRole, 'settings.edit');
  const canManageData = hasPermission(activeRole, 'data.manage');

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const res = updateSettings(form);
    if (!res.ok) addToast('Permission denied', 'error', res.error);
    else addToast('Settings saved', 'success', 'Changes apply immediately across workspace and print headers.');
  };

  const handleAddDept = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addDepartment({
      code: deptCode,
      name: deptName,
      location: deptLoc,
      headId: state.activeUserId,
    });
    if (!res.ok) {
      addToast('Cannot add department', 'error', res.error);
      return;
    }
    setDeptCode('');
    setDeptName('');
    setDeptLoc('');
    addToast('Department added', 'success', deptName);
  };

  const handleExportBackup = () => {
    const payload = {
      schemaVersion: state.schemaVersion,
      departments: state.departments,
      staff: state.staff,
      templates: state.templates,
      requests: state.requests,
      auditLogs: state.auditLogs,
      automationRules: state.automationRules,
      runLogs: state.runLogs,
      notices: state.notices,
      settings: state.settings,
      activeRole: state.activeRole,
      activeUserId: state.activeUserId,
      lastStartupScanAt: state.lastStartupScanAt,
    };
    exportToJson(payload, `leo-workflowx-backup-${new Date().toISOString().slice(0, 10)}.json`);
    addToast('Backup exported', 'success', 'Complete JSON snapshot downloaded locally.');
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      try {
        const parsed = JSON.parse(text);
        const check = backupDataSchema.safeParse(parsed);
        if (!check.success) {
          addToast(
            'Invalid backup file',
            'error',
            `${check.error.issues[0]?.message ?? 'Schema mismatch.'} Existing data untouched.`
          );
          return;
        }
        setImportPreview({
          raw: text,
          templates: parsed.templates.length,
          requests: parsed.requests.length,
          auditLogs: parsed.auditLogs.length,
        });
      } catch {
        addToast('Invalid JSON file', 'error', 'Existing data was not modified.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings & Local Data Management"
        subtitle="Business profile, departments, simulated role permission matrix, numbering formats, JSON backup/restore, and reset."
        badge={<Badge variant="amber">Browser Storage Only</Badge>}
      />

      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
        {[
          { id: 'profile', label: 'Business Profile', icon: Building2 },
          { id: 'departments', label: 'Departments & Sites', icon: Building2 },
          { id: 'roles', label: 'Roles & Matrix', icon: Shield },
          { id: 'rules', label: 'Numbering & SLA', icon: Sliders },
          { id: 'data', label: 'Backup & Reset', icon: Database },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                tab === t.id
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'profile' && (
        <Card className="p-5">
          <form onSubmit={handleSaveProfile} className="space-y-4 text-xs max-w-3xl">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold">Company / Organization Name</label>
                <Input disabled={!canEdit} value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Address</label>
                <Input disabled={!canEdit} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block font-semibold">City & State</label>
                <div className="grid grid-cols-2 gap-2">
                  <Input disabled={!canEdit} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
                  <Input disabled={!canEdit} value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Contact Email (Demo)</label>
                <Input disabled={!canEdit} value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Contact Phone (Demo)</label>
                <Input disabled={!canEdit} value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Currency</label>
                <Select disabled={!canEdit} value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value as 'INR' | 'USD' })}>
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Date Display Format</label>
                <Select disabled={!canEdit} value={form.dateFormat} onChange={(e) => setForm({ ...form, dateFormat: e.target.value as typeof form.dateFormat })}>
                  <option value="dd MMM yyyy">29 Dec 2026</option>
                  <option value="dd/MM/yyyy">29/12/2026</option>
                  <option value="yyyy-MM-dd">2026-12-29</option>
                </Select>
              </div>
            </div>
            {canEdit && (
              <div className="pt-2">
                <Button type="submit">
                  <Save className="h-3.5 w-3.5" /> Save Business Profile
                </Button>
              </div>
            )}
          </form>
        </Card>
      )}

      {tab === 'departments' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="overflow-hidden lg:col-span-7">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 dark:bg-slate-950/60">
                <tr>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Department</th>
                  <th className="px-4 py-2.5">Location</th>
                  <th className="px-4 py-2.5">Head</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {departments.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-2.5 font-mono font-semibold text-brand-600">{d.code}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-white">{d.name}</td>
                    <td className="px-4 py-2.5 text-slate-500">{d.location}</td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                      {staff.find((m) => m.id === d.headId)?.name ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Card className="p-4 lg:col-span-5">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Add Department / Branch
            </h3>
            <form onSubmit={handleAddDept} className="space-y-3 text-xs">
              <Input required disabled={!canEdit} placeholder="Code (e.g., LOG)" value={deptCode} onChange={(e) => setDeptCode(e.target.value)} />
              <Input required disabled={!canEdit} placeholder="Department Name" value={deptName} onChange={(e) => setDeptName(e.target.value)} />
              <Input disabled={!canEdit} placeholder="Location (e.g., Erode Depot)" value={deptLoc} onChange={(e) => setDeptLoc(e.target.value)} />
              <Button type="submit" size="sm" disabled={!canEdit}>
                <Plus className="h-3.5 w-3.5" /> Add Department
              </Button>
            </form>
          </Card>
        </div>
      )}

      {tab === 'roles' && (
        <Card className="overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Simulated Role Permission Matrix
            </h2>
            <p className="text-[11px] text-slate-500">
              Frontend-only demonstration controls. Not production-grade security or authentication.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 dark:bg-slate-950/60">
                <tr>
                  <th className="px-4 py-2.5">Permission</th>
                  {ALL_ROLES.map((r) => (
                    <th key={r} className="px-3 py-2.5 text-center">
                      {ROLE_META[r].shortLabel}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {ALL_PERMS.map((p) => (
                  <tr key={p}>
                    <td className="px-4 py-2 font-medium text-slate-700 dark:text-slate-200">
                      {PERMISSION_LABELS[p]}
                    </td>
                    {ALL_ROLES.map((r) => {
                      const ok = hasPermission(r, p);
                      return (
                        <td key={r} className="px-3 py-2 text-center">
                          {ok ? (
                            <Check className="mx-auto h-4 w-4 text-limeaccent-600" />
                          ) : (
                            <X className="mx-auto h-3.5 w-3.5 text-slate-300 dark:text-slate-700" />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'rules' && (
        <Card className="p-5">
          <form onSubmit={handleSaveProfile} className="space-y-4 text-xs max-w-2xl">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block font-semibold">Template Prefix</label>
                <Input disabled={!canEdit} value={form.templatePrefix} onChange={(e) => setForm({ ...form, templatePrefix: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Request Prefix</label>
                <Input disabled={!canEdit} value={form.requestPrefix} onChange={(e) => setForm({ ...form, requestPrefix: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Automation Rule Prefix</label>
                <Input disabled={!canEdit} value={form.rulePrefix} onChange={(e) => setForm({ ...form, rulePrefix: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Default SLA Timeout (Hours)</label>
                <Input type="number" min={1} disabled={!canEdit} value={form.defaultSlaHours} onChange={(e) => setForm({ ...form, defaultSlaHours: Number(e.target.value) })} />
              </div>
            </div>
            <div className="space-y-2 pt-2">
              <label className="flex items-center gap-2">
                <input type="checkbox" disabled={!canEdit} checked={form.notifyOnOverdue} onChange={(e) => setForm({ ...form, notifyOnOverdue: e.target.checked })} />
                <span>Create local notice when deadline scan flags overdue requests</span>
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" disabled={!canEdit} checked={form.notifyOnApproval} onChange={(e) => setForm({ ...form, notifyOnApproval: e.target.checked })} />
                <span>Create local notice when a request reaches final approval/rejection</span>
              </label>
            </div>
            {canEdit && (
              <Button type="submit">
                <Save className="h-3.5 w-3.5" /> Save Numbering & SLA
              </Button>
            )}
          </form>
        </Card>
      )}

      {tab === 'data' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Export JSON Backup</h3>
            <p className="text-xs text-slate-500">
              Downloads all templates, snapshots, requests, audit logs, automation rules, and settings as a single validated JSON file.
            </p>
            <Button variant="outline" size="sm" onClick={handleExportBackup}>
              <Download className="h-3.5 w-3.5" /> Download Backup
            </Button>
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Restore from JSON</h3>
            <p className="text-xs text-slate-500">
              Validates schema structure before overwriting. Invalid files are rejected without affecting existing workspace data.
            </p>
            <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={handleFileSelect} />
            <Button variant="outline" size="sm" disabled={!canManageData} onClick={() => fileRef.current?.click()}>
              <Upload className="h-3.5 w-3.5" /> Select Backup File
            </Button>
          </Card>

          <Card className="border-rose-200 p-5 space-y-3 dark:border-rose-900/60">
            <h3 className="text-sm font-semibold text-rose-700 dark:text-rose-400">Reset Demo Data</h3>
            <p className="text-xs text-slate-500">
              Permanently replaces local browser storage with the original synthetic LEO WorkflowX demonstration dataset.
            </p>
            <Button variant="danger" size="sm" disabled={!canManageData} onClick={() => setResetOpen(true)}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
            </Button>
          </Card>
        </div>
      )}

      {/* Restore Preview Modal */}
      <Modal
        open={Boolean(importPreview)}
        onClose={() => setImportPreview(null)}
        title="Confirm Backup Restore"
        subtitle="Backup passed schema validation. Review record counts before restoring."
      >
        {importPreview && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-slate-100 p-3 dark:bg-slate-800">
                <p className="text-lg font-bold text-brand-600">{importPreview.templates}</p>
                <p className="text-slate-500">Templates</p>
              </div>
              <div className="rounded-lg bg-slate-100 p-3 dark:bg-slate-800">
                <p className="text-lg font-bold text-brand-600">{importPreview.requests}</p>
                <p className="text-slate-500">Requests</p>
              </div>
              <div className="rounded-lg bg-slate-100 p-3 dark:bg-slate-800">
                <p className="text-lg font-bold text-brand-600">{importPreview.auditLogs}</p>
                <p className="text-slate-500">Audit Logs</p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setImportPreview(null)}>Cancel</Button>
              <Button
                variant="lime"
                onClick={() => {
                  const res = importBackupJson(importPreview.raw);
                  setImportPreview(null);
                  if (res.ok) addToast('Backup restored', 'success', 'Workspace state loaded from JSON.');
                  else addToast('Restore failed', 'error', res.error);
                }}
              >
                Confirm & Restore
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Reset Confirm Modal */}
      <Modal open={resetOpen} onClose={() => setResetOpen(false)} title="Reset All Demo Data?">
        <div className="space-y-4 text-xs">
          <p className="text-slate-600 dark:text-slate-300">
            This will overwrite all local templates, requests, rules, audit history, and settings with the default synthetic dataset.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResetOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              onClick={() => {
                resetDemoData();
                setResetOpen(false);
                addToast('Demo data reset', 'info', 'Fresh synthetic dataset restored.');
              }}
            >
              Confirm Reset
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
