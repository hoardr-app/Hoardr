import type { ConditionGrade } from './conditionGrades';

/** Values carried into the add-item form: from a barcode scan, or an item received in a trade. */
export type ItemPrefill = {
  title?: string;
  conditionGrade?: ConditionGrade | null;
  catalogItemId?: string;
  estimatedValue?: number | null;
  /** The scanned code — shown so the user can tell a mis-scan from a catalog miss. */
  barcode?: string;
  /** True when the catalog couldn't be asked (offline), as opposed to "no match". */
  lookupSkipped?: boolean;
};
