import type {
  ConditionOperator,
  FormField,
  RequestInstance,
  RuleCondition,
  StageNode,
  TransitionRule,
  WorkflowTemplate,
} from './types';

export const OPERATOR_LABELS: Record<ConditionOperator, string> = {
  equals: 'Equals (=)',
  not_equals: 'Not equals (≠)',
  gt: 'Greater than (>)',
  gte: 'At least (≥)',
  lt: 'Less than (<)',
  lte: 'At most (≤)',
  contains: 'Contains text',
  is_checked: 'Is checked (true)',
  is_empty: 'Is empty',
  is_not_empty: 'Is not empty',
};

/**
 * Deterministic, safe condition evaluator. No eval or arbitrary JS is ever executed.
 */
export function evaluateCondition(
  condition: RuleCondition | null | undefined,
  responses: Record<string, string | number | boolean>
): boolean {
  if (!condition || !condition.fieldKey) return true;

  const raw = responses[condition.fieldKey];
  const strVal = raw === undefined || raw === null ? '' : String(raw).trim();
  const target = (condition.value ?? '').trim();

  switch (condition.operator) {
    case 'equals':
      return strVal.toLowerCase() === target.toLowerCase();
    case 'not_equals':
      return strVal.toLowerCase() !== target.toLowerCase();
    case 'gt': {
      const a = Number(strVal);
      const b = Number(target);
      return Number.isFinite(a) && Number.isFinite(b) && a > b;
    }
    case 'gte': {
      const a = Number(strVal);
      const b = Number(target);
      return Number.isFinite(a) && Number.isFinite(b) && a >= b;
    }
    case 'lt': {
      const a = Number(strVal);
      const b = Number(target);
      return Number.isFinite(a) && Number.isFinite(b) && a < b;
    }
    case 'lte': {
      const a = Number(strVal);
      const b = Number(target);
      return Number.isFinite(a) && Number.isFinite(b) && a <= b;
    }
    case 'contains':
      return strVal.toLowerCase().includes(target.toLowerCase());
    case 'is_checked':
      return raw === true || strVal.toLowerCase() === 'true';
    case 'is_empty':
      return strVal === '';
    case 'is_not_empty':
      return strVal !== '';
    default:
      return false;
  }
}

export function formatCondition(
  condition: RuleCondition | null | undefined,
  fields?: FormField[]
): string {
  if (!condition || !condition.fieldKey) return 'Always (no condition)';
  const fieldLabel =
    fields?.find((f) => f.key === condition.fieldKey)?.label ?? condition.fieldKey;
  if (condition.operator === 'is_checked') return `${fieldLabel} is checked`;
  if (condition.operator === 'is_empty') return `${fieldLabel} is empty`;
  if (condition.operator === 'is_not_empty') return `${fieldLabel} is not empty`;
  const opMap: Record<ConditionOperator, string> = {
    equals: '=',
    not_equals: '≠',
    gt: '>',
    gte: '≥',
    lt: '<',
    lte: '≤',
    contains: 'contains',
    is_checked: 'is checked',
    is_empty: 'is empty',
    is_not_empty: 'is not empty',
  };
  return `${fieldLabel} ${opMap[condition.operator]} ${condition.value}`;
}

export function isFieldVisible(
  field: FormField,
  responses: Record<string, string | number | boolean>
): boolean {
  if (!field.visibilityRule || !field.visibilityRule.fieldKey) return true;
  return evaluateCondition(field.visibilityRule, responses);
}

/**
 * Validates dynamic form responses against a template's fields and visibility rules.
 */
export function validateFormResponses(
  fields: FormField[],
  responses: Record<string, string | number | boolean>
): Record<string, string> {
  const errors: Record<string, string> = {};

  for (const field of fields) {
    if (!isFieldVisible(field, responses)) continue;

    const val = responses[field.key];
    const str = val === undefined || val === null ? '' : String(val).trim();

    if (field.required) {
      if (field.type === 'checkbox') {
        if (val !== true && str !== 'true') {
          errors[field.key] = `${field.label} must be confirmed.`;
          continue;
        }
      } else if (str === '') {
        errors[field.key] = `${field.label} is required.`;
        continue;
      }
    }

    if (str !== '' && field.type === 'number') {
      const num = Number(str);
      if (!Number.isFinite(num)) {
        errors[field.key] = `${field.label} must be a valid number.`;
      } else {
        if (field.min !== undefined && num < field.min) {
          errors[field.key] = `${field.label} must be at least ${field.min}${field.unit ? ` ${field.unit}` : ''}.`;
        }
        if (field.max !== undefined && num > field.max) {
          errors[field.key] = `${field.label} must not exceed ${field.max}${field.unit ? ` ${field.unit}` : ''}.`;
        }
      }
    }

    if (str !== '' && field.type === 'select' && field.options.length > 0) {
      if (!field.options.includes(str)) {
        errors[field.key] = `Please select a valid option for ${field.label}.`;
      }
    }
  }

  return errors;
}

export interface GraphValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  unreachableStages: string[];
  danglingTransitions: string[];
}

/**
 * Validates workflow stage graph reachability (BFS from initial stage) and checks
 * for dangling transition destinations, missing initial/terminal stages, etc.
 */
export function validateWorkflowGraph(
  stages: StageNode[],
  transitions: TransitionRule[]
): GraphValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const danglingTransitions: string[] = [];
  const stageKeys = new Set(stages.map((s) => s.key));

  if (stages.length === 0) {
    errors.push('At least one stage is required.');
    return { valid: false, errors, warnings, unreachableStages: [], danglingTransitions };
  }

  const initialStages = stages.filter((s) => s.isInitial);
  if (initialStages.length === 0) {
    errors.push('No initial stage configured.');
  } else if (initialStages.length > 1) {
    errors.push('Only one initial stage is allowed.');
  }

  const terminalStages = stages.filter((s) => s.isTerminal);
  if (terminalStages.length === 0) {
    warnings.push('No terminal (closing) stage configured.');
  }

  for (const t of transitions) {
    if (!stageKeys.has(t.fromStageKey)) {
      danglingTransitions.push(t.id);
      errors.push(`Transition "${t.actionLabel}" starts from missing stage "${t.fromStageKey}".`);
    }
    if (!stageKeys.has(t.toStageKey)) {
      danglingTransitions.push(t.id);
      errors.push(`Transition "${t.actionLabel}" points to dangling stage "${t.toStageKey}".`);
    }
    if (t.rejectionPathStageKey && !stageKeys.has(t.rejectionPathStageKey)) {
      danglingTransitions.push(t.id);
      errors.push(
        `Transition "${t.actionLabel}" rejection path references missing stage "${t.rejectionPathStageKey}".`
      );
    }
  }

  // BFS reachability from initial stage
  const visited = new Set<string>();
  const queue: string[] = [];
  if (initialStages[0]) {
    visited.add(initialStages[0].key);
    queue.push(initialStages[0].key);
  }

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const t of transitions) {
      if (t.fromStageKey === current) {
        if (stageKeys.has(t.toStageKey) && !visited.has(t.toStageKey)) {
          visited.add(t.toStageKey);
          queue.push(t.toStageKey);
        }
        if (
          t.rejectionPathStageKey &&
          stageKeys.has(t.rejectionPathStageKey) &&
          !visited.has(t.rejectionPathStageKey)
        ) {
          visited.add(t.rejectionPathStageKey);
          queue.push(t.rejectionPathStageKey);
        }
      }
    }
  }

  const unreachableStages = stages
    .filter((s) => !visited.has(s.key))
    .map((s) => s.key);

  if (unreachableStages.length > 0 && initialStages.length === 1) {
    errors.push(
      `Unreachable stage(s): ${unreachableStages
        .map((k) => stages.find((s) => s.key === k)?.name ?? k)
        .join(', ')}.`
    );
  }

  // Dead-end non-terminal stage check
  for (const s of stages) {
    if (!s.isTerminal) {
      const outgoing = transitions.filter((t) => t.fromStageKey === s.key);
      if (outgoing.length === 0) {
        warnings.push(`Non-terminal stage "${s.name}" has no outgoing transitions.`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    unreachableStages,
    danglingTransitions,
  };
}

export function getAvailableTransitions(
  instance: RequestInstance
): TransitionRule[] {
  if (
    instance.status === 'approved' ||
    instance.status === 'rejected' ||
    instance.status === 'cancelled'
  ) {
    return [];
  }
  return instance.snapshot.transitions.filter(
    (t) =>
      t.fromStageKey === instance.currentStageKey &&
      evaluateCondition(t.condition, instance.responses)
  );
}

export function isRequestOverdue(
  instance: RequestInstance,
  now: Date = new Date()
): boolean {
  if (
    instance.archived ||
    instance.status === 'approved' ||
    instance.status === 'rejected' ||
    instance.status === 'cancelled'
  ) {
    return false;
  }
  const due = new Date(`${instance.dueDate}T23:59:59`);
  return due.getTime() < now.getTime();
}

export function canPublishTemplate(template: WorkflowTemplate): GraphValidationResult {
  const result = validateWorkflowGraph(template.stages, template.transitions);
  if (template.fields.length === 0) {
    result.errors.push('Template must define at least one form field before publishing.');
    result.valid = false;
  }
  return result;
}

export function computeHoursBetween(startIso: string, endIso: string): number {
  const diffMs = new Date(endIso).getTime() - new Date(startIso).getTime();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 0.5;
  return Math.max(0.5, Math.round((diffMs / (1000 * 60 * 60)) * 10) / 10);
}
