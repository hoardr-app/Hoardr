import { commonEn } from '@shared/i18n/common.en';
import { authEn } from '@features/auth/strings.en';
import { collectionsEn } from '@features/collection/strings/collections.en';
import { itemsEn } from '@features/collection/strings/items.en';
import { tagsEn } from '@features/collection/strings/tags.en';
import { profileEn } from '@features/profile/strings.en';
import { feedEn } from '@features/feed/strings.en';
import { notificationsEn } from '@features/notifications/strings.en';
import { tradesEn } from '@features/trades/strings.en';
import { wishlistEn } from '@features/wishlist/strings.en';
import { safetyEn } from '@features/safety/strings.en';
import { badgesEn } from '@features/badges/strings.en';
import { groupsEn } from '@features/groups/strings/groups.en';
import { eventsEn } from '@features/groups/strings/events.en';
import { appEn } from './app.en';

// Every string table, by language and namespace. The `en` tables are the
// source of truth for which keys exist (see ./i18next.d.ts); a new language
// adds e.g. `de: { common: commonDe, ... }` with the same shape.
export const resources = {
  en: {
    common: commonEn,
    app: appEn,
    auth: authEn,
    collections: collectionsEn,
    items: itemsEn,
    tags: tagsEn,
    profile: profileEn,
    feed: feedEn,
    notifications: notificationsEn,
    trades: tradesEn,
    wishlist: wishlistEn,
    safety: safetyEn,
    badges: badgesEn,
    groups: groupsEn,
    events: eventsEn,
  },
} as const;

export type Namespace = keyof (typeof resources)['en'];
