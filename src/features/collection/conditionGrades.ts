import type { components } from '@shared/api/generated/schema';

export type ConditionGrade = components['schemas']['ConditionGrade'];

// Ordered best -> worst-ish, as shown in the picker. `signed` is a property
// rather than a wear level, but it's a single enum server-side, so it lives here.
export const CONDITION_GRADES: readonly { value: ConditionGrade; label: string }[] = [
  { value: 'sealed', label: 'Sealed' },
  { value: 'mint', label: 'Mint' },
  { value: 'near_mint', label: 'Near mint' },
  { value: 'good', label: 'Good' },
  { value: 'played', label: 'Played' },
  { value: 'loose', label: 'Loose' },
  { value: 'signed', label: 'Signed' },
];

export const CONDITION_GRADE_VALUES = CONDITION_GRADES.map(g => g.value) as [ConditionGrade, ...ConditionGrade[]];

export function conditionLabel(grade: ConditionGrade): string {
  return CONDITION_GRADES.find(g => g.value === grade)?.label ?? grade;
}
