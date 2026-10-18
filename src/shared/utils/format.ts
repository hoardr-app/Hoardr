import { deviceLocale } from '@shared/i18n';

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
