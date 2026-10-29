/* eslint-env node */
// Phase D: interest groups and their events. Contract: openapi.yaml
// ("Phase D: badges, groups, events, share links").
//
// As stored (data/store.js):
//   group:  { id, name, description, ownerId, createdAt }
//   member: { groupId, userId, joinedAt } — the owner is a member too
//   event:  { id, groupId, title, description, startsAt, endsAt, location, city, createdById, createdAt }
//   rsvp:   { eventId, userId, createdAt } — "going"; no row = not going
//
// Every group is public: anyone can read it and join. Posting and creating
// events needs membership. Group posts are ordinary posts with a groupId
// (social.js), kept out of the feeds.

const { nanoid } = require('nanoid');
const { users, posts, notifications, groups, groupMembers, events, rsvps, reminded } = require('./data/store');
const { requireAuth } = require('./auth');
const { notFound, badRequest, resolveClientId, paginate, newestFirst } = require('./http');
const {
  userSummary,
  userListEntry,
  serializePost,
  sendPage,
  notBlockedWith,
  isGroupMember,
  notify,
  excerpt,
  pick,
  createPost,
  deletePost,
} = require('./social');
const { isBlockedBetween } = require('./blocking');

const MAX_GROUP_NAME = 60;
const MIN_GROUP_NAME = 3;
const MAX_GROUP_DESCRIPTION = 500;
const MAX_EVENT_TITLE = 80;
const MIN_EVENT_TITLE = 3;
const MAX_EVENT_DESCRIPTION = 1000;
const MAX_LOCATION = 120;
const MAX_CITY = 60;
const REMINDER_WINDOW_MS = 24 * 60 * 60 * 1000;

const now = () => new Date().toISOString();
const conflict = (res, code, message) => res.status(409).json({ error: { code, message, details: null } });
const forbidden = (res, message) => res.status(403).json({ error: { code: 'forbidden', message, details: null } });

const membersOf = groupId => groupMembers.filter(m => m.groupId === groupId);
const eventEnd = event => event.endsAt ?? event.startsAt;
const hasEnded = event => eventEnd(event) <= now();
const goingTo = eventId => rsvps.filter(r => r.eventId === eventId);
const isGoing = (eventId, userId) => rsvps.some(r => r.eventId === eventId && r.userId === userId);
const eventLink = event => `hoardr://events/${event.id}`;

// ---- serializers ----

function serializeGroup(group, req) {
  const mine = groupMembers.find(m => m.groupId === group.id && m.userId === req.userId);
  return {
    id: group.id,
    name: group.name,
    description: group.description,
    owner: userSummary(users.get(group.ownerId), req),
    memberCount: membersOf(group.id).length,
    upcomingEventCount: [...events.values()].filter(e => e.groupId === group.id && !hasEnded(e)).length,
    myRole: mine ? (group.ownerId === req.userId ? 'owner' : 'member') : null,
    createdAt: group.createdAt,
  };
}

function canEditEvent(event, userId) {
  return event.createdById === userId || groups.get(event.groupId)?.ownerId === userId;
}

function serializeEvent(event, req) {
  const group = groups.get(event.groupId);
  return {
    id: event.id,
    group: { id: group.id, name: group.name },
    title: event.title,
    description: event.description,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    location: event.location,
    city: event.city,
    createdBy: userSummary(users.get(event.createdById), req),
    goingCount: goingTo(event.id).length,
    myRsvp: isGoing(event.id, req.userId) ? 'going' : null,
    canEdit: canEditEvent(event, req.userId),
    createdAt: event.createdAt,
  };
}

// ---- actions (shared by the routes, the seed data and /dev/simulate) ----

function createGroup(ownerId, { id, name, description = null, at } = {}) {
  const group = { id: id ?? `group_${nanoid(8)}`, name, description, ownerId, createdAt: at ?? now() };
  groups.set(group.id, group);
  groupMembers.push({ groupId: group.id, userId: ownerId, joinedAt: group.createdAt });
  return group;
}

function joinGroup(groupId, userId, { at } = {}) {
  if (!isGroupMember(groupId, userId)) groupMembers.push({ groupId, userId, joinedAt: at ?? now() });
}

function leaveGroup(groupId, userId) {
  const index = groupMembers.findIndex(m => m.groupId === groupId && m.userId === userId);
  if (index !== -1) groupMembers.splice(index, 1);
  // Your RSVPs in the group go with you.
  for (const event of [...events.values()].filter(e => e.groupId === groupId)) cancelRsvp(event.id, userId);
}

function deleteGroup(group) {
  [...posts.values()].filter(p => p.groupId === group.id).forEach(deletePost);
  [...events.values()].filter(e => e.groupId === group.id).forEach(deleteEvent);
  for (let i = groupMembers.length - 1; i >= 0; i--) {
    if (groupMembers[i].groupId === group.id) groupMembers.splice(i, 1);
  }
  groups.delete(group.id);
}

function rsvp(eventId, userId, { at } = {}) {
  if (!isGoing(eventId, userId)) rsvps.push({ eventId, userId, createdAt: at ?? now() });
}

function cancelRsvp(eventId, userId) {
  const index = rsvps.findIndex(r => r.eventId === eventId && r.userId === userId);
  if (index !== -1) rsvps.splice(index, 1);
}

// The creator is going; the other members hear about it (`opts` is notify()'s).
function createEvent(createdById, groupId, fields, { id, at, silent } = {}) {
  const event = {
    id: id ?? `event_${nanoid(8)}`,
    groupId,
    description: null,
    endsAt: null,
    ...fields,
    createdById,
    createdAt: at ?? now(),
  };
  events.set(event.id, event);
  rsvp(event.id, createdById, { at: event.createdAt });
  for (const member of membersOf(groupId)) {
    if (isBlockedBetween(member.userId, createdById)) continue;
    notify(
      member.userId,
      { type: 'event_created', actorId: createdById, groupId, eventId: event.id, preview: excerpt(event.title), link: eventLink(event) },
      { at, silent },
    );
  }
  return event;
}

function deleteEvent(event) {
  for (let i = rsvps.length - 1; i >= 0; i--) {
    if (rsvps[i].eventId === event.id) rsvps.splice(i, 1);
  }
  for (const n of [...notifications.values()]) {
    if (n.eventId === event.id) notifications.delete(n.id);
  }
  events.delete(event.id);
}

// "Starts within a day" reminders for everyone going, once each. The real
// backend would run this as a scheduled job; here it runs every minute.
function sendDueReminders({ silent } = {}) {
  const horizon = new Date(Date.now() + REMINDER_WINDOW_MS).toISOString();
  for (const event of events.values()) {
    if (event.startsAt <= now() || event.startsAt > horizon) continue;
    for (const r of goingTo(event.id)) {
      sendReminder(event, r.userId, { silent });
    }
  }
}

function sendReminder(event, userId, { silent } = {}) {
  const key = `${event.id}|${userId}`;
  if (reminded.has(key)) return null;
  reminded.add(key);
  return notify(
    userId,
    { type: 'event_reminder', actorId: event.createdById, groupId: event.groupId, eventId: event.id, preview: excerpt(event.title), link: eventLink(event) },
    { silent },
  );
}

// ---- validation ----

function trimmed(value) {
  return typeof value === 'string' ? value.trim() : value;
}

// Returns { name?, description? } from the body (only the fields present), or
// null after sending a 400/409.
function groupFields(req, res, { partial, exceptId }) {
  const body = req.body || {};
  const errors = {};
  const out = {};
  if (!partial || 'name' in body) {
    const name = trimmed(body.name);
    if (typeof name !== 'string' || name.length < MIN_GROUP_NAME || name.length > MAX_GROUP_NAME) {
      errors.name = `${MIN_GROUP_NAME}-${MAX_GROUP_NAME} characters`;
    } else out.name = name;
  }
  if ('description' in body) {
    const description = trimmed(body.description);
    if (description !== null && typeof description !== 'string') errors.description = 'string or null';
    else if (description && description.length > MAX_GROUP_DESCRIPTION) errors.description = `at most ${MAX_GROUP_DESCRIPTION} characters`;
    else out.description = description || null;
  }
  if (Object.keys(errors).length) {
    badRequest(res, 'Group is invalid', errors);
    return null;
  }
  if (out.name) {
    const taken = [...groups.values()].some(g => g.id !== exceptId && g.name.toLowerCase() === out.name.toLowerCase());
    if (taken) {
      conflict(res, 'name_taken', 'A group with this name already exists');
      return null;
    }
  }
  return out;
}

const isIsoDate = value => typeof value === 'string' && !Number.isNaN(Date.parse(value));

// Returns the event fields from the body, merged over `current` for a PATCH,
// or null after sending a 400.
function eventFields(req, res, current) {
  const body = req.body || {};
  const partial = Boolean(current);
  const errors = {};
  const out = {};
  const text = (field, { min = 1, max, nullable = false }) => {
    if (partial && !(field in body)) return;
    const value = trimmed(body[field]);
    if (nullable && (value === null || value === undefined || value === '')) {
      out[field] = null;
    } else if (typeof value !== 'string' || value.length < min || value.length > max) {
      errors[field] = nullable ? `string (at most ${max} characters) or null` : `${min}-${max} characters`;
    } else out[field] = value;
  };
  text('title', { min: MIN_EVENT_TITLE, max: MAX_EVENT_TITLE });
  text('description', { max: MAX_EVENT_DESCRIPTION, nullable: true });
  text('location', { max: MAX_LOCATION });
  text('city', { max: MAX_CITY });
  if (!partial || 'startsAt' in body) {
    if (!isIsoDate(body.startsAt)) errors.startsAt = 'date-time';
    else {
      out.startsAt = new Date(body.startsAt).toISOString();
      const unchanged = current && out.startsAt === current.startsAt;
      if (!unchanged && out.startsAt <= now()) errors.startsAt = 'must be in the future';
    }
  }
  if ('endsAt' in body) {
    if (body.endsAt === null) out.endsAt = null;
    else if (!isIsoDate(body.endsAt)) errors.endsAt = 'date-time or null';
    else out.endsAt = new Date(body.endsAt).toISOString();
  }
  const merged = { ...(current ?? { endsAt: null }), ...out };
  if (!errors.startsAt && !errors.endsAt && merged.endsAt && merged.endsAt <= merged.startsAt) {
    errors.endsAt = 'must be after startsAt';
  }
  if (Object.keys(errors).length) {
    badRequest(res, 'Event is invalid', errors);
    return null;
  }
  return out;
}

// ---- route helpers ----

function findGroup(req, res) {
  const group = groups.get(req.params.groupId);
  if (!group) {
    notFound(res, 'Group');
    return null;
  }
  return group;
}

function findEvent(req, res) {
  const event = events.get(req.params.eventId);
  if (!event || isBlockedBetween(event.createdById, req.userId)) {
    notFound(res, 'Event');
    return null;
  }
  return event;
}

const biggestFirst = (a, b) => membersOf(b.id).length - membersOf(a.id).length || a.name.localeCompare(b.name);
const soonestFirst = (a, b) => a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id);
const latestFirst = (a, b) => b.startsAt.localeCompare(a.startsAt) || a.id.localeCompare(b.id);

function registerGroupRoutes(router) {
  // ---- groups ----

  router.get('/groups', requireAuth, (req, res) => {
    const scope = req.query.scope ?? 'all';
    if (!['mine', 'suggested', 'all'].includes(scope)) return badRequest(res, 'scope must be mine | suggested | all', { scope: 'invalid' });
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    if (req.query.q !== undefined && q.length < 2) return badRequest(res, 'q must be at least 2 characters', { q: 'invalid' });
    let list = [...groups.values()].filter(g => !q || g.name.toLowerCase().includes(q));
    if (scope === 'mine') {
      const joinedAt = id => groupMembers.find(m => m.groupId === id && m.userId === req.userId)?.joinedAt;
      list = list.filter(g => joinedAt(g.id)).sort((a, b) => joinedAt(b.id).localeCompare(joinedAt(a.id)));
    } else {
      if (scope === 'suggested') list = list.filter(g => !isGroupMember(g.id, req.userId));
      list.sort(biggestFirst);
    }
    sendPage(req, res, list, serializeGroup);
  });

  router.post('/groups', requireAuth, (req, res) => {
    const resolved = resolveClientId(req, res, id => groups.get(id), g => g.ownerId === req.userId);
    if (!resolved) return;
    if (resolved.replay) return res.json(serializeGroup(resolved.replay, req));
    const fields = groupFields(req, res, { partial: false });
    if (!fields) return;
    res.status(201).json(serializeGroup(createGroup(req.userId, { id: resolved.id, ...fields }), req));
  });

  router.get('/groups/:groupId', requireAuth, (req, res) => {
    const group = findGroup(req, res);
    if (group) res.json(serializeGroup(group, req));
  });

  router.patch('/groups/:groupId', requireAuth, (req, res) => {
    const group = findGroup(req, res);
    if (!group) return;
    if (group.ownerId !== req.userId) return forbidden(res, 'Only the owner can edit the group');
    const fields = groupFields(req, res, { partial: true, exceptId: group.id });
    if (!fields) return;
    Object.assign(group, fields);
    res.json(serializeGroup(group, req));
  });

  router.delete('/groups/:groupId', requireAuth, (req, res) => {
    const group = findGroup(req, res);
    if (!group) return;
    if (group.ownerId !== req.userId) return forbidden(res, 'Only the owner can delete the group');
    deleteGroup(group);
    res.status(204).send();
  });

  router.put('/groups/:groupId/membership', requireAuth, (req, res) => {
    const group = findGroup(req, res);
    if (!group) return;
    joinGroup(group.id, req.userId);
    res.json(serializeGroup(group, req));
  });

  router.delete('/groups/:groupId/membership', requireAuth, (req, res) => {
    const group = findGroup(req, res);
    if (!group) return;
    if (group.ownerId === req.userId) return conflict(res, 'owner_cannot_leave', 'The owner can’t leave the group — delete it instead');
    leaveGroup(group.id, req.userId);
    res.json(serializeGroup(group, req));
  });

  router.get('/groups/:groupId/members', requireAuth, (req, res) => {
    const group = findGroup(req, res);
    if (!group) return;
    const list = membersOf(group.id)
      .filter(m => m.userId === req.userId || notBlockedWith(req)(m.userId))
      .sort((a, b) => (b.userId === group.ownerId) - (a.userId === group.ownerId) || b.joinedAt.localeCompare(a.joinedAt));
    sendPage(req, res, list, (m, r) => ({
      ...userListEntry(users.get(m.userId), r),
      role: m.userId === group.ownerId ? 'owner' : 'member',
      joinedAt: m.joinedAt,
    }));
  });

  router.get('/groups/:groupId/posts', requireAuth, (req, res) => {
    const group = findGroup(req, res);
    if (!group) return;
    const list = [...posts.values()].filter(p => p.groupId === group.id && notBlockedWith(req)(p.authorId)).sort(newestFirst);
    sendPage(req, res, list, serializePost);
  });

  // ---- events ----

  router.get('/groups/:groupId/events', requireAuth, (req, res) => {
    const group = findGroup(req, res);
    if (!group) return;
    const when = req.query.when ?? 'upcoming';
    if (!['upcoming', 'past'].includes(when)) return badRequest(res, 'when must be upcoming | past', { when: 'invalid' });
    const list = [...events.values()]
      .filter(e => e.groupId === group.id && notBlockedWith(req)(e.createdById) && hasEnded(e) === (when === 'past'))
      .sort(when === 'past' ? latestFirst : soonestFirst);
    sendPage(req, res, list, serializeEvent);
  });

  router.post('/groups/:groupId/events', requireAuth, (req, res) => {
    const group = findGroup(req, res);
    if (!group) return;
    const resolved = resolveClientId(req, res, id => events.get(id), e => e.createdById === req.userId);
    if (!resolved) return;
    if (resolved.replay) return res.json(serializeEvent(resolved.replay, req));
    if (!isGroupMember(group.id, req.userId)) return conflict(res, 'not_a_member', 'Join the group to plan events in it');
    const fields = eventFields(req, res, null);
    if (!fields) return;
    res.status(201).json(serializeEvent(createEvent(req.userId, group.id, fields, { id: resolved.id }), req));
  });

  router.get('/me/events', requireAuth, (req, res) => {
    const list = [...events.values()].filter(e => isGoing(e.id, req.userId) && !hasEnded(e)).sort(soonestFirst);
    sendPage(req, res, list, serializeEvent);
  });

  router.get('/events/:eventId', requireAuth, (req, res) => {
    const event = findEvent(req, res);
    if (event) res.json(serializeEvent(event, req));
  });

  router.patch('/events/:eventId', requireAuth, (req, res) => {
    const event = findEvent(req, res);
    if (!event) return;
    if (!canEditEvent(event, req.userId)) return forbidden(res, 'Only its creator or the group owner can edit this event');
    const fields = eventFields(req, res, event);
    if (!fields) return;
    Object.assign(event, fields);
    res.json(serializeEvent(event, req));
  });

  router.delete('/events/:eventId', requireAuth, (req, res) => {
    const event = findEvent(req, res);
    if (!event) return;
    if (!canEditEvent(event, req.userId)) return forbidden(res, 'Only its creator or the group owner can delete this event');
    deleteEvent(event);
    res.status(204).send();
  });

  router.put('/events/:eventId/rsvp', requireAuth, (req, res) => {
    const event = findEvent(req, res);
    if (!event) return;
    if (!isGroupMember(event.groupId, req.userId)) return conflict(res, 'not_a_member', 'Join the group to go to its events');
    if (hasEnded(event)) return conflict(res, 'event_ended', 'This event is over');
    rsvp(event.id, req.userId);
    res.json(serializeEvent(event, req));
  });

  router.delete('/events/:eventId/rsvp', requireAuth, (req, res) => {
    const event = findEvent(req, res);
    if (!event) return;
    cancelRsvp(event.id, req.userId);
    res.json(serializeEvent(event, req));
  });

  router.get('/events/:eventId/attendees', requireAuth, (req, res) => {
    const event = findEvent(req, res);
    if (!event) return;
    const list = goingTo(event.id)
      .filter(r => r.userId === req.userId || notBlockedWith(req)(r.userId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(r => users.get(r.userId));
    sendPage(req, res, list, userListEntry);
  });

  setInterval(sendDueReminders, 60 * 1000).unref();
}

// ---- dev-only /dev/simulate actions (NOT part of the API contract) ----
// See devRouter() in social.js. Each picks a group the target is in (or
// body.groupId) and a seeded member of it other than the target (or `actor`).

const SAMPLE_GROUP_POSTS = [
  'Anyone going to the next swap meet?',
  'Just picked up a sealed one at a flea market. 🎉',
  'What’s everyone hunting for this month?',
  'Reminder: post your latest finds here!',
];
const SAMPLE_EVENTS = [
  { title: 'Trade night', location: 'Back room, The Dice Tower café', city: 'Vienna' },
  { title: 'Flea market hunt', location: 'Naschmarkt, meet at the U4 exit', city: 'Vienna' },
  { title: 'Show & tell', location: 'Community centre, room 2', city: 'Graz' },
];

function devActions() {
  const failure = (status, error) => [status, { error }];

  function groupAndActor({ targetUser, actorUser, body }, { needTargetMember = true } = {}) {
    const candidates = body.groupId
      ? [groups.get(body.groupId)].filter(Boolean)
      : [...groups.values()].filter(g => !needTargetMember || isGroupMember(g.id, targetUser.id));
    for (const group of candidates) {
      const others = membersOf(group.id)
        .map(m => users.get(m.userId))
        .filter(u => u.id !== targetUser.id && !isBlockedBetween(u.id, targetUser.id));
      const actor = actorUser ? others.find(u => u.id === actorUser.id) : pick(others.length ? others : [undefined]);
      if (actor) return { group, actor };
    }
    return null;
  }

  return {
    group_post(ctx) {
      const found = groupAndActor(ctx);
      if (!found) return failure(404, 'No group with another member to post (pass groupId / actor)');
      const post = createPost(found.actor.id, { text: ctx.body.text || pick(SAMPLE_GROUP_POSTS), groupId: found.group.id });
      return [200, { ok: true, actor: found.actor.displayName, groupId: found.group.id, postId: post.id }];
    },

    event_create(ctx) {
      const found = groupAndActor(ctx);
      if (!found) return failure(404, 'No group with another member to plan an event (pass groupId / actor)');
      const sample = pick(SAMPLE_EVENTS);
      const startsAt = new Date(Date.now() + (3 + Math.floor(Math.random() * 10)) * 24 * 60 * 60 * 1000);
      startsAt.setUTCHours(17, 0, 0, 0);
      const event = createEvent(found.actor.id, found.group.id, {
        title: ctx.body.title || sample.title,
        description: 'Bring your trade binders and anything you want to show off.',
        startsAt: startsAt.toISOString(),
        endsAt: new Date(startsAt.getTime() + 3 * 60 * 60 * 1000).toISOString(),
        location: sample.location,
        city: sample.city,
      });
      return [200, { ok: true, actor: found.actor.displayName, groupId: found.group.id, eventId: event.id }];
    },

    // Sends the "starts soon" reminder for the target's next event now
    // (again, if it was already sent), however far off the event is.
    event_reminder({ targetUser, body }) {
      const event = body.eventId
        ? events.get(body.eventId)
        : [...events.values()].filter(e => isGoing(e.id, targetUser.id) && !hasEnded(e)).sort(soonestFirst)[0];
      if (!event || !isGoing(event.id, targetUser.id)) return failure(404, `${targetUser.email} isn't going to any upcoming event (or that one)`);
      reminded.delete(`${event.id}|${targetUser.id}`);
      const n = sendReminder(event, targetUser.id);
      return [200, { ok: true, eventId: event.id, notificationId: n?.id ?? null }];
    },

    // Someone joins a group the target owns (or groupId).
    group_join({ targetUser, actorUser, body }) {
      const group = body.groupId ? groups.get(body.groupId) : [...groups.values()].find(g => g.ownerId === targetUser.id);
      if (!group) return failure(404, `${targetUser.email} owns no group (pass groupId)`);
      const joiner =
        actorUser ??
        [...users.values()].find(u => u.password && !isGroupMember(group.id, u.id) && !isBlockedBetween(u.id, targetUser.id));
      if (!joiner) return failure(409, 'Everyone is already a member');
      joinGroup(group.id, joiner.id);
      return [200, { ok: true, actor: joiner.displayName, groupId: group.id, memberCount: membersOf(group.id).length }];
    },
  };
}

module.exports = {
  registerGroupRoutes,
  devActions,
  sendDueReminders,
  // for the seed data and badges
  createGroup,
  joinGroup,
  createEvent,
  rsvp,
  isGoing,
  membersOf,
};
