// Writes pipeline/trimmed.json: the pages taken down or hidden on 25 Dec 2026.
//   node scripts/trim-list.ts <visits.json> [now]
// visits.json: { "<path>": { "v": visits, "c": page views } }, every path Cloudflare Web Analytics
// recorded since 28 Oct 2026, plus every page Bing Webmaster Tools listed as shown in search or cited by Copilot
// (Cloudflare samples visits; Bing's lists saved 46 pages). Run once by hand; the pipeline never rewrites the list.
//   translations: quiet events outside the language's own countries, page never opened
//   hidden:       quiet English pages with two newsrooms, never opened in any language
import fs from 'node:fs';
import { RULES, TRANSLATE_TO } from '../pipeline/config.ts';
import { loadEvents } from '../pipeline/store.ts';
import { isQuiet, RETIRED_LANGS, SPOKEN_IN } from '../pipeline/trim.ts';

const [file, at] = process.argv.slice(2);
const now = at ? Date.parse(at) : Date.now();
const opened = new Set(Object.keys(JSON.parse(fs.readFileSync(file, 'utf8'))).map((p) => p.replace(/\/$/, '')));
const events = [...loadEvents().values()].filter((e) => e.published && e.slug && e.stage === 'live' && isQuiet(e, now));

const translations: Record<string, string[]> = {};
for (const { code } of TRANSLATE_TO) {
  translations[code] = events
    .filter((e) => e.i18n?.[code] && !SPOKEN_IN[code].includes(e.place.country) && !opened.has(`/${code}/p/${e.slug}`))
    .map((e) => e.slug!)
    .sort();
}
const everywhere = ['', ...[...TRANSLATE_TO.map((l) => l.code), ...RETIRED_LANGS].map((l) => `/${l}`)];
const hidden = events.filter((e) => e.publishers <= RULES.minPublishers && !everywhere.some((l) => opened.has(`${l}/p/${e.slug}`))).map((e) => e.slug!).sort();

fs.writeFileSync('pipeline/trimmed.json', JSON.stringify({ translations, hidden }, null, 1) + '\n');
console.log(Object.fromEntries(Object.entries(translations).map(([l, s]) => [l, s.length])), 'total', Object.values(translations).flat().length, 'hidden', hidden.length);
