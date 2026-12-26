import type { MetadataRoute } from 'next';
import { supabaseAdmin } from '@/lib/supabase';
import { playerUrl, teamUrl, gameUrl, recapUrl } from '@/lib/urls';
import { pageAll, regularSeasonGameIdRange } from '@/lib/data';
import { SITE_URL } from '@/lib/site';
import { todayET } from '@/lib/home';
import { predictionSitemapDates, pickSitemapPlayers, sitemapGameWindow, SITEMAP_TOP_SKATERS, SITEMAP_TOP_GOALIES, SITEMAP_RECAPS, type SitemapPlayer } from '@/lib/seo';
import { NATIONS } from '@/lib/nations';
import { topicPaths } from '@/lib/nation-topics';
import { currentSeason, getSeasonLeaders } from '@/lib/nhl-api';
import { AUTHOR, listArticles } from '@/lib/articles';
import { allWeeks, weekEnd } from '@/lib/hot-week';

const base = SITE_URL;

// Rebuilt hourly so new games, recaps and roster moves reach crawlers without a deploy.
export const revalidate = 86400; // backstop: pages change on /api/revalidate (lib/cache-policy.ts)

const dateOnly = (d: string | null | undefined) => (d ? new Date(d).toISOString() : undefined);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date().toISOString();
  const today = todayET();

  // Static pages
  const statics: MetadataRoute.Sitemap = [
    { url: base,                   lastModified: now, changeFrequency: 'hourly',  priority: 1.0 },
    { url: `${base}/hot`,          lastModified: now, changeFrequency: 'hourly',  priority: 0.9 },
    { url: `${base}/hot/teams`,    lastModified: now, changeFrequency: 'daily',   priority: 0.8 },
    { url: `${base}/hot/goalies`,  lastModified: now, changeFrequency: 'daily',   priority: 0.8 },
    { url: `${base}/hot/defense`,  lastModified: now, changeFrequency: 'daily',   priority: 0.8 },
    { url: `${base}/rankings`,     lastModified: now, changeFrequency: 'hourly',  priority: 0.9 },
    { url: `${base}/standings`,    lastModified: now, changeFrequency: 'hourly',  priority: 0.9 },
    { url: `${base}/stats`,        lastModified: now, changeFrequency: 'hourly',  priority: 0.9 },
    { url: `${base}/games`,        lastModified: now, changeFrequency: 'hourly',  priority: 0.9 },
    // Not /predictions: its canonical is today's dated page, listed below.
    { url: `${base}/goal-scorers`, lastModified: now, changeFrequency: 'hourly',  priority: 0.8 },
    { url: `${base}/points-pace`, lastModified: now, changeFrequency: 'daily',   priority: 0.7 },
    { url: `${base}/recaps`,       lastModified: now, changeFrequency: 'daily',   priority: 0.8 },
    { url: `${base}/articles`,     lastModified: now, changeFrequency: 'daily',   priority: 0.8 },
    { url: `${base}${AUTHOR.path}`, changeFrequency: 'monthly', priority: 0.4 },
    ...Object.values(NATIONS).map(n => ({ url: `${base}${n.path}`, lastModified: now, changeFrequency: 'hourly' as const, priority: 0.8 })),
    ...Object.values(NATIONS).flatMap(n => topicPaths(n, currentSeason())).map(path => ({ url: `${base}${path}`, lastModified: now, changeFrequency: 'daily' as const, priority: 0.7 })),
    { url: `${base}/pwhl`,         lastModified: now, changeFrequency: 'daily',   priority: 0.6 },
    { url: `${base}/cesky-v-pwhl`, lastModified: now, changeFrequency: 'daily',   priority: 0.7 },
    { url: `${base}/welcome`,      changeFrequency: 'monthly', priority: 0.6 },
    { url: `${base}/about`,        changeFrequency: 'monthly', priority: 0.6 },
    { url: `${base}/accuracy`,     lastModified: now, changeFrequency: 'daily',   priority: 0.5 },
    ...predictionSitemapDates(today).map(d => ({ url: `${base}/predictions/${d}`, lastModified: now, changeFrequency: 'daily' as const, priority: 0.8 })),
  ];

  const [start, end] = regularSeasonGameIdRange(new Date());
  const [gamesFrom, gamesTo] = sitemapGameWindow(today);

  // A deploy during a database outage ships the static entries; ISR refills the
  // rest within the hour. At runtime a failure throws, keeping the last sitemap.
  const orEmpty = <T,>(p: Promise<T[]>) => p.catch(err => {
    if (process.env.NEXT_PHASE === 'phase-production-build') return [] as T[];
    throw err;
  });
  // Only the players people search for: season scoring leaders and the busiest
  // goalies (lib/seo.ts, "Sitemap focus"). If the NHL API fails the sitemap
  // keeps its other entries; the next daily rebuild adds the players back.
  const leaders = (kind: 'skater' | 'goalie', category: string, limit: number) =>
    getSeasonLeaders(kind, category, limit).catch(() => [] as SitemapPlayer[]);
  const [{ data: teams }, skaters, goalies, games, { data: recaps }] = await Promise.all([
    supabaseAdmin.from('teams').select('id, name'),
    leaders('skater', 'points', SITEMAP_TOP_SKATERS),
    leaders('goalie', 'wins', SITEMAP_TOP_GOALIES),
    // Games around today. The full season is still read for team lastmod below.
    orEmpty(pageAll<{ id: number; game_date: string; away_team_id: number; home_team_id: number; away_team: unknown; home_team: unknown }>((f, t) => supabaseAdmin
      .from('games')
      .select(`
        id, game_date, away_team_id, home_team_id,
        away_team:teams!games_away_team_id_fkey ( abbrev ),
        home_team:teams!games_home_team_id_fkey ( abbrev )
      `)
      .gte('id', start).lt('id', end).lte('game_date', gamesTo)
      .order('id').range(f, t))),
    supabaseAdmin.from('daily_recaps').select('date, title, generated_at').order('date', { ascending: false }).limit(SITEMAP_RECAPS),
  ]);

  // The teams table also holds defunct franchises (Nordiques, Seals…) and placeholders.
  const seasonTeams = new Set(games.flatMap(g => [g.away_team_id, g.home_team_id]));
  // A team's and its players' pages change when the team plays, so that is their
  // lastmod. Stamping every page "now" each hour taught Google to ignore our
  // lastmod (939 of 1,300 URLs said "today" on 9 Nov).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const abbrev = (team: unknown) => (team as any)?.abbrev as string | undefined;
  const lastPlayed = new Map<number, string>();
  const lastPlayedByAbbrev = new Map<string, string>();
  for (const g of games) {
    if (g.game_date >= today) continue;
    for (const t of [g.away_team_id, g.home_team_id]) if ((lastPlayed.get(t) ?? '') < g.game_date) lastPlayed.set(t, g.game_date);
    for (const a of [abbrev(g.away_team), abbrev(g.home_team)]) if (a && (lastPlayedByAbbrev.get(a) ?? '') < g.game_date) lastPlayedByAbbrev.set(a, g.game_date);
  }
  const playedOn = (teamId: number | null) => {
    const d = teamId == null ? undefined : lastPlayed.get(teamId);
    return d ? dateOnly(`${d}T12:00:00Z`) : undefined;
  };
  const teamEntries: MetadataRoute.Sitemap = (teams ?? []).filter(t => seasonTeams.has(t.id)).map(t => ({
    url: `${base}${teamUrl(t.id, t.name)}`,
    lastModified: playedOn(t.id),
    changeFrequency: 'daily',
    priority: 0.8,
  }));

  const playerEntries: MetadataRoute.Sitemap = pickSitemapPlayers(skaters, goalies).map(p => {
    const d = p.teamAbbrev ? lastPlayedByAbbrev.get(p.teamAbbrev) : undefined;
    return {
      url: `${base}${playerUrl(p.id, p.firstName, p.lastName)}`,
      lastModified: d ? dateOnly(`${d}T12:00:00Z`) : undefined,
      changeFrequency: 'daily',
      priority: 0.7,
    };
  });

  const gameEntries: MetadataRoute.Sitemap = games.filter(g => g.game_date >= gamesFrom).map(g => {
    const away = abbrev(g.away_team) ?? 'away';
    const home = abbrev(g.home_team) ?? 'home';
    return {
      url: `${base}${gameUrl(g.id, away, home, g.game_date)}`,
      lastModified: g.game_date < today ? dateOnly(`${g.game_date}T12:00:00Z`) : now,
      changeFrequency: g.game_date < today ? 'weekly' : 'hourly',
      priority: 0.6,
    };
  });

  const recapEntries: MetadataRoute.Sitemap = (recaps ?? [])
    .filter(r => r.date && r.title)
    .map(r => ({
      url: `${base}${recapUrl(r.date, r.title)}`,
      lastModified: dateOnly(r.generated_at) ?? now,
      changeFrequency: 'weekly',
      priority: 0.7,
    }));

  // Feature articles (table articles): the freshest pages on the site.
  const articleEntries: MetadataRoute.Sitemap = (await listArticles()).map(a => ({
    url: `${base}/articles/${a.slug}`,
    lastModified: a.modifiedAt,
    changeFrequency: 'weekly',
    priority: 0.9,
    images: [`${base}/articles/${a.slug}/image`],
  }));

  // Weekly Hot & Cold pages: a finished week never changes.
  const weekEntries: MetadataRoute.Sitemap = allWeeks().map(w => ({
    url: `${base}/hot/week/${w}`,
    lastModified: `${weekEnd(w)}T10:00:00.000Z`,
    changeFrequency: 'yearly',
    priority: 0.7,
    images: [`${base}/hot/week/${w}/image`],
  }));

  return [...statics, ...articleEntries, ...weekEntries, ...teamEntries, ...playerEntries, ...gameEntries, ...recapEntries];
}
