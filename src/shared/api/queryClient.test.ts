import { QueryClient } from '@tanstack/react-query';
import { NOT_PERSISTED, persistOptions, shouldPersistQuery } from './queryClient';

test('queries marked NOT_PERSISTED are not saved to the device', () => {
  const client = new QueryClient();
  client.setQueryData(['mine'], 1);
  client.setQueryData(['theirs'], 2);
  client.getQueryCache().find({ queryKey: ['theirs'] })!.options.meta = NOT_PERSISTED.meta;

  const persisted = client
    .getQueryCache()
    .getAll()
    .filter(shouldPersistQuery)
    .map(q => q.queryKey[0]);
  expect(persisted).toEqual(['mine']);
});

test('paged lists are saved with their first page only; other data as is', () => {
  const serialize = persistOptions.dehydrateOptions.serializeData;
  const pages = {
    pages: [
      { data: [{ id: 'a' }], nextCursor: 'c1' },
      { data: [{ id: 'b' }], nextCursor: null },
    ],
    pageParams: [undefined, 'c1'],
  };

  expect(serialize(pages)).toEqual({ pages: [pages.pages[0]], pageParams: [undefined] });
  expect(serialize({ id: 'x' })).toEqual({ id: 'x' });
});
