// Notifications: the inbox, the bell, and how each kind is worded.

export const notificationsEn = {
  title: 'Notifications',
  bell_zero: 'Notifications',
  bell_one: 'Notifications, {{count}} unread',
  bell_other: 'Notifications, {{count}} unread',
  markAllRead: 'Mark all read',
  loading: 'Loading notifications',
  emptyTitle: 'Nothing yet',
  emptyMessage:
    'Follows, reactions and comments on your posts, trade offers and their answers, new matches for your wishlist, badges and group events show up here.',
  unread: 'Unread',
  // {{name}} is the person who did it.
  postReaction: '{{name}} reacted {{emoji}} to your post',
  postComment: '{{name}} commented on your post',
  newFollower: '{{name}} started following you',
  tradeOfferReceived: '{{name}} sent you a trade offer',
  tradeCountered: '{{name}} countered your trade offer',
  tradeAccepted: '{{name}} accepted your trade offer — confirm when their items arrive',
  tradeDeclined: '{{name}} declined your trade offer',
  tradeWithdrawn: '{{name}} withdrew their trade offer',
  tradeExpired: 'Your trade offer with {{name}} expired',
  tradeConfirmed: '{{name}} received your items — confirm when theirs arrive',
  tradeCompleted: 'Your trade with {{name}} is complete — rate how it went',
  tradeCancelled: '{{name}} cancelled your trade',
  tradeRated: '{{name}} rated your trade {{score}} out of 5',
  matchFound: '{{name}} has something on your wishlist up for trade',
  badgeEarned: 'You earned a badge: {{badge}}',
  eventCreated: '{{name}} planned an event in one of your groups',
  eventReminder: 'Coming up within a day — you’re going',
  // A kind this version of the app doesn't know yet: still shown, still opens.
  other: 'New activity from {{name}}',
  quote: '“{{text}}”',
} as const;
