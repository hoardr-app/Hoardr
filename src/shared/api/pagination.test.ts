import { QueryClient } from '@tanstack/react-query';
import { appendToPages, prependToPages, removeFromPages, trimToFirstPage, updateInPages, type Pages } from './pagination';

type Entry = { id: string; n: number };

const pages = (...ids: string[][]): Pages<Entry> => ({
  pages: ids.map((group, i) => ({ data: group.map(id => ({ id, n: 0 })), nextCursor: i < ids.length - 1 ? `c${i + 1}` : null })),
  pageParams: ids.map((_, i) => (i === 0 ? undefined : `c${i}`)),
});

const ids = (client: QueryClient, key: string[]) => client.getQueryData<Pages<Entry>>(key)!.pages.map(p => p.data.map(e => e.id));

function setup() {
  const client = new QueryClient();
  client.setQueryData(['feed', 'following'], pages(['a', 'b'], ['c']));
  client.setQueryData(['feed', 'everyone'], pages(['x', 'a']));
  client.setQueryData(['other'], pages(['a']));
  return client;
}

test('updateInPages changes the entry in every list under the key prefix, and nothing else', () => {
  const client = setup();
  updateInPages<Entry>(client, ['feed'], 'a', e => ({ ...e, n: 1 }));

  const n = (key: string[]) => client.getQueryData<Pages<Entry>>(key)!.pages.flatMap(p => p.data).find(e => e.id === 'a')!.n;
  expect(n(['feed', 'following'])).toBe(1);
  expect(n(['feed', 'everyone'])).toBe(1);
  expect(n(['other'])).toBe(0);
});

test('non-paged queries under the same prefix are left alone', () => {
  const client = setup();
  client.setQueryData(['feed', 'profile'], { id: 'a', n: 0 });
  updateInPages<Entry>(client, ['feed'], 'a', e => ({ ...e, n: 1 }));

  expect(client.getQueryData(['feed', 'profile'])).toEqual({ id: 'a', n: 0 });
});

test('removeFromPages drops the entry from every page', () => {
  const client = setup();
  removeFromPages(client, ['feed'], 'a');

  expect(ids(client, ['feed', 'following'])).toEqual([['b'], ['c']]);
  expect(ids(client, ['feed', 'everyone'])).toEqual([['x']]);
});

test('prependToPages adds to the first page once', () => {
  const client = setup();
  prependToPages(client, ['feed', 'following'], { id: 'new', n: 0 });
  prependToPages(client, ['feed', 'following'], { id: 'new', n: 0 });

  expect(ids(client, ['feed', 'following'])).toEqual([['new', 'a', 'b'], ['c']]);
});

test('appendToPages adds to the last loaded page once', () => {
  const client = setup();
  appendToPages(client, ['feed', 'following'], { id: 'z', n: 0 });
  appendToPages(client, ['feed', 'following'], { id: 'z', n: 0 });

  expect(ids(client, ['feed', 'following'])).toEqual([['a', 'b'], ['c', 'z']]);
});

test('trimToFirstPage keeps only the first page and its param', () => {
  const trimmed = trimToFirstPage(pages(['a'], ['b'], ['c']));

  expect(trimmed.pages.map(p => p.data.map(e => e.id))).toEqual([['a']]);
  expect(trimmed.pageParams).toEqual([undefined]);
});
