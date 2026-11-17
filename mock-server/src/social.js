/* eslint-env node */
// Phase B social layer: profiles, follows, posts, comments, reactions,
// notifications and push-device registration. Contract: openapi.yaml.
// Blocking (Phase C) filters most of what's here — see blocking.js.

const express = require('express');
const { nanoid } = require('nanoid');
const {
  users,
  collections,
  items,
  blobs,
  uploadTickets,
  follows,
  posts,
  comments,
  reactions,
  notifications,
  devices,
  groups,
  groupMembers,
} = require('./data/store');
const { requireAuth } = require('./auth');
const { hasBlocked, isBlockedBetween } = require('./blocking');
const { completedTradesOf, ratingFor, serializeRating, reputationOf } = require('./reputation');
const { notFound, badRequest, blobUrl, simulateModeration, resolveClientId, paginate, newestFirst } = require('./http');
const { sendPush } = require('./push');

const REACTION_TYPES = ['like', 'love', 'fire', 'wow'];
const MAX_DISPLAY_NAME = 50;
const MAX_BIO = 300;
const MAX_POST_TEXT = 2000;
const MAX_COMMENT_TEXT = 1000;
const PREVIEW_LENGTH = 100;
const UPLOAD_URL_TTL_MS = 15 * 60 * 1000;

const now = () => new Date().toISOString();
const conflict = (res, code, message) => res.status(409).json({ error: { code, message, details: null } });
const isGroupMember = (groupId, userId) => groupMembers.some(m => m.groupId === groupId && m.userId === userId);
const excerpt = text => (text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH - 1)}…` : text);

// ---- serializers ----

// Avatars (like every user photo) are visible to their owner right away, to
// everyone else only once moderation approves them.
function avatarUrlFor(user, req, viewerId) {
  if (!user.avatar) return null;
  if (user.id !== viewerId && user.avatar.moderationStatus !== 'approved') return null;
  return blobUrl(req, user.avatar.key);
}

// The signed-in user's own account (User schema). Also used by the auth
// routes, where req.userId isn't set yet.
function serializeMe(user, req) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: avatarUrlFor(user, req, user.id),
    bio: user.bio,
    trustScore: user.trustScore,
    createdAt: user.createdAt,
  };
}

function userSummary(user, req) {
  return { id: user.id, displayName: user.displayName, avatarUrl: avatarUrlFor(user, req, req.userId) };
}

const isFollowing = (followerId, followeeId) => follows.some(f => f.followerId === followerId && f.followeeId === followeeId);

function userListEntry(user, req) {
  return { ...userSummary(user, req), isFollowing: isFollowing(req.userId, user.id) };
}

function serializeProfile(user, req) {
  return {
    ...userSummary(user, req),
    bio: user.bio,
    followerCount: follows.filter(f => f.followeeId === user.id).length,
    followingCount: follows.filter(f => f.followerId === user.id).length,
    postCount: [...posts.values()].filter(p => p.authorId === user.id).length,
    isFollowing: isFollowing(req.userId, user.id),
    isMe: user.id === req.userId,
    isBlocked: hasBlocked(req.userId, user.id),
    ...reputationOf(user.id),
    createdAt: user.createdAt,
  };
}

// Posts may only link the author's own items in public collections; if that
// stops being true later (item deleted, collection made private), the link
// just disappears from the post.
function linkableItem(itemId, authorId) {
  const item = itemId ? items.get(itemId) : null;
  const collection = item && collections.get(item.collectionId);
  return collection && collection.userId === authorId && collection.visibility === 'public' ? item : null;
}

function serializeReactions(postId, req) {
  const reactionCounts = Object.fromEntries(REACTION_TYPES.map(t => [t, 0]));
  let myReaction = null;
  for (const r of reactions.values()) {
    if (r.postId !== postId) continue;
    reactionCounts[r.type] += 1;
    if (r.userId === req.userId) myReaction = r.type;
  }
  return { reactionCounts, myReaction };
}

function serializePost(post, req) {
  const showPhoto = post.photo && (post.authorId === req.userId || post.photo.moderationStatus === 'approved');
  const item = linkableItem(post.itemId, post.authorId);
  const itemPhoto = item?.photos.find(p => p.moderationStatus === 'approved');
  return {
    id: post.id,
    author: userSummary(users.get(post.authorId), req),
    text: post.text,
    photo: showPhoto ? { url: blobUrl(req, post.photo.key), moderationStatus: post.photo.moderationStatus } : null,
    item: item
      ? {
          id: item.id,
          collectionId: item.collectionId,
          title: item.title,
          conditionGrade: item.conditionGrade,
          photoUrl: itemPhoto ? blobUrl(req, itemPhoto.key) : null,
        }
      : null,
    ...serializeReactions(post.id, req),
    commentCount: [...comments.values()].filter(c => c.postId === post.id).length,
    group: post.groupId && groups.has(post.groupId) ? { id: post.groupId, name: groups.get(post.groupId).name } : null,
    createdAt: post.createdAt,
  };
}

function serializeComment(comment, req) {
  const { authorId, ...rest } = comment;
  return { ...rest, author: userSummary(users.get(authorId), req) };
}

function serializeNotification(n, req) {
  const { userId, actorId, commentId, ...rest } = n;
  return { ...rest, actor: userSummary(users.get(actorId), req) };
}

// An entry of reputation.completedTradesOf(), from `userId`'s side.
function serializeHistoryEntry(entry, userId, req) {
  const historyItem = i => ({ title: i.title, photoUrl: i.photoKey && blobs.has(i.photoKey) ? blobUrl(req, i.photoKey) : null });
  return {
    id: entry.id,
    partner: userSummary(users.get(entry.partnerId), req),
    gave: entry.gave.map(historyItem),
    received: entry.received.map(historyItem),
    rating: serializeRating(ratingFor(entry.id, entry.partnerId)),
    completedAt: entry.completedAt,
  };
}

// ---- notifications ----

const REACTION_EMOJI = { like: '👍', love: '❤️', fire: '🔥', wow: '😮' };

// Push text is English here; the real backend should localize it for the
// recipient. The in-app list doesn't use it — the app builds that text itself.
function pushText(n, actor) {
  const name = actor.displayName;
  switch (n.type) {
    case 'post_reaction':
      return { title: name, body: `reacted ${REACTION_EMOJI[n.reaction]} to your post` };
    case 'post_comment':
      return { title: `${name} commented on your post`, body: n.preview ?? '' };
    case 'new_follower':
      return { title: name, body: 'started following you' };
    case 'trade_offer_received':
      return { title: `${name} sent you a trade offer`, body: n.preview ?? 'Tap to review it' };
    case 'trade_countered':
      return { title: `${name} countered your trade offer`, body: n.preview ?? 'Tap to see what changed' };
    case 'trade_accepted':
      return { title: `${name} accepted your trade offer`, body: 'Confirm when you receive their items' };
    case 'trade_declined':
      return { title: name, body: 'declined your trade offer' };
    case 'trade_withdrawn':
      return { title: name, body: 'withdrew their trade offer' };
    case 'trade_expired':
      return { title: `Your trade offer with ${name} expired`, body: 'Tap to see why' };
    case 'trade_confirmed':
      return { title: `${name} received your items`, body: 'Confirm when you receive theirs' };
    case 'trade_completed':
      return { title: `Your trade with ${name} is complete`, body: 'Tap to rate the trade' };
    case 'trade_cancelled':
      return { title: `${name} cancelled your trade`, body: n.preview ?? '' };
    case 'trade_rated':
      return { title: `${name} rated your trade ${'★'.repeat(n.rating)}`, body: n.preview ?? '' };
    case 'match_found':
      return { title: `${name} has something you want`, body: n.preview ?? '' };
    case 'badge_earned':
      return { title: 'New badge!', body: `You earned “${n.preview}”` };
    case 'event_created':
      return { title: `${name} planned an event`, body: n.preview ?? '' };
    case 'event_reminder':
      return { title: 'Coming up soon', body: n.preview ?? '' };
  }
}

const SELF_NOTIFICATION_TYPES = ['badge_earned', 'event_reminder'];

// `at` backdates (seeding); `silent` skips the push (seeding).
function notify(userId, fields, { at, silent } = {}) {
  // Never for your own actions — except badges (the "actor" is you) and
  // reminders for events you created.
  if (userId === fields.actorId && !SELF_NOTIFICATION_TYPES.includes(fields.type)) return null;
  const n = {
    id: `notif_${nanoid(8)}`,
    userId,
    postId: null,
    commentId: null,
    tradeId: null,
    reaction: null,
    rating: null,
    badgeId: null,
    groupId: null,
    eventId: null,
    preview: null,
    readAt: null,
    createdAt: at ?? now(),
    ...fields,
  };
  notifications.set(n.id, n);
  if (!silent) {
    sendPush(userId, { ...pushText(n, users.get(n.actorId)), data: { link: n.link, notificationId: n.id } });
  }
  return n;
}

// Undoing an action (unreact, unfollow, deleting a comment) takes its notification back.
function withdrawNotifications(match) {
  for (const n of [...notifications.values()]) {
    if (match(n)) notifications.delete(n.id);
  }
}

// ---- actions (shared by the routes, the seed data and /dev/simulate) ----

function follow(followerId, followeeId, opts = {}) {
  if (isFollowing(followerId, followeeId)) return null;
  follows.push({ followerId, followeeId, createdAt: opts.at ?? now() });
  return notify(followeeId, { type: 'new_follower', actorId: followerId, link: `hoardr://users/${followerId}` }, opts);
}

function unfollow(followerId, followeeId) {
  const index = follows.findIndex(f => f.followerId === followerId && f.followeeId === followeeId);
  if (index !== -1) follows.splice(index, 1);
  withdrawNotifications(n => n.type === 'new_follower' && n.actorId === followerId && n.userId === followeeId);
}

const isReactionBy = (userId, post) => n => n.type === 'post_reaction' && n.actorId === userId && n.postId === post.id;

function react(userId, post, type, opts = {}) {
  const key = `${post.id}|${userId}`;
  const existing = reactions.get(key);
  reactions.set(key, { postId: post.id, userId, type, createdAt: opts.at ?? now() });
  if (existing) {
    // Changing your reaction updates the notification rather than sending another.
    [...notifications.values()].filter(isReactionBy(userId, post)).forEach(n => {
      n.reaction = type;
    });
    return null;
  }
  return notify(
    post.authorId,
    {
      type: 'post_reaction',
      actorId: userId,
      postId: post.id,
      reaction: type,
      preview: post.text ? excerpt(post.text) : null,
      link: `hoardr://posts/${post.id}`,
    },
    opts,
  );
}

function unreact(userId, post) {
  reactions.delete(`${post.id}|${userId}`);
  withdrawNotifications(isReactionBy(userId, post));
}

function addComment(authorId, post, text, { id, ...opts } = {}) {
  const comment = { id: id ?? `comment_${nanoid(8)}`, postId: post.id, authorId, text, createdAt: opts.at ?? now() };
  comments.set(comment.id, comment);
  notify(
    post.authorId,
    {
      type: 'post_comment',
      actorId: authorId,
      postId: post.id,
      commentId: comment.id,
      preview: excerpt(text),
      link: `hoardr://posts/${post.id}`,
    },
    opts,
  );
  return comment;
}

function deleteComment(comment) {
  comments.delete(comment.id);
  withdrawNotifications(n => n.commentId === comment.id);
}

function createPost(authorId, { id, text = '', photoKey = null, itemId = null, groupId = null, at } = {}) {
  const post = {
    id: id ?? `post_${nanoid(8)}`,
    authorId,
    text,
    photo: photoKey ? { key: photoKey, moderationStatus: 'pending' } : null,
    itemId,
    groupId,
    createdAt: at ?? now(),
  };
  posts.set(post.id, post);
  if (post.photo) simulateModeration(post.photo);
  return post;
}

function deletePost(post) {
  [...comments.values()].filter(c => c.postId === post.id).forEach(c => comments.delete(c.id));
  [...reactions.entries()].filter(([, r]) => r.postId === post.id).forEach(([key]) => reactions.delete(key));
  withdrawNotifications(n => n.postId === post.id);
  if (post.photo) blobs.delete(post.photo.key);
  posts.delete(post.id);
}

// ---- upload tickets (avatar / post photos; same flow as item photos) ----

function createUploadTicket(req, res, kind, prefix) {
  if ((req.body || {}).contentType !== 'image/jpeg') {
    badRequest(res, 'contentType must be image/jpeg');
    return;
  }
  const photoKey = `${prefix}/${req.userId}/${nanoid(12)}.jpg`;
  const signature = nanoid(24);
  const expiresAt = new Date(Date.now() + UPLOAD_URL_TTL_MS);
  uploadTickets.set(photoKey, { kind, userId: req.userId, signature, expiresAt });
  res.status(201).json({
    uploadUrl: `${blobUrl(req, photoKey)}?signature=${signature}`,
    photoKey,
    expiresAt: expiresAt.toISOString(),
  });
}

// True if `photoKey` is this user's upload of `kind` and the bytes arrived.
function isUploaded(req, kind, photoKey) {
  const ticket = typeof photoKey === 'string' ? uploadTickets.get(photoKey) : null;
  return Boolean(ticket && ticket.kind === kind && ticket.userId === req.userId && blobs.has(photoKey));
}

// ---- route helpers ----

// Someone who blocked you doesn't exist for you (404), and neither do their posts.
function findUser(req, res) {
  const user = users.get(req.params.userId);
  if (!user || hasBlocked(user.id, req.userId)) {
    notFound(res, 'User');
    return null;
  }
  return user;
}

function findPost(req, res) {
  const post = posts.get(req.params.postId);
  if (!post || hasBlocked(post.authorId, req.userId)) {
    notFound(res, 'Post');
    return null;
  }
  return post;
}

const notBlockedWith = req => userId => !isBlockedBetween(req.userId, userId);

function sendPage(req, res, list, serialize) {
  const page = paginate(req, res, list);
  if (page) res.json({ data: page.data.map(x => serialize(x, req)), nextCursor: page.nextCursor });
}

// `deps.serializeCollection` comes from server.js (collections live there).
function registerSocialRoutes(router, { serializeCollection }) {
  // ---- me ----

  router.get('/me', requireAuth, (req, res) => {
    res.json(serializeMe(users.get(req.userId), req));
  });

  router.patch('/me', requireAuth, (req, res) => {
    const user = users.get(req.userId);
    const body = req.body || {};
    const errors = {};
    let displayName = user.displayName;
    let bio = user.bio;
    if ('displayName' in body) {
      displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
      if (displayName.length === 0 || displayName.length > MAX_DISPLAY_NAME) errors.displayName = `1-${MAX_DISPLAY_NAME} characters`;
    }
    if ('bio' in body) {
      if (body.bio === null) bio = null;
      else if (typeof body.bio !== 'string') errors.bio = 'string or null';
      else {
        bio = body.bio.trim() || null;
        if (bio && bio.length > MAX_BIO) errors.bio = `at most ${MAX_BIO} characters`;
      }
    }
    if (Object.keys(errors).length) return badRequest(res, 'Profile is invalid', errors);
    Object.assign(user, { displayName, bio });
    res.json(serializeMe(user, req));
  });

  router.post('/me/avatar/upload-url', requireAuth, (req, res) => createUploadTicket(req, res, 'avatar', 'avatars'));

  router.put('/me/avatar', requireAuth, (req, res) => {
    const { photoKey } = req.body || {};
    if (!isUploaded(req, 'avatar', photoKey)) return badRequest(res, 'Nothing has been uploaded under this photoKey');
    uploadTickets.delete(photoKey);
    const user = users.get(req.userId);
    if (user.avatar) blobs.delete(user.avatar.key);
    user.avatar = { key: photoKey, moderationStatus: 'pending' };
    simulateModeration(user.avatar);
    res.json(serializeMe(user, req));
  });

  router.delete('/me/avatar', requireAuth, (req, res) => {
    const user = users.get(req.userId);
    if (user.avatar) blobs.delete(user.avatar.key);
    user.avatar = null;
    res.json(serializeMe(user, req));
  });

  // ---- users ----

  router.get('/users', requireAuth, (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    if (!q) return badRequest(res, 'q is required', { q: 'required' });
    const matches = [...users.values()]
      .filter(u => u.id !== req.userId && u.displayName.toLowerCase().includes(q) && notBlockedWith(req)(u.id))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
    sendPage(req, res, matches, userListEntry);
  });

  router.get('/users/:userId', requireAuth, (req, res) => {
    const user = findUser(req, res);
    if (user) res.json(serializeProfile(user, req));
  });

  router.get('/users/:userId/collections', requireAuth, (req, res) => {
    const user = findUser(req, res);
    if (!user) return;
    const visible = [...collections.values()]
      .filter(c => c.userId === user.id && c.visibility === 'public')
      .sort(newestFirst)
      .map(c => serializeCollection(c, req));
    res.json({ data: visible });
  });

  router.get('/users/:userId/posts', requireAuth, (req, res) => {
    const user = findUser(req, res);
    if (!user) return;
    sendPage(req, res, [...posts.values()].filter(p => p.authorId === user.id).sort(newestFirst), serializePost);
  });

  router.get('/users/:userId/trades', requireAuth, (req, res) => {
    const user = findUser(req, res);
    if (!user) return;
    sendPage(req, res, completedTradesOf(user.id), (entry, r) => serializeHistoryEntry(entry, user.id, r));
  });

  router.put('/users/:userId/follow', requireAuth, (req, res) => {
    const user = findUser(req, res);
    if (!user) return;
    if (user.id === req.userId) return badRequest(res, "You can't follow yourself");
    if (isBlockedBetween(req.userId, user.id)) {
      return res.status(409).json({ error: { code: 'blocked', message: "You can't follow someone you've blocked" } });
    }
    follow(req.userId, user.id);
    res.json(serializeProfile(user, req));
  });

  router.delete('/users/:userId/follow', requireAuth, (req, res) => {
    const user = findUser(req, res);
    if (!user) return;
    unfollow(req.userId, user.id);
    res.json(serializeProfile(user, req));
  });

  const followList = (side, other) => (req, res) => {
    const user = findUser(req, res);
    if (!user) return;
    const list = follows
      .filter(f => f[side] === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(f => users.get(f[other]))
      .filter(u => notBlockedWith(req)(u.id));
    sendPage(req, res, list, userListEntry);
  };
  router.get('/users/:userId/followers', requireAuth, followList('followeeId', 'followerId'));
  router.get('/users/:userId/following', requireAuth, followList('followerId', 'followeeId'));

  // ---- feed & posts ----

  router.get('/feed', requireAuth, (req, res) => {
    const scope = req.query.scope ?? 'following';
    if (!['following', 'everyone'].includes(scope)) return badRequest(res, 'scope must be following | everyone', { scope: 'invalid' });
    // Group posts live in their group, not in the feeds.
    let list = [...posts.values()].filter(p => !p.groupId && notBlockedWith(req)(p.authorId));
    if (scope === 'following') {
      const authors = new Set([req.userId, ...follows.filter(f => f.followerId === req.userId).map(f => f.followeeId)]);
      list = list.filter(p => authors.has(p.authorId));
    }
    sendPage(req, res, list.sort(newestFirst), serializePost);
  });

  router.post('/posts/photos/upload-url', requireAuth, (req, res) => createUploadTicket(req, res, 'post', 'posts'));

  router.post('/posts', requireAuth, (req, res) => {
    const resolved = resolveClientId(req, res, id => posts.get(id), p => p.authorId === req.userId);
    if (!resolved) return;
    if (resolved.replay) return res.json(serializePost(resolved.replay, req));
    const body = req.body || {};
    const errors = {};
    if ('text' in body && typeof body.text !== 'string') errors.text = 'string';
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (text.length > MAX_POST_TEXT) errors.text = `at most ${MAX_POST_TEXT} characters`;
    const photoKey = body.photoKey ?? null;
    if (photoKey !== null && !isUploaded(req, 'post', photoKey)) errors.photoKey = 'nothing uploaded under this photoKey';
    const itemId = body.itemId ?? null;
    if (itemId !== null && !linkableItem(itemId, req.userId)) errors.itemId = 'must be one of your items in a public collection';
    if (!text && photoKey === null) errors.text = 'a post needs text or a photo';
    const groupId = body.groupId ?? null;
    if (groupId !== null && typeof groupId !== 'string') errors.groupId = 'string or null';
    if (Object.keys(errors).length) return badRequest(res, 'Post is invalid', errors);
    if (groupId !== null) {
      if (!groups.has(groupId)) return notFound(res, 'Group');
      if (!isGroupMember(groupId, req.userId)) return conflict(res, 'not_a_member', 'Join the group to post in it');
    }
    if (photoKey) uploadTickets.delete(photoKey);
    const post = createPost(req.userId, { id: resolved.id, text, photoKey, itemId, groupId });
    res.status(201).json(serializePost(post, req));
  });

  router.get('/posts/:postId', requireAuth, (req, res) => {
    const post = findPost(req, res);
    if (post) res.json(serializePost(post, req));
  });

  router.delete('/posts/:postId', requireAuth, (req, res) => {
    const post = posts.get(req.params.postId);
    if (!post || post.authorId !== req.userId) return notFound(res, 'Post');
    deletePost(post);
    res.status(204).send();
  });

  router.put('/posts/:postId/reaction', requireAuth, (req, res) => {
    const post = findPost(req, res);
    if (!post) return;
    const type = req.body?.type;
    if (!REACTION_TYPES.includes(type)) return badRequest(res, `type must be one of ${REACTION_TYPES.join(', ')}`, { type: 'invalid' });
    react(req.userId, post, type);
    res.json(serializeReactions(post.id, req));
  });

  router.delete('/posts/:postId/reaction', requireAuth, (req, res) => {
    const post = findPost(req, res);
    if (!post) return;
    unreact(req.userId, post);
    res.json(serializeReactions(post.id, req));
  });

  // ---- comments ----

  router.get('/posts/:postId/comments', requireAuth, (req, res) => {
    const post = findPost(req, res);
    if (!post) return;
    const list = [...comments.values()]
      .filter(c => c.postId === post.id && notBlockedWith(req)(c.authorId))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    sendPage(req, res, list, serializeComment);
  });

  router.post('/posts/:postId/comments', requireAuth, (req, res) => {
    const post = findPost(req, res);
    if (!post) return;
    const resolved = resolveClientId(req, res, id => comments.get(id), c => c.authorId === req.userId && c.postId === post.id);
    if (!resolved) return;
    if (resolved.replay) return res.json(serializeComment(resolved.replay, req));
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (text.length === 0 || text.length > MAX_COMMENT_TEXT) {
      return badRequest(res, `Comment must be 1-${MAX_COMMENT_TEXT} characters`, { text: 'invalid' });
    }
    res.status(201).json(serializeComment(addComment(req.userId, post, text, { id: resolved.id }), req));
  });

  router.delete('/comments/:commentId', requireAuth, (req, res) => {
    const comment = comments.get(req.params.commentId);
    const post = comment && posts.get(comment.postId);
    // The comment's author, or the post's author (moderating their own thread).
    if (!comment || (comment.authorId !== req.userId && post?.authorId !== req.userId)) return notFound(res, 'Comment');
    deleteComment(comment);
    res.status(204).send();
  });

  // ---- notifications ----

  const mine = req => [...notifications.values()].filter(n => n.userId === req.userId && notBlockedWith(req)(n.actorId));
  const unreadCount = req => ({ count: mine(req).filter(n => !n.readAt).length });

  router.get('/notifications', requireAuth, (req, res) => {
    sendPage(req, res, mine(req).sort(newestFirst), serializeNotification);
  });

  router.get('/notifications/unread-count', requireAuth, (req, res) => {
    res.json(unreadCount(req));
  });

  router.post('/notifications/read', requireAuth, (req, res) => {
    const ids = req.body?.ids;
    if (ids !== undefined && !(Array.isArray(ids) && ids.every(id => typeof id === 'string'))) {
      return badRequest(res, 'ids must be an array of strings', { ids: 'invalid' });
    }
    const wanted = ids ? new Set(ids) : null;
    const at = now();
    mine(req)
      .filter(n => !n.readAt && (!wanted || wanted.has(n.id)))
      .forEach(n => {
        n.readAt = at;
      });
    res.json(unreadCount(req));
  });

  // ---- push devices ----

  router.post('/devices', requireAuth, (req, res) => {
    const { token, platform } = req.body || {};
    if (typeof token !== 'string' || token.length === 0) return badRequest(res, 'token is required', { token: 'required' });
    if (!['android', 'ios'].includes(platform)) return badRequest(res, 'platform must be android | ios', { platform: 'invalid' });
    // A token belongs to one device; if another account used it, it moves here.
    devices.set(token, { userId: req.userId, platform, createdAt: now() });
    res.status(204).send();
  });

  router.delete('/devices/:token', requireAuth, (req, res) => {
    if (devices.get(req.params.token)?.userId === req.userId) devices.delete(req.params.token);
    res.status(204).send();
  });
}

// ---- dev-only helpers (NOT part of the API contract) ----
// Lets one person test notifications/push without a second device: a seeded
// user reacts to / comments on your latest post, or follows you.
//   curl -X POST localhost:4000/dev/simulate -H "Content-Type: application/json" -d "{\"action\":\"comment\"}"
// Body: { action: 'react' | 'comment' | 'follow', target?: email (default the
// demo user), actor?: email (default a random other user), postId?, reaction?, text? }
// Other modules add actions (trading: trade_* and match) via `extraActions`:
// { [action]: ({ targetUser, actorUser, body }) => [status, json] }, where
// actorUser is only set when the request names one.

const SAMPLE_COMMENTS = ['Great find! 🔥', 'How much did you pay for it?', 'Would you trade this?', 'Nice condition on that one.'];
const pick = list => list[Math.floor(Math.random() * list.length)];

function devRouter(extraActions = {}) {
  const dev = express.Router();
  dev.use(express.json());
  dev.post('/simulate', (req, res) => {
    const { action, target = 'demo@hoardr.app', actor, postId, reaction, text } = req.body || {};
    const byEmail = email => [...users.values()].find(u => u.email === email);
    const targetUser = byEmail(target);
    if (!targetUser) return res.status(404).json({ error: `No user ${target}` });
    if (extraActions[action]) {
      const named = actor ? byEmail(actor) : undefined;
      if (actor && (!named || named.id === targetUser.id)) return res.status(400).json({ error: 'actor must be another existing user' });
      const [status, json] = extraActions[action]({ targetUser, actorUser: named, body: req.body });
      return res.status(status).json(json);
    }
    const actorUser = actor ? byEmail(actor) : pick([...users.values()].filter(u => u.id !== targetUser.id && u.password));
    if (!actorUser || actorUser.id === targetUser.id) return res.status(400).json({ error: 'actor must be another existing user' });

    let notification;
    if (action === 'follow') {
      unfollow(actorUser.id, targetUser.id); // so it notifies every time
      notification = follow(actorUser.id, targetUser.id);
    } else if (action === 'react' || action === 'comment') {
      const post = postId
        ? posts.get(postId)
        : [...posts.values()].filter(p => p.authorId === targetUser.id).sort(newestFirst)[0];
      if (!post || post.authorId !== targetUser.id) return res.status(404).json({ error: `${target} has no such post` });
      if (action === 'react') {
        unreact(actorUser.id, post);
        notification = react(actorUser.id, post, REACTION_TYPES.includes(reaction) ? reaction : pick(REACTION_TYPES));
      } else {
        const comment = addComment(actorUser.id, post, text || pick(SAMPLE_COMMENTS));
        notification = [...notifications.values()].find(n => n.commentId === comment.id);
      }
    } else {
      return res.status(400).json({ error: `action must be one of: react, comment, follow, ${Object.keys(extraActions).join(', ')}` });
    }
    res.json({ ok: true, actor: actorUser.displayName, notificationId: notification?.id ?? null });
  });
  return dev;
}

module.exports = {
  registerSocialRoutes,
  serializePost,
  userListEntry,
  sendPage,
  notBlockedWith,
  isGroupMember,
  deletePost,
  devRouter,
  serializeMe,
  serializeProfile,
  userSummary,
  notify,
  excerpt,
  pick,
  follow,
  unfollow,
  react,
  addComment,
  createPost,
};
