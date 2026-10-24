import { z } from 'zod';
import { i18n } from '@shared/i18n';
import type { CreateItemRequest, Item } from './api';
import { CONDITION_GRADE_VALUES } from './conditionGrades';
import type { ItemPrefill } from './types';

// Field rules mirror the backend's item validation (mock-server
// validateItemFields / the future Pydantic schema) — keep them in sync.
// Messages are functions so they're looked up when shown, not at import time.
// Condition is required for items in physical collections, optional for digital ones.
export function itemFormSchemaFor({ requireCondition }: { requireCondition: boolean }) {
  return baseSchema.superRefine((values, ctx) => {
    if (requireCondition && !values.conditionGrade) {
      ctx.addIssue({ code: 'custom', path: ['conditionGrade'], message: i18n.t('items:validation.conditionRequired') });
    }
  });
}

const baseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, { error: () => i18n.t('items:validation.nameRequired') })
    .max(200, { error: () => i18n.t('items:validation.nameTooLong') }),
  conditionGrade: z.enum(CONDITION_GRADE_VALUES, { error: () => i18n.t('items:validation.conditionRequired') }).nullish(),
  // Kept as text while editing so partial input like "12." isn't mangled.
  estimatedValue: z
    .string()
    .trim()
    .refine(v => v === '' || /^\d{1,9}(\.\d{1,2})?$/.test(v), { error: () => i18n.t('items:validation.valueFormat') }),
  notes: z.string().max(2000, { error: () => i18n.t('items:validation.notesTooLong') }),
  isOpenToTrade: z.boolean(),
  // One value per tag category; the picker UI enforces that.
  tags: z.array(z.object({ categoryId: z.string(), valueId: z.string() })),
});

/** The physical-collection rules (condition required). */
export const itemFormSchema = itemFormSchemaFor({ requireCondition: true });

export type ItemFormValues = z.infer<typeof baseSchema>;

export function formValuesFromItem(item: Item): ItemFormValues {
  return {
    title: item.title,
    conditionGrade: item.conditionGrade,
    estimatedValue: item.estimatedValue != null ? String(item.estimatedValue) : '',
    notes: item.notes ?? '',
    isOpenToTrade: item.isOpenToTrade,
    tags: item.tags ?? [],
  };
}

export function formValuesFromPrefill(prefill: ItemPrefill | undefined): Partial<ItemFormValues> {
  return {
    title: prefill?.title ?? '',
    conditionGrade: prefill?.conditionGrade ?? undefined,
    estimatedValue: prefill?.estimatedValue != null ? String(prefill.estimatedValue) : '',
    notes: '',
    isOpenToTrade: false,
    tags: [],
  };
}

export function requestFromFormValues(values: ItemFormValues): Omit<CreateItemRequest, 'catalogItemId'> {
  const notes = values.notes.trim();
  return {
    title: values.title.trim(),
    conditionGrade: values.conditionGrade ?? null,
    estimatedValue: values.estimatedValue === '' ? null : Number(values.estimatedValue),
    notes: notes === '' ? null : notes,
    isOpenToTrade: values.isOpenToTrade,
    tags: values.tags,
  };
}
