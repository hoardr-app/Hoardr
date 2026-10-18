import type { components } from '@shared/api/generated/schema';
import { i18n } from '@shared/i18n';

export type ConditionGrade = components['schemas']['ConditionGrade'];

// Ordered best -> worst-ish, as shown in the picker. `signed` is a property
// rather than a wear level, but it's a single enum server-side, so it lives here.
// Labels come from the `items` string table (items:condition.*).
export const CONDITION_GRADES: readonly { value: ConditionGrade }[] = [
  { value: 'sealed' },
  { value: 'mint' },
  { value: 'near_mint' },
  { value: 'good' },
  { value: 'played' },
  { value: 'loose' },
  { value: 'signed' },
];

export const CONDITION_GRADE_VALUES = CONDITION_GRADES.map(g => g.value) as [ConditionGrade, ...ConditionGrade[]];

/** Null for items without a condition (allowed in digital collections). */
export function conditionLabel(grade: ConditionGrade): string;
export function conditionLabel(grade: ConditionGrade | null | undefined): string | null;
export function conditionLabel(grade: ConditionGrade | null | undefined): string | null {
  return grade ? i18n.t(`items:condition.${grade}`) : null;
}
