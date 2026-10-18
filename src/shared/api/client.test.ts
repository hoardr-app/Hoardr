import { apiClient } from './client';
import { setAccessToken, setSessionRefresher, setUnauthorizedHandler } from './authToken';
import { mockApi } from '@shared/testing/mockApi';

const collections = { data: [{ id: 'col_1', userId: 'u1', name: 'Mine' }] };

let onUnauthorized: jest.Mock;
let refresher: jest.Mock;

beforeEach(() => {
  setAccessToken('expired');
  onUnauthorized = jest.fn();
  refresher = jest.fn(async () => 'fresh');
  setUnauthorizedHandler(onUnauthorized);
  setSessionRefresher(refresher);
});

function acceptOnlyFreshToken(request: Request) {
  return request.headers.get('Authorization') === 'Bearer fresh'
    ? { body: collections }
    : { status: 401, body: { error: { code: 'unauthorized', message: 'expired' } } };
}

test('refreshes once and replays the request when the access token has expired', async () => {
  const calls = mockApi({ 'GET /collections': acceptOnlyFreshToken });

  const { data } = await apiClient.GET('/collections');

  expect(data).toEqual(collections);
  expect(refresher).toHaveBeenCalledTimes(1);
  expect(calls.map(c => c.headers.get('Authorization'))).toEqual(['Bearer expired', 'Bearer fresh']);
  expect(onUnauthorized).not.toHaveBeenCalled();
});

test('replays the request body too, not just the headers', async () => {
  const calls = mockApi({
    'POST /collections/{id}/items': req =>
      req.headers.get('Authorization') === 'Bearer fresh' ? { status: 201, body: {} } : { status: 401, body: {} },
  });

  await apiClient.POST('/collections/{collectionId}/items', {
    params: { path: { collectionId: 'col_1' } },
    body: { title: 'X-Wing', conditionGrade: 'sealed', isOpenToTrade: false },
  });

  expect(calls).toHaveLength(2);
  expect(calls[1].body).toEqual({ title: 'X-Wing', conditionGrade: 'sealed', isOpenToTrade: false });
});

test('signs out when the refresh fails', async () => {
  refresher.mockResolvedValue(null);
  mockApi({ 'GET /collections': acceptOnlyFreshToken });

  const { error } = await apiClient.GET('/collections');

  expect(error).toBeDefined();
  expect(onUnauthorized).toHaveBeenCalledTimes(1);
});

test('collapses concurrent 401s into a single refresh (refresh tokens are single-use)', async () => {
  let resolveRefresh!: (token: string) => void;
  refresher.mockImplementation(() => new Promise<string>(resolve => (resolveRefresh = resolve)));
  mockApi({ 'GET /collections': acceptOnlyFreshToken, 'GET /collections/{id}/items': req => ({ ...acceptOnlyFreshToken(req), body: { data: [] } }) });

  const both = Promise.all([
    apiClient.GET('/collections'),
    apiClient.GET('/collections/{collectionId}/items', { params: { path: { collectionId: 'col_1' } } }),
  ]);
  await new Promise<void>(r => setTimeout(r, 0));
  resolveRefresh('fresh');
  const [a, b] = await both;

  expect(refresher).toHaveBeenCalledTimes(1);
  expect(a.response.status).toBe(200);
  expect(b.response.status).toBe(200);
});

test('a 401 from /auth/login is a wrong password, not an expired session', async () => {
  mockApi({ 'POST /auth/login': { status: 401, body: { error: { code: 'invalid_credentials', message: 'nope' } } } });

  const { error } = await apiClient.POST('/auth/login', { body: { email: 'a@b.c', password: 'x' } });

  expect(error?.error.code).toBe('invalid_credentials');
  expect(refresher).not.toHaveBeenCalled();
  expect(onUnauthorized).not.toHaveBeenCalled();
});
