import 'i18next';
import type { resources } from './resources';

// Types every `t()` call against the English tables: unknown keys, missing
// namespaces and missing interpolation values are compile errors.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: (typeof resources)['en'];
  }
}
