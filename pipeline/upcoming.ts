// "Coming up" has to expire: a protest announced for a day that has passed is no longer coming up,
// even if no newsroom wrote about it again (114 pages still said so on 25 Dec 2026).
import { byIso } from './config.ts';
import type { ProtestEvent } from './types.ts';
import { dayIn } from './util.ts';

type Dated = Pick<ProtestEvent, 'status' | 'startedOn' | 'place'>;

/** Announced, and its day (local time) is today or later. */
export const isUpcoming = (e: Dated, now = Date.now()) =>
  e.status === 'scheduled' && e.startedOn >= dayIn(byIso.get(e.place.country)?.tz ?? 'UTC', now);

/** Announced for a day that has passed, and no source has confirmed that it happened. */
export const isUnconfirmedPast = (e: Dated, now = Date.now()) => e.status === 'scheduled' && !isUpcoming(e, now);
