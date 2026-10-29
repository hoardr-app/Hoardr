import { pathFromAppLink } from './appLinks';
import { linking, resolvePathAlias } from './linking';

test.each([
  ['hoardr://posts/p1', '/posts/p1'],
  ['hoardr://users/u_mira', '/users/u_mira'],
  ['hoardr://notifications', '/notifications'],
  ['hoardr://trades/t1', '/trades/t1'],
  ['hoardr://matches', '/discover/matches'],
  ['https://evil.example/posts/p1', null],
  ['hoardr://', null],
])('%s -> %s', (link, path) => {
  expect(pathFromAppLink(link)).toBe(path);
});

test.each([
  ['/matches', '/discover/matches'],
  ['/wishlist', '/discover/wants'],
  ['/matches?ref=push', '/discover/matches?ref=push'],
  ['/trades/t1', '/trades/t1'],
  ['/posts/p1', '/posts/p1'],
])('resolvePathAlias(%s) -> %s', (path, resolved) => {
  expect(resolvePathAlias(path)).toBe(resolved);
});

test('trade and match links open the right screens', () => {
  const routeOf = (path: string) => {
    const state = linking.getStateFromPath!(path, linking.config);
    const top = state?.routes[state.routes.length - 1];
    const nested = top?.state?.routes[top.state.routes.length - 1];
    return { name: top?.name, params: top?.params, nested: nested?.name, nestedParams: nested?.params };
  };
  expect(routeOf('/trades/t1')).toMatchObject({ name: 'TradeDetail', params: { tradeId: 't1' } });
  expect(routeOf('/trades')).toMatchObject({ name: 'Main', nested: 'Trades' });
  expect(routeOf('/matches')).toMatchObject({ name: 'Main', nested: 'Discover', nestedParams: { segment: 'matches' } });
  expect(routeOf('/wishlist')).toMatchObject({ name: 'Main', nested: 'Discover', nestedParams: { segment: 'wants' } });
});

test('badge, group and event links open the right screens', () => {
  const routeOf = (path: string) => {
    const state = linking.getStateFromPath!(path, linking.config);
    const top = state?.routes[state.routes.length - 1];
    const nested = top?.state?.routes[top.state.routes.length - 1];
    return { name: top?.name, params: top?.params, nested: nested?.name, nestedParams: nested?.params };
  };
  expect(routeOf('/badges/first_event')).toMatchObject({ name: 'BadgeDetail', params: { badgeId: 'first_event' } });
  expect(routeOf('/groups/g1')).toMatchObject({ name: 'GroupDetail', params: { groupId: 'g1' } });
  expect(routeOf('/events/e1')).toMatchObject({ name: 'EventDetail', params: { eventId: 'e1' } });
  expect(routeOf('/share/tok123')).toMatchObject({ name: 'SharedCollection', params: { token: 'tok123' } });
  expect(routeOf('/discover/groups')).toMatchObject({ name: 'Main', nested: 'Discover', nestedParams: { segment: 'groups' } });
});

test('https share links are ours and open the shared collection', () => {
  expect(pathFromAppLink('https://hoardr.app/c/tok123')).toBe('/share/tok123');
  expect(pathFromAppLink('hoardr://share/tok123')).toBe('/share/tok123');
  expect(pathFromAppLink('https://example.com/c/tok123')).toBeNull();
});
