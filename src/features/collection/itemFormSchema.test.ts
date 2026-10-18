import { formValuesFromPrefill, itemFormSchema, requestFromFormValues } from './itemFormSchema';

const valid = { title: 'X-Wing', conditionGrade: 'sealed', estimatedValue: '85.5', notes: '', isOpenToTrade: true, tags: [] };

test('accepts a complete item and converts it to an API request', () => {
  const parsed = itemFormSchema.parse({ ...valid, title: '  X-Wing  ', notes: '  dented box ' });

  expect(requestFromFormValues(parsed)).toEqual({
    title: 'X-Wing',
    conditionGrade: 'sealed',
    estimatedValue: 85.5,
    notes: 'dented box',
    isOpenToTrade: true,
    tags: [],
  });
});

test('blank optional fields become null, not 0 or ""', () => {
  const parsed = itemFormSchema.parse({ ...valid, estimatedValue: '', notes: '   ' });

  expect(requestFromFormValues(parsed)).toMatchObject({ estimatedValue: null, notes: null });
});

test.each([
  ['title', { title: '   ' }],
  ['conditionGrade', { conditionGrade: undefined }],
  ['conditionGrade', { conditionGrade: 'pristine' }],
  ['estimatedValue', { estimatedValue: '12.345' }],
  ['estimatedValue', { estimatedValue: '-4' }],
  ['estimatedValue', { estimatedValue: 'abc' }],
])('rejects an invalid %s', (field, override) => {
  const result = itemFormSchema.safeParse({ ...valid, ...override });

  expect(result.success).toBe(false);
  expect(result.error?.issues[0].path).toEqual([field]);
});

test('prefills from a catalog match but leaves condition for the user to choose', () => {
  expect(formValuesFromPrefill({ title: 'Zelda', estimatedValue: 45, barcode: '123' })).toEqual({
    title: 'Zelda',
    estimatedValue: '45',
    notes: '',
    isOpenToTrade: false,
    tags: [],
  });
});
