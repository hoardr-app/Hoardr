import { deviceLocale, i18n } from '@shared/i18n';

// Formatting follows the device locale (e.g. "85,00 $" in German), even when
// the text itself falls back to English. Currency is fixed to USD until the
// backend models a per-user currency.
const currency = new Intl.NumberFormat(deviceLocale, { style: 'currency', currency: 'USD' });
const date = new Intl.DateTimeFormat(deviceLocale, { dateStyle: 'medium' });

export function formatCurrency(value: number): string {
  return currency.format(value);
}

export function formatDate(iso: string): string {
  return date.format(new Date(iso));
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * "5m" / "3h" / "2d" (or "5 minutes ago" etc. with `long`, for screen
 * readers); older than a week falls back to the date. From string tables
 * rather than Intl.RelativeTimeFormat, which Hermes doesn't reliably provide.
 */
export function formatRelativeTime(iso: string, { long = false, now = Date.now() }: { long?: boolean; now?: number } = {}): string {
  const elapsed = Math.max(0, now - new Date(iso).getTime());
  if (elapsed < MINUTE) return i18n.t(long ? 'common:time.justNow' : 'common:time.justNowShort');
  if (elapsed < HOUR) {
    const count = Math.floor(elapsed / MINUTE);
    return long ? i18n.t('common:time.minutesAgo', { count }) : i18n.t('common:time.minutesShort', { count });
  }
  if (elapsed < DAY) {
    const count = Math.floor(elapsed / HOUR);
    return long ? i18n.t('common:time.hoursAgo', { count }) : i18n.t('common:time.hoursShort', { count });
  }
  if (elapsed < 7 * DAY) {
    const count = Math.floor(elapsed / DAY);
    return long ? i18n.t('common:time.daysAgo', { count }) : i18n.t('common:time.daysShort', { count });
  }
  return formatDate(iso);
}

const dateTime = new Intl.DateTimeFormat(deviceLocale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const dayOnly = new Intl.DateTimeFormat(deviceLocale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const timeOnly = new Intl.DateTimeFormat(deviceLocale, { hour: 'numeric', minute: '2-digit' });

/** "Sat, 1 Nov 2026, 18:00" (device locale). */
export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}

/** "Sat, 1 Nov 2026" (device locale). */
export function formatDay(iso: string): string {
  return dayOnly.format(new Date(iso));
}

/** "18:00" / "6:00 PM" (device locale). */
export function formatTime(iso: string): string {
  return timeOnly.format(new Date(iso));
}

/** "Sat, 1 Nov 2026, 18:00 – 21:00"; the end's date is repeated only when it's another day. */
export function formatTimeRange(startIso: string, endIso: string | null): string {
  if (!endIso) return formatDateTime(startIso);
  const sameDay = new Date(startIso).toDateString() === new Date(endIso).toDateString();
  return `${formatDateTime(startIso)} – ${sameDay ? formatTime(endIso) : formatDateTime(endIso)}`;
}
