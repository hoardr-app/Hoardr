/** Values carried from a barcode scan into the add-item form. */
export type ItemPrefill = {
  title?: string;
  catalogItemId?: string;
  estimatedValue?: number | null;
  /** The scanned code — shown so the user can tell a mis-scan from a catalog miss. */
  barcode?: string;
  /** True when the catalog couldn't be asked (offline), as opposed to "no match". */
  lookupSkipped?: boolean;
};
