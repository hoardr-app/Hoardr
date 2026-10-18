import { z } from 'zod';
import type { CreateItemRequest, Item } from './api';
import { CONDITION_GRADE_VALUES } from './conditionGrades';
import type { ItemPrefill } from './types';

// Field rules mirror the backend's item validation (mock-server
// validateItemFields / the future Pydantic schema) — keep them in sync.
export const itemFormSchema = z.object({
  title: z.string().trim().min(1, 'Give the item a name').max(200, 'Keep it under 200 characters'),
  conditionGrade: z.enum(CONDITION_GRADE_VALUES, { error: 'Pick a condition' }),
  // Kept as text while editing so partial input like "12." isn't mangled.
  estimatedValue: z
    .string()
    .trim()
    .refine(v => v === '' || /^\d{1,9}(\.\d{1,2})?$/.test(v), 'Enter an amount like 24.99'),
  notes: z.string().max(2000, 'Keep notes under 2000 characters'),
  isOpenToTrade: z.boolean(),
  // One value per tag category; the picker UI enforces that.
  tags: z.array(z.object({ categoryId: z.string(), valueId: z.string() })),
});

export type ItemFormValues = z.infer<typeof itemFormSchema>;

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
    conditionGrade: values.conditionGrade,
    estimatedValue: values.estimatedValue === '' ? null : Number(values.estimatedValue),
    notes: notes === '' ? null : notes,
    isOpenToTrade: values.isOpenToTrade,
    tags: values.tags,
  };
}
