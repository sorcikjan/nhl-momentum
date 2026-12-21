// Search-facing copy and structured data. Titles mirror how people search
// ("X vs Y prediction", "player stats 2026–27"); every sentence is built from
// real data only.
import { gameView } from '@/lib/game-state';
import { heatPointEvery } from '@/lib/heat';
import type { GameCardData } from '@/lib/game-card';

const dayFmt = (date: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' });

// The site's default share image (app/opengraph-image.tsx). Pages that set
// their own openGraph/twitter metadata replace the inherited one, so they name it.
export const SHARE_IMAGE = { url: '/opengraph-image', width: 1200, height: 630, alt: "momentum. — who's hot in the NHL right now" };

export function gameTitle(g: { awayName: string; homeName: string; date: string | null; state: string | null; awayScore: number | null; homeScore: number | null }): string {
  const when = g.date ? ` — ${dayFmt(g.date, { month: 'short', day: 'numeric', year: 'numeric' })}` : '';
  const final = gameView(g.state) === 'final' && g.awayScore != null && g.homeScore != null;
  return final
    ? `${g.awayName} vs ${g.homeName} Recap: ${g.awayScore}–${g.homeScore}${when}`
    : `${g.awayName} vs ${g.homeName} Prediction & Key Players${when}`;
}

export function playerTitle(name: string, season: string): string {
  return `${name} Stats, Heat & Form ${season}`;
}

export function predictionsTitle(date: string, today: string): string {
  const d = dayFmt(date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  return date === today ? `NHL Predictions Tonight — ${d}` : `NHL Predictions — ${d}`;
}

// One factual sentence per game for the predictions page.
export function predictionSentence(c: GameCardData): string {
  const hottest = [...c.away.players, ...c.home.players].filter(p => p.heat != null).sort((a, b) => b.heat! - a.heat!)[0];
  const watch = hottest ? `; watch ${hottest.name} (${heatPointEvery(hottest.heat)})` : '';
  if (gameView(c.state) === 'final' && c.away.score != null && c.home.score != null) {
    const homeWon = c.home.score > c.away.score;
    const [w, l] = homeWon ? [c.home, c.away] : [c.away, c.home];
    const base = `${w.name} beat ${l.name} ${w.score}–${l.score}`;
    if (!c.pick || !c.pickResult) return `${base}.`;
    const pickName = c.pick.abbrev === c.home.abbrev ? c.home.name : c.away.name;
    return `${base} — our pick (${pickName}, ${c.pick.pct}%) ${c.pickResult === 'hit' ? 'was right' : 'missed'}.`;
  }
  if (!c.pick) return `${c.away.name} at ${c.home.name} — prediction coming before puck drop${watch}.`;
  return c.pick.abbrev === c.home.abbrev
    ? `${c.home.name} are ${c.pick.pct}% favourites at home against ${c.away.name}${watch}.`
    : `${c.away.name} are ${c.pick.pct}% favourites on the road at ${c.home.name}${watch}.`;
}

// The game's search snippet (meta description and the SportsEvent's description).
export function gameDescription(g: { awayName: string; homeName: string; date: string | null; final: boolean; dek?: string | null }): string {
  if (g.dek) return g.dek;
  const when = g.date ? ` — ${dayFmt(g.date, { month: 'short', day: 'numeric', year: 'numeric' })}` : '';
  return g.final
    ? `${g.awayName} vs ${g.homeName} recap${when}: final score, whether our pick held, and how each team's three hottest players did.`
    : `${g.awayName} vs ${g.homeName} prediction${when}: our pick and win probability, plus each team's three hottest players by Heat.`;
}

// Where each team plays at home, for the SportsEvent's address (the NHL feed
// names the arena only). A neutral-site game would get the home team's city.
const HOME_CITY: Record<string, [locality: string, region: string, country: 'US' | 'CA']> = {
  ANA: ['Anaheim', 'CA', 'US'], BOS: ['Boston', 'MA', 'US'], BUF: ['Buffalo', 'NY', 'US'], CAR: ['Raleigh', 'NC', 'US'],
  CBJ: ['Columbus', 'OH', 'US'], CGY: ['Calgary', 'AB', 'CA'], CHI: ['Chicago', 'IL', 'US'], COL: ['Denver', 'CO', 'US'],
  DAL: ['Dallas', 'TX', 'US'], DET: ['Detroit', 'MI', 'US'], EDM: ['Edmonton', 'AB', 'CA'], FLA: ['Sunrise', 'FL', 'US'],
  LAK: ['Los Angeles', 'CA', 'US'], MIN: ['Saint Paul', 'MN', 'US'], MTL: ['Montreal', 'QC', 'CA'], NJD: ['Newark', 'NJ', 'US'],
  NSH: ['Nashville', 'TN', 'US'], NYI: ['Elmont', 'NY', 'US'], NYR: ['New York', 'NY', 'US'], OTT: ['Ottawa', 'ON', 'CA'],
  PHI: ['Philadelphia', 'PA', 'US'], PIT: ['Pittsburgh', 'PA', 'US'], SEA: ['Seattle', 'WA', 'US'], SJS: ['San Jose', 'CA', 'US'],
  STL: ['St. Louis', 'MO', 'US'], TBL: ['Tampa', 'FL', 'US'], TOR: ['Toronto', 'ON', 'CA'], UTA: ['Salt Lake City', 'UT', 'US'],
  VAN: ['Vancouver', 'BC', 'CA'], VGK: ['Las Vegas', 'NV', 'US'], WPG: ['Winnipeg', 'MB', 'CA'], WSH: ['Washington', 'DC', 'US'],
};

export function sportsEventLd(g: {
  name: string; url: string; startDate: string | null; venue: string | null; home: string; away: string; state: string | null;
  homeAbbrev?: string; description?: string; image?: string;
}) {
  const view = gameView(g.state);
  const city = g.homeAbbrev ? HOME_CITY[g.homeAbbrev] : undefined;
  return {
    '@context': 'https://schema.org',
    '@type': 'SportsEvent',
    name: g.name,
    url: g.url,
    sport: 'Ice Hockey',
    ...(g.description && { description: g.description }),
    ...(g.image && { image: g.image }),
    organizer: { '@type': 'SportsOrganization', name: 'National Hockey League', url: 'https://www.nhl.com' },
    ...(g.startDate && { startDate: g.startDate }),
    eventStatus: view === 'upcoming' ? 'https://schema.org/EventScheduled' : view === 'live' ? 'https://schema.org/EventInProgress' : 'https://schema.org/EventCompleted',
    homeTeam: { '@type': 'SportsTeam', name: g.home },
    awayTeam: { '@type': 'SportsTeam', name: g.away },
    competitor: [{ '@type': 'SportsTeam', name: g.away }, { '@type': 'SportsTeam', name: g.home }],
    ...(g.venue && { location: { '@type': 'Place', name: g.venue,
      ...(city && { address: { '@type': 'PostalAddress', addressLocality: city[0], addressRegion: city[1], addressCountry: city[2] } }) } }),
  };
}

export function personLd(p: { name: string; url: string; image: string | null; team: string | null }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: p.name,
    url: p.url,
    ...(p.image && { image: p.image }),
    ...(p.team && { affiliation: { '@type': 'SportsTeam', name: p.team } }),
  };
}

export function itemListLd(items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, url: it.url })),
  };
}

// "YYYY-MM-DD" that is a real calendar date in a plausible NHL range, else null.
export function parsePredictionDate(s: string | undefined): string | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T12:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) return null;
  const y = d.getUTCFullYear();
  return y >= 2020 && y <= 2040 ? s : null;
}

// Dated predictions pages worth listing in the sitemap: last 7 → next 7 days.
export function predictionSitemapDates(today: string): string[] {
  return Array.from({ length: 15 }, (_, i) => new Date(Date.parse(`${today}T12:00:00Z`) + (i - 7) * 86_400_000).toISOString().slice(0, 10));
}

// A team page: the team, where it sits on the site, and its quick answers.
export function teamLd(t: { name: string; url: string; logo: string; division: string; athletes: { name: string; url: string }[] }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'SportsTeam',
    name: t.name,
    url: t.url,
    sport: 'Ice Hockey',
    logo: t.logo,
    memberOf: { '@type': 'SportsOrganization', name: 'National Hockey League', url: 'https://www.nhl.com' },
    ...(t.division && { description: `${t.name}, ${t.division} Division of the NHL.` }),
    athlete: t.athletes.map(a => ({ '@type': 'Person', name: a.name, url: a.url })),
  };
}

export function breadcrumbLd(items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: it.url })),
  };
}

export function faqLd(faq: { q: string; a: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
}

// ─── Sitemap focus ────────────────────────────────────────────────────────────
// Googlebot cut us to ~10 requests a day after the slow week of 9–16 Nov 2026,
// and 999 sitemap URLs sat in "Discovered – currently not indexed". The sitemap
// now offers only pages that can win a search: the scoring leaders, the busiest
// goalies, games around today and the latest recaps. Other pages stay live and
// linked; they are just not pushed at the crawler.
export const SITEMAP_TOP_SKATERS = 200;
export const SITEMAP_TOP_GOALIES = 40;
export const SITEMAP_GAME_DAYS = 3;   // games from 3 days back to 3 days ahead
export const SITEMAP_RECAPS = 7;

export type SitemapPlayer = { id: number; firstName: string; lastName: string; teamAbbrev?: string };

// Skaters then goalies, first occurrence wins, capped per group.
export function pickSitemapPlayers(skaters: SitemapPlayer[], goalies: SitemapPlayer[]): SitemapPlayer[] {
  const seen = new Set<number>();
  const out: SitemapPlayer[] = [];
  const take = (list: SitemapPlayer[], max: number) => {
    let n = 0;
    for (const p of list) {
      if (n >= max) break;
      if (!p.firstName || !p.lastName || seen.has(p.id)) continue;
      seen.add(p.id); out.push(p); n++;
    }
  };
  take(skaters, SITEMAP_TOP_SKATERS);
  take(goalies, SITEMAP_TOP_GOALIES);
  return out;
}

// [first, last] game dates (YYYY-MM-DD, inclusive) offered in the sitemap.
export function sitemapGameWindow(today: string): [string, string] {
  const at = (d: number) => new Date(Date.parse(`${today}T12:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10);
  return [at(-SITEMAP_GAME_DAYS), at(SITEMAP_GAME_DAYS)];
}
