import { initI18n } from '@shared/i18n';
import { resources } from './resources';

// Imported first thing by App.tsx (and by the Jest setup), so strings are
// available before any screen renders.
export const i18n = initI18n(resources);
