// Notifications: the inbox, the bell, and how each kind is worded.

export const notificationsEn = {
  title: 'Notifications',
  bell_zero: 'Notifications',
  bell_one: 'Notifications, {{count}} unread',
  bell_other: 'Notifications, {{count}} unread',
  markAllRead: 'Mark all read',
  loading: 'Loading notifications',
  emptyTitle: 'Nothing yet',
  emptyMessage: 'When someone follows you, reacts to or comments on your posts, it shows up here.',
  unread: 'Unread',
  // {{name}} is the person who did it.
  postReaction: '{{name}} reacted {{emoji}} to your post',
  postComment: '{{name}} commented on your post',
  newFollower: '{{name}} started following you',
  quote: '“{{text}}”',
} as const;
