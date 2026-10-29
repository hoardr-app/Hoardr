// Test fixtures for groups and events (not used by the app).
import type { Group, GroupEvent } from './api';

const mira = { id: 'u_mira', displayName: 'Mira K.', avatarUrl: null };

/** Mira's LEGO group, which you're a member of unless overridden. */
export const group = (id = 'g_lego', extra: Partial<Group> = {}): Group => ({
  id,
  name: 'LEGO Star Wars Fans',
  description: 'UCS sets and minifigs.',
  owner: mira,
  memberCount: 3,
  upcomingEventCount: 1,
  myRole: 'member',
  createdAt: '2026-08-01T10:00:00.000Z',
  ...extra,
});

/** An evening event in `days` days in Mira's LEGO group, created by Mira. */
export const groupEvent = (id = 'e_build', extra: Partial<GroupEvent> = {}, days = 3): GroupEvent => {
  const start = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  start.setUTCHours(17, 0, 0, 0);
  return {
    id,
    group: { id: 'g_lego', name: 'LEGO Star Wars Fans' },
    title: 'UCS build night',
    description: 'Bring a set.',
    startsAt: start.toISOString(),
    endsAt: new Date(start.getTime() + 3 * 60 * 60 * 1000).toISOString(),
    location: 'The Dice Tower café',
    city: 'Vienna',
    createdBy: mira,
    goingCount: 2,
    myRsvp: null,
    canEdit: false,
    createdAt: '2026-10-20T10:00:00.000Z',
    ...extra,
  };
};
