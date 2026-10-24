import { formatDate, formatRelativeTime } from './format';

const now = Date.parse('2026-10-23T12:00:00Z');
const ago = (ms: number) => new Date(now - ms).toISOString();
const MIN = 60 * 1000;

test.each([
  [30 * 1000, 'now', 'just now'],
  [MIN, '1m', '1 minute ago'],
  [5 * MIN, '5m', '5 minutes ago'],
  [60 * MIN, '1h', '1 hour ago'],
  [23 * 60 * MIN, '23h', '23 hours ago'],
  [2 * 24 * 60 * MIN, '2d', '2 days ago'],
])('%i ms ago -> "%s" / "%s"', (elapsed, short, long) => {
  expect(formatRelativeTime(ago(elapsed), { now })).toBe(short);
  expect(formatRelativeTime(ago(elapsed), { now, long: true })).toBe(long);
});

test('older than a week shows the date', () => {
  const iso = ago(8 * 24 * 60 * MIN);
  expect(formatRelativeTime(iso, { now })).toBe(formatDate(iso));
});

test('a timestamp slightly in the future (clock skew) counts as now', () => {
  expect(formatRelativeTime(new Date(now + 5000).toISOString(), { now })).toBe('now');
});
