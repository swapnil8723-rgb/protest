// Which pages exist, in one place for the pipeline, the site and the build scripts
// (owner decision, 25 Dec 2026: Google had dropped the site from its index, and ~8,900 event
// pages, most of them translations nobody opened, were the likely reason).
// trimmed.json is a fixed list written once by scripts/trim-list.ts: deleting an entry
// brings its page back, because the event's data (and its translation) is never removed.
import { RULES } from './config.ts';
import type { ProtestEvent, TransLang } from './types.ts';
import { isUpcoming } from './upcoming.ts';
import list from './trimmed.json' with { type: 'json' };

/** Countries where each language is spoken: small events are only translated into these. */
export const SPOKEN_IN: Record<Exclude<TransLang, 'hi' | 'mr'>, readonly string[]> = {
  es: ['es'],
  fr: ['fr', 'be', 'ch', 'lu', 'ca'],
  de: ['de', 'at', 'ch', 'lu', 'be'],
  it: ['it', 'ch'],
  pt: ['pt'],
  nl: ['nl', 'be'],
};

/** Languages taken off the site. Their URLs redirect to the English page (scripts/redirects.ts). */
export const RETIRED_LANGS = ['hi', 'mr'] as const;

const gone = new Map(Object.entries(list.translations as Record<string, string[]>).map(([lang, slugs]) => [lang, new Set(slugs)]));
const hidden = new Set(list.hidden as string[]);

/** This event's page in this language was taken down; the Worker sends its URL to the English page. */
export const isTrimmed = (e: Pick<ProtestEvent, 'slug'>, lang: string) => !!e.slug && !!gone.get(lang)?.has(e.slug);

/** Worth a translation: the language is spoken there, or enough newsrooms cover it to interest readers elsewhere. */
export const worthTranslating = (e: ProtestEvent, lang: keyof typeof SPOKEN_IN) =>
  SPOKEN_IN[lang].includes(e.place.country) || e.publishers >= RULES.translateAllPublishers;

/** Kept on the site but noindex and out of the sitemaps. News brings a page back by itself. */
export const isHidden = (e: ProtestEvent) => !!e.slug && hidden.has(e.slug) && !e.isOngoing && e.publishers <= RULES.minPublishers;

/** No news for a while, not running and not coming up. */
export const isQuiet = (e: ProtestEvent, now: number) =>
  !e.isOngoing && !isUpcoming(e, now) && now - Date.parse(e.lastReportAt || e.firstSeenAt) > RULES.quietDays * 864e5;
