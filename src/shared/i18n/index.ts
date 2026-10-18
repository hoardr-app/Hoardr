import i18next, { type Resource } from 'i18next';
import { initReactI18next } from 'react-i18next';

// Translatable text (see docs/FRONTEND_PLAN.md §3 "i18n readiness").
//
// Every user-facing string lives in a per-namespace string table, owned by
// the code that uses it (shared/i18n/common.en.ts, features/*/strings.en.ts),
// and is looked up by key: `t('collections:detail.scanBarcode')`. The tables
// are registered in app/i18n/resources.ts, which also types every key, so a
// wrong key is a compile error. Adding a language = adding `de` tables next to
// the `en` ones and listing it in SUPPORTED_LANGUAGES; no screen changes.
//
// In components use `useTranslation(namespace)` from react-i18next; elsewhere
// (validation messages, error text built outside React) use `i18n.t`.

export const SUPPORTED_LANGUAGES = ['en'] as const;
export const FALLBACK_LANGUAGE = 'en';

/**
 * The device's locale (e.g. "de-AT"), via Hermes' Intl — no native module
 * needed. Read once at startup: the app picks up a system language change on
 * its next launch. Number/date formatting uses the full locale even when the
 * text falls back to English, so a German user still sees "85,00 $".
 */
export const deviceLocale: string = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale || 'en-US';
  } catch {
    return 'en-US';
  }
})();

export function initI18n(resources: Resource) {
  if (i18next.isInitialized) return i18next;
  void i18next.use(initReactI18next).init({
    resources,
    lng: deviceLocale.split('-')[0],
    fallbackLng: FALLBACK_LANGUAGE,
    supportedLngs: [...SUPPORTED_LANGUAGES],
    nonExplicitSupportedLngs: true,
    defaultNS: 'common',
    // React already escapes rendered strings.
    interpolation: { escapeValue: false },
    // Resources are bundled, so initialise synchronously — the first render
    // already has real text.
    initAsync: false,
  });
  return i18next;
}

export const i18n = i18next;
