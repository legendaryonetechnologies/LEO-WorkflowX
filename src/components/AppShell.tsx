import React, { useMemo, useState } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Layers,
  FormInput,
  GitBranch,
  Inbox,
  Zap,
  ShieldCheck,
  BarChart3,
  Settings,
  Search,
  Bell,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  UserCheck,
  CheckCheck,
  Play,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useWorkflowStore } from '../store/useWorkflowStore';
import { ALL_ROLES, ROLE_META } from '../domain/permissions';
import { cn, formatDisplayDateTime } from '../lib/utils';
import { Badge, ToastContainer } from './ui/Primitives';

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/requests', label: 'Request Inbox', icon: Inbox },
    ],
  },
  {
    label: 'Designer',
    items: [
      { to: '/templates', label: 'Templates & Versions', icon: Layers },
      { to: '/form-builder', label: 'Form Builder', icon: FormInput },
      { to: '/stage-designer', label: 'Stages & Transitions', icon: GitBranch },
    ],
  },
  {
    label: 'Rules & Governance',
    items: [
      { to: '/automation', label: 'Automation & Logs', icon: Zap },
      { to: '/approvals', label: 'Approvals & Audit', icon: ShieldCheck },
      { to: '/reports', label: 'Reports Centre', icon: BarChart3 },
    ],
  },
  {
    label: 'Administration',
    items: [{ to: '/settings', label: 'Settings & Data', icon: Settings }],
  },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();

  const {
    templates,
    requests,
    automationRules,
    auditLogs,
    notices,
    staff,
    activeRole,
    activeUserId,
    settings,
    setActiveRole,
    toggleTheme,
    markNoticeRead,
    markAllNoticesRead,
    runDeadlineScan,
    addToast,
  } = useWorkflowStore();

  const activeUser = staff.find((m) => m.id === activeUserId) ?? staff[0];
  const unreadNotices = notices.filter((n) => !n.read).length;
  const openRequestsCount = requests.filter(
    (r) => !r.archived && (r.status === 'submitted' || r.status === 'in_review')
  ).length;

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: { type: string; title: string; subtitle: string; to: string }[] = [];

    for (const t of templates) {
      if (
        t.name.toLowerCase().includes(q) ||
        t.refCode.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      ) {
        results.push({
          type: 'Template',
          title: `${t.refCode} · ${t.name}`,
          subtitle: `${t.category} · v${t.versionNumber} (${t.status})`,
          to: `/templates/${t.id}`,
        });
      }
    }

    for (const r of requests) {
      if (
        r.title.toLowerCase().includes(q) ||
        r.refCode.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q)
      ) {
        results.push({
          type: 'Request',
          title: `${r.refCode} · ${r.title}`,
          subtitle: `${r.status} · ${r.priority} · due ${r.dueDate}`,
          to: `/requests/${r.id}`,
        });
      }
    }

    for (const rule of automationRules) {
      if (
        rule.name.toLowerCase().includes(q) ||
        rule.refCode.toLowerCase().includes(q)
      ) {
        results.push({
          type: 'Rule',
          title: `${rule.refCode} · ${rule.name}`,
          subtitle: `${rule.triggerType} → ${rule.actionType}`,
          to: `/automation`,
        });
      }
    }

    for (const a of auditLogs) {
      if (
        a.action.toLowerCase().includes(q) ||
        a.refCode.toLowerCase().includes(q) ||
        (a.instanceRef && a.instanceRef.toLowerCase().includes(q))
      ) {
        results.push({
          type: 'Audit',
          title: `${a.refCode} · ${a.action}`,
          subtitle: `${a.templateName} · ${a.outcome}`,
          to: a.instanceId ? `/requests/${a.instanceId}` : '/approvals',
        });
      }
    }

    return results.slice(0, 12);
  }, [searchQuery, templates, requests, automationRules, auditLogs]);

  const handleQuickScan = () => {
    const res = runDeadlineScan();
    if (res.ok && res.data) {
      addToast(
        'Deadline scan completed',
        res.data.flagged > 0 ? 'warning' : 'success',
        res.data.flagged > 0
          ? `Flagged ${res.data.flagged} newly overdue request(s).`
          : 'No newly overdue requests detected.'
      );
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white dark:bg-slate-900">
      <div className="flex h-14 items-center justify-between border-b border-slate-200 px-3.5 dark:border-slate-800">
        <NavLink to="/" className="min-w-0">
          <BrandLogo collapsed={collapsed} />
        </NavLink>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
                        isActive
                          ? 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200/80 dark:bg-brand-950/70 dark:text-brand-200 dark:ring-brand-800/70'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-slate-100',
                        collapsed && 'justify-center px-2'
                      )
                    }
                    title={collapsed ? item.label : undefined}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="truncate flex-1">{item.label}</span>}
                    {!collapsed && item.to === '/requests' && openRequestsCount > 0 && (
                      <span className="rounded-full bg-brand-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        {openRequestsCount}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-200 p-2.5 dark:border-slate-800">
        {!collapsed && (
          <div className="mb-2 rounded-lg border border-limeaccent-200 bg-limeaccent-50/70 px-2.5 py-2 dark:border-limeaccent-900/60 dark:bg-limeaccent-950/30">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-limeaccent-800 dark:text-limeaccent-300">
                Local Demo Engine
              </span>
              <span className="h-1.5 w-1.5 rounded-full bg-limeaccent-500" />
            </div>
            <p className="mt-0.5 text-[10px] leading-snug text-slate-600 dark:text-slate-400">
              All records & rules run locally in browser storage. No external server.
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden w-full items-center justify-center gap-2 rounded-lg border border-slate-200 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 lg:flex dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-3.5 w-3.5" />
          ) : (
            <>
              <PanelLeftClose className="h-3.5 w-3.5" />
              <span>Collapse</span>
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'no-print sticky top-0 hidden h-screen shrink-0 border-r border-slate-200 transition-all duration-200 lg:block dark:border-slate-800',
          collapsed ? 'w-[68px]' : 'w-[244px]'
        )}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-[260px] border-r border-slate-200 shadow-xl dark:border-slate-800">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex w-44 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs text-slate-500 transition hover:border-brand-300 hover:bg-white sm:w-64 md:w-80 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400"
            >
              <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate flex-1">Search templates, requests, rules...</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleQuickScan}
              title="Run local overdue deadline scan"
              className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-brand-300 hover:text-brand-700 sm:inline-flex dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-brand-500"
            >
              <Play className="h-3 w-3 text-limeaccent-600" />
              <span>Scan SLA</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle light/dark mode"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              {settings.theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setRoleMenuOpen(false);
                }}
                aria-label="Notifications"
                className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <Bell className="h-4 w-4" />
                {unreadNotices > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900" />
                )}
              </button>
              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 z-20 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        Notices & Alerts ({unreadNotices} unread)
                      </span>
                      <button
                        type="button"
                        onClick={markAllNoticesRead}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400"
                      >
                        <CheckCheck className="h-3 w-3" />
                        Mark all
                      </button>
                    </div>
                    <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                      {notices.length === 0 ? (
                        <p className="px-4 py-6 text-center text-xs text-slate-400">
                          No notices recorded.
                        </p>
                      ) : (
                        notices.slice(0, 8).map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              markNoticeRead(n.id);
                              setNotifOpen(false);
                              if (n.linkTo) navigate(n.linkTo);
                            }}
                            className={cn(
                              'block w-full px-3.5 py-2.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60',
                              !n.read && 'bg-brand-50/40 dark:bg-brand-950/20'
                            )}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                {n.title}
                              </span>
                              {!n.read && (
                                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" />
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {n.message}
                            </p>
                            <p className="mt-1 text-[10px] text-slate-400">
                              {formatDisplayDateTime(n.createdAt)}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Role Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setRoleMenuOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-[10px] font-bold text-white">
                  {activeUser?.alias ?? 'KS'}
                </span>
                <div className="hidden text-left leading-tight md:block">
                  <p className="text-[11px] font-semibold text-slate-900 dark:text-white">
                    {activeUser?.name ?? 'Demo User'}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    {ROLE_META[activeRole].label}
                  </p>
                </div>
              </button>
              {roleMenuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setRoleMenuOpen(false)} />
                  <div className="absolute right-0 z-20 mt-2 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                        <UserCheck className="h-3.5 w-3.5 text-brand-600" />
                        Switch Demo Role
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                        Simulated frontend role control (not production auth).
                      </p>
                    </div>
                    <div className="p-1.5">
                      {ALL_ROLES.map((roleId) => {
                        const meta = ROLE_META[roleId];
                        const selected = activeRole === roleId;
                        return (
                          <button
                            key={roleId}
                            type="button"
                            onClick={() => {
                              setActiveRole(roleId);
                              setRoleMenuOpen(false);
                              addToast('Demo role switched', 'info', `Active view: ${meta.label}`);
                            }}
                            className={cn(
                              'flex w-full flex-col rounded-lg px-2.5 py-2 text-left transition',
                              selected
                                ? 'bg-brand-50 text-brand-900 ring-1 ring-inset ring-brand-200 dark:bg-brand-950/60 dark:text-brand-100 dark:ring-brand-800'
                                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                            )}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold">{meta.label}</span>
                              {selected && <Badge variant="lime">Active</Badge>}
                            </div>
                            <span className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                              {meta.description}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Global Search Modal */}
        {searchOpen && (
          <div
            className="no-print fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 p-4 pt-20 backdrop-blur-[2px]"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSearchOpen(false);
            }}
          >
            <div className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-center gap-2.5 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <Search className="h-4 w-4 text-slate-400" />
                <input
                  autoFocus
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Type template name, REQ-2026-101, rule, or audit ref..."
                  className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="max-h-80 overflow-y-auto p-2">
                {searchQuery.trim() === '' ? (
                  <p className="px-3 py-6 text-center text-xs text-slate-400">
                    Search across templates, requests, automation rules, and audit trail entries.
                  </p>
                ) : searchResults.length === 0 ? (
                  <p className="px-3 py-6 text-center text-xs text-slate-400">
                    No matching records for &ldquo;{searchQuery}&rdquo;.
                  </p>
                ) : (
                  searchResults.map((res, idx) => (
                    <button
                      key={`${res.type}-${idx}`}
                      type="button"
                      onClick={() => {
                        navigate(res.to);
                        setSearchOpen(false);
                        setSearchQuery('');
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-brand-50 dark:hover:bg-slate-800"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                          {res.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {res.subtitle}
                        </p>
                      </div>
                      <Badge variant="indigo">{res.type}</Badge>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Print Header (visible only when printing) */}
        <div className="print-only border-b border-slate-300 pb-3 mb-4 px-2">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-bold text-slate-900">{settings.companyName}</h1>
              <p className="text-xs text-slate-600">
                {settings.address}, {settings.city}, {settings.state} · {settings.contactEmail}
              </p>
            </div>
            <div className="text-right">
              <p className="text-sm font-bold text-brand-700">LEO WorkflowX</p>
              <p className="text-[10px] text-slate-500">Powered by Legendary One</p>
            </div>
          </div>
        </div>

        {/* Page Body */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6" key={location.pathname}>
          {children}
        </main>

        {/* Subtle Footer */}
        <footer className="border-t border-slate-200/80 bg-white px-6 py-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <span>
              <strong className="font-semibold text-slate-700 dark:text-slate-300">LEO WorkflowX</strong> · {settings.companyName}
            </span>
            <span>
              Powered by Legendary One · Simulated local demonstration data only (no external server).
            </span>
          </div>
        </footer>
      </div>

      <ToastContainer />
    </div>
  );
};
