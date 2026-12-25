// Build-time access to the pipeline's output (DATA_DIR, default ./data).
// Only published events with a slug ever reach a page.
import fs from 'node:fs';
import path from 'node:path';
import { byIso, COUNTRIES, EUROPE, MIDDLE_EAST, type Country } from '../../pipeline/config.ts';
import { loadEvents } from '../../pipeline/store.ts';
import { isQuiet } from '../../pipeline/trim.ts';
import { isUpcoming } from '../../pipeline/upcoming.ts';
import type { ProtestEvent, State } from '../../pipeline/types.ts';
import { countryName, href, type Lang } from '../i18n/index.ts';
import { hasLang } from '../i18n/event.ts';

export type { ProtestEvent, Country };
export { COUNTRIES, byIso };

const dataDir = path.resolve(process.env.DATA_DIR || 'data');

const VIBE_ORDER = { 'peak-loud': 0, tense: 1, 'heating-up': 2, 'cooling-down': 3, 'wrapped-up': 4 } as const;

/** Sent in by a reader and not yet confirmed by two newsrooms (orange "Reader report" card). */
export const isUnverified = (e: Partial<Pick<ProtestEvent, 'origin' | 'stage'>>) => e.origin === 'reader' && e.stage !== 'live';

const stored = [...loadEvents(dataDir).values()];

/** Everything shown on the site, verified first. */
export const events: ProtestEvent[] = stored
  .filter((e) => e.published && e.slug && (e.stage === 'live' || e.origin === 'reader'))
  .sort((a, b) => {
    if (a.isOngoing !== b.isOngoing) return a.isOngoing ? -1 : 1;
    if (isUnverified(a) !== isUnverified(b)) return isUnverified(a) ? 1 : -1;
    if (a.isOngoing) {
      const v = VIBE_ORDER[a.vibe] - VIBE_ORDER[b.vibe];
      if (v) return v;
      if (b.reports48h !== a.reports48h) return b.reports48h - a.reports48h;
    }
    return a.lastReportAt < b.lastReportAt ? 1 : -1;
  });

/** Newsroom-verified only: sitemaps, news sitemap, feed, llms.txt, city pages, related. */
export const verified = events.filter((e) => !isUnverified(e));
export const readerReports = events.filter(isUnverified);
export const live = events.filter((e) => e.isOngoing);
export const liveVerified = verified.filter((e) => e.isOngoing);
/** Announced for today or later, soonest first. */
export const upcomingIn = (list: ProtestEvent[]) => list.filter((e) => isUpcoming(e)).sort((a, b) => (a.startedOn < b.startedOn ? -1 : 1));
export const wrapped = events.filter((e) => !e.isOngoing);

const state: Partial<State> = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(dataDir, 'state.json'), 'utf8'));
  } catch {
    return {};
  }
})();

/** When the pipeline last ran — the honest "checked" time for every page. */
export const lastRunAt = state.lastRunAt ?? new Date().toISOString();
export const builtAt = new Date().toISOString();
export const sourcesChecked24h = (state.runs ?? [])
  .filter((r) => Date.now() - Date.parse(r.at) < 864e5)
  .reduce((n, r) => n + r.fetched, 0);

/** Instagram story image: newsroom-verified events still in the news (scripts/cards.ts draws the same set). */
export const hasStoryImage = (e: ProtestEvent) => !isUnverified(e) && !isQuiet(e, Date.parse(lastRunAt));

export const country = (iso: string) => byIso.get(iso)!;
export const countryOf = (e: ProtestEvent) => byIso.get(e.place.country)!;
/** Country name in the page language. */
export const cname = (c: Country, lang: Lang = 'en') => countryName(c.iso, lang, c.name);
/** An event's page in `lang`, or the English page while it has no translation yet. */
export const eventUrl = (e: ProtestEvent, lang: Lang = 'en') => href(hasLang(e, lang) ? lang : 'en', `/p/${e.slug}`);
export const countryUrl = (c: Country, lang: Lang = 'en') => href(lang, `/country/${c.slug}`);
export const cityKey = (e: ProtestEvent) => `${e.place.country}/${e.place.regionSlug}/${e.place.citySlug}`;

/** City pages exist only for cities with ≥ 2 published events (no thin pages). Duplicates
 *  merged into a city's event still count, so a merge never takes down a city page that
 *  readers and Google already use (Paris went from 12 events to 1 in Oct 2026). */
export const cities = (() => {
  const m = new Map<string, ProtestEvent[]>();
  for (const e of verified) (m.get(cityKey(e)) ?? m.set(cityKey(e), []).get(cityKey(e))!).push(e);
  const merged = new Map<string, number>();
  for (const e of stored) if (e.mergedInto && e.slug) merged.set(cityKey(e), (merged.get(cityKey(e)) ?? 0) + 1);
  return new Map([...m].filter(([k, list]) => list.length + (merged.get(k) ?? 0) >= 2));
})();
export const cityUrl = (e: ProtestEvent, lang: Lang = 'en') => (cities.has(cityKey(e)) ? href(lang, `/city/${cityKey(e)}`) : null);

export const inCountry = (iso: string) => events.filter((e) => e.place.country === iso);

/** Countries with at least one protest on the site, busiest first. Menus, tiles and the
 *  sitemap use this; a country with none still has a (noindex) page so links never 404. */
export const activeCountries = COUNTRIES.map((c) => ({ c, all: inCountry(c.iso) }))
  .filter((x) => x.all.length > 0)
  .sort((a, b) => b.all.filter((e) => e.isOngoing).length - a.all.filter((e) => e.isOngoing).length || b.all.length - a.all.length)
  .map((x) => x.c);

/** Hub pages that gather protests across countries: /region/europe, /region/middle-east
 *  and /topic/ukraine-war. Region hubs list their countries; topic hubs filter by cause. */
export interface Hub {
  key: 'europe' | 'mideast' | 'ukraine';
  path: string;
  map: string; // locator map frame (src/lib/geo.ts)
  countries: string[]; // country pages that link to (and breadcrumb through) this hub
  list: ProtestEvent[];
}
const aboutUkraineWar = (e: ProtestEvent) =>
  e.causes.includes('ukraine-war') || (['ua', 'ru'].includes(e.place.country) && e.causes.includes('war-peace'));
export const HUBS: Hub[] = [
  { key: 'europe', path: '/region/europe', map: 'europe', countries: EUROPE, list: events.filter((e) => EUROPE.includes(e.place.country)) },
  { key: 'mideast', path: '/region/middle-east', map: 'middle-east', countries: MIDDLE_EAST, list: events.filter((e) => MIDDLE_EAST.includes(e.place.country)) },
  { key: 'ukraine', path: '/topic/ukraine-war', map: 'europe', countries: ['ua', 'ru'], list: events.filter(aboutUkraineWar) },
];
export const hub = (key: Hub['key']) => HUBS.find((h) => h.key === key)!;
export const hubUrl = (h: Hub, lang: Lang = 'en') => href(lang, h.path);
/** Hubs (with protests on them) that a country page should link to. */
export const hubsFor = (iso: string) => HUBS.filter((h) => h.list.length > 0 && h.countries.includes(iso));

export function related(e: ProtestEvent, n = 4): ProtestEvent[] {
  const score = (o: ProtestEvent) =>
    (o.place.citySlug === e.place.citySlug && o.place.country === e.place.country ? 3 : 0) +
    o.causes.filter((c) => e.causes.includes(c)).length * 2 +
    (o.place.country === e.place.country ? 1 : 0) +
    (o.isOngoing ? 1 : 0);
  return verified
    .filter((o) => o.id !== e.id)
    .map((o) => [o, score(o)] as const)
    .filter(([, s]) => s >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([o]) => o);
}

export const allCauses = [...new Set(events.flatMap((e) => e.causes))].sort();

/** Report-volume quintile → 1..5 bars on the volume meter. */
export function loudness(e: ProtestEvent): number {
  const v = e.reports48h + e.publishers;
  return v >= 20 ? 5 : v >= 12 ? 4 : v >= 7 ? 3 : v >= 4 ? 2 : 1;
}
