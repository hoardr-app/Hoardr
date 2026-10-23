// Feed: the feed tab, post cards, a post with its comments.

export const feedEn = {
  title: 'Feed',
  scope: {
    label: 'Show posts from',
    following: 'Following',
    everyone: 'Everyone',
  },
  findCollectors: 'Find collectors',
  empty: {
    followingTitle: 'Your feed is quiet',
    followingMessage: 'Follow collectors to see their finds here — or look at what everyone is posting.',
    followingAction: 'See everyone’s posts',
    everyoneTitle: 'No posts yet',
    everyoneMessage: 'Be the first to share a find.',
  },
  loading: 'Loading posts',
  post: {
    a11y: 'Post by {{name}}, {{time}}',
    openAuthor: 'Open {{name}}’s profile',
    photo: 'Photo by {{name}}',
    photoPending: 'Pending review — only you can see this photo for now.',
    linkedItem: 'About {{title}}. Open item',
    reactionCount: '{{emoji}} {{count}}',
    reactionsA11y_one: '{{count}} reaction',
    reactionsA11y_other: '{{count}} reactions',
    comments_one: '{{count}} comment',
    comments_other: '{{count}} comments',
    openComments: 'Comments',
  },
  reactions: {
    like: 'Like',
    love: 'Love',
    fire: 'Fire',
    wow: 'Wow',
  },
  detail: {
    title: 'Post',
    notFound: 'This post was deleted.',
    comments: 'Comments',
    noComments: 'No comments yet.',
    commentA11y: '{{name}}, {{time}}: {{text}}',
  },
  profile: {
    posts: 'Posts',
    noPosts: 'No posts yet.',
    showMore: 'Show more posts',
  },
} as const;
