// App shell: tab labels and the placeholder screens of not-yet-built tabs.

export const appEn = {
  tabs: {
    feed: 'Feed',
    discover: 'Discover',
    collections: 'Collections',
    trades: 'Trades',
    profile: 'Profile',
  },
  placeholders: {
    feed: 'Posts from collectors you follow will show up here (Phase B).',
    discover: 'Suggested trade matches will show up here (Phase C).',
    trades: 'Your trade proposals and history will show up here (Phase C).',
  },
} as const;
