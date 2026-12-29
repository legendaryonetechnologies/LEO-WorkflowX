import { describe, expect, it } from 'vitest';
import {
  evaluateCondition,
  isFieldVisible,
  validateFormResponses,
  validateWorkflowGraph,
} from './rulesEngine';
import { selectDashboardMetrics } from '../store/selectors';
import { createSeedData } from '../data/seedData';
import type { FormField, StageNode, TransitionRule } from './types';

describe('evaluateCondition', () => {
  it('supports numeric comparisons deterministically', () => {
    expect(evaluateCondition({ fieldKey: 'cost', operator: 'gte', value: '500000' }, { cost: 640000 })).toBe(true);
    expect(evaluateCondition({ fieldKey: 'cost', operator: 'gte', value: '500000' }, { cost: 120000 })).toBe(false);
    expect(evaluateCondition({ fieldKey: 'cost', operator: 'lt', value: '100' }, { cost: 50 })).toBe(true);
  });

  it('supports text and boolean checks', () => {
    expect(evaluateCondition({ fieldKey: 'type', operator: 'equals', value: 'VPN Token' }, { type: 'vpn token' })).toBe(true);
    expect(evaluateCondition({ fieldKey: 'note', operator: 'contains', value: 'audit' }, { note: 'Quarterly audit run' })).toBe(true);
    expect(evaluateCondition({ fieldKey: 'ack', operator: 'is_checked', value: 'true' }, { ack: true })).toBe(true);
    expect(evaluateCondition({ fieldKey: 'ack', operator: 'is_checked', value: 'true' }, { ack: false })).toBe(false);
    expect(evaluateCondition({ fieldKey: 'empty_f', operator: 'is_empty', value: '' }, {})).toBe(true);
  });
});

describe('validateFormResponses', () => {
  const fields: FormField[] = [
    { id: '1', key: 'amount', label: 'Amount', type: 'number', required: true, defaultValue: '', options: [], min: 1000, max: 1000000, unit: 'INR', order: 1 },
    {
      id: '2',
      key: 'justification',
      label: 'Board Note',
      type: 'textarea',
      required: true,
      defaultValue: '',
      options: [],
      visibilityRule: { fieldKey: 'amount', operator: 'gte', value: '500000' },
      order: 2,
    },
    { id: '3', key: 'ack', label: 'Verified', type: 'checkbox', required: true, defaultValue: 'false', options: [], order: 3 },
  ];

  it('skips hidden conditional required fields', () => {
    expect(isFieldVisible(fields[1], { amount: 25000 })).toBe(false);
    const errs = validateFormResponses(fields, { amount: 25000, ack: true });
    expect(Object.keys(errs)).toHaveLength(0);
  });

  it('requires conditional field when visible and enforces numeric bounds', () => {
    expect(isFieldVisible(fields[1], { amount: 600000 })).toBe(true);
    const errs = validateFormResponses(fields, { amount: 600000, ack: false });
    expect(errs.justification).toBeTruthy();
    expect(errs.ack).toBeTruthy();

    const boundErrs = validateFormResponses(fields, { amount: 500, ack: true });
    expect(boundErrs.amount).toContain('at least 1000');
  });
});

describe('validateWorkflowGraph', () => {
  const baseStages: StageNode[] = [
    { id: '1', key: 'start', name: 'Start', assigneeRole: 'team_manager', description: '', isInitial: true, isTerminal: false, timeoutHours: 24, color: 'indigo', x: 0, y: 0 },
    { id: '2', key: 'review', name: 'Review', assigneeRole: 'approver', description: '', isInitial: false, isTerminal: false, timeoutHours: 48, color: 'sky', x: 0, y: 0 },
    { id: '3', key: 'done', name: 'Done', assigneeRole: 'approver', description: '', isInitial: false, isTerminal: true, terminalOutcome: 'approved', timeoutHours: 0, color: 'lime', x: 0, y: 0 },
  ];

  it('passes for a fully reachable graph', () => {
    const trs: TransitionRule[] = [
      { id: 't1', fromStageKey: 'start', toStageKey: 'review', actionLabel: 'Review', requiredRole: 'team_manager' },
      { id: 't2', fromStageKey: 'review', toStageKey: 'done', actionLabel: 'Approve', requiredRole: 'approver' },
    ];
    const res = validateWorkflowGraph(baseStages, trs);
    expect(res.valid).toBe(true);
    expect(res.unreachableStages).toHaveLength(0);
    expect(res.danglingTransitions).toHaveLength(0);
  });

  it('detects unreachable stages and dangling destinations', () => {
    const trs: TransitionRule[] = [
      { id: 't1', fromStageKey: 'start', toStageKey: 'ghost_stage', actionLabel: 'Bad Link', requiredRole: 'team_manager' },
    ];
    const res = validateWorkflowGraph(baseStages, trs);
    expect(res.valid).toBe(false);
    expect(res.danglingTransitions).toContain('t1');
    expect(res.unreachableStages).toContain('review');
    expect(res.unreachableStages).toContain('done');
  });
});

describe('selectDashboardMetrics', () => {
  it('computes coherent metrics from seed data', () => {
    const seed = createSeedData();
    const metrics = selectDashboardMetrics(seed);
    expect(metrics.activeWorkflows).toBe(5);
    expect(metrics.draftWorkflows).toBe(2);
    expect(metrics.submittedRequests).toBe(seed.requests.length);
    expect(metrics.overdueSteps).toBeGreaterThanOrEqual(2);
    expect(metrics.avgStageDurationHours).toBeGreaterThan(0);
  });
});
