import type { Metadata } from 'next';
import { cache } from 'react';
import { SectionHeading, SectionLink } from '@/components/ds';
import { Flag } from '@/components/nation/Flag';
import { FormList, Note, Tile, UpcomingCard, type FormLabels } from '@/components/pwhl/PwhlParts';
import { JsonLd } from '@/components/seo/JsonLd';
import { countryRanks, fetchPwhl, isCzech, PWHL_SOURCE, upcomingWith } from '@/lib/pwhl';
import { SHARE_IMAGE } from '@/lib/seo';
import { SITE_URL } from '@/lib/site';

// Czech players in the PWHL (pilot, approved 2026-12-26): the league's feed
// only, no database. An hour of cache per feed answer and per page.
export const revalidate = 3600;

const URL = `${SITE_URL}/cesky-v-pwhl`;
const TZ = 'Europe/Prague';
const data = cache(() => fetchPwhl());

// Czech plurals: 1 bod, 2–4 body, 5+ bodů.
const plural = (n: number, one: string, few: string, many: string) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many);
const body = (n: number) => plural(n, 'bod', 'body', 'bodů');
const czechs = (n: number) => `${n} ${plural(n, 'Češka hraje', 'Češky hrají', 'Češek hraje')}`;
const games = (n: number) => (n >= 5 ? 'posledních 5 zápasů' : `${n} ${plural(n, 'zápas', 'zápasy', 'zápasů')}`);
const dec = (n: number) => n.toLocaleString('cs-CZ', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const day = (d = new Date()) => d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', timeZone: TZ });

const LABELS: FormLabels = {
  games: r => `${r.g}+${r.a} v ${r.gp} ${r.gp === 1 ? 'zápase' : 'zápasech'}`,
  minutes: r => (r.minPerPoint ? `${dec(r.minPerPoint)} minuty na bod` : null),
  head: { player: 'Hráčka', games: 'Posledních 5 zápasů', minutes: 'Minut na bod' },
  short: gp => `${gp} ${gp === 1 ? 'zápas' : gp < 5 ? 'zápasy' : 'zápasů'}`, num: dec,
  pos: isD => (isD ? 'obránkyně' : 'útočnice'), empty: 'Zatím žádná Češka neodehrála zápas.',
};

async function view() {
  const d = await data();
  const czech = d.skaters.filter(isCzech);
  const ids = new Set(czech.map(s => s.id));
  const rows = d.form.filter(r => ids.has(r.id));
  const rank = countryRanks(d.skaters).find(c => c.country === czech[0]?.country)?.rank ?? null;
  const leader = rows.find(r => r.minPerPoint != null) ?? null;
  const upcoming = upcomingWith(d.games, czech.map(s => ({ name: s.name.split(' ').slice(-1)[0], team: s.team })), new Date());
  const summary = leader
    ? `${czechs(czech.length)} zámořskou PWHL. Nejlépe je na tom ${leader.name}: ${leader.pts} ${body(leader.pts)} za ${games(leader.gp)}.`
    : `${czechs(czech.length)} zámořskou PWHL.`;
  return { d, czech, rows, rank, leader, upcoming, summary };
}

export async function generateMetadata(): Promise<Metadata> {
  const v = await view().catch(() => null);
  const title = `Češky v PWHL ${day()}: forma, body a zápasy`;
  const description = (v ? `${v.summary} Forma všech Češek za posledních 5 zápasů a kdy hrají.` : 'Forma českých hokejistek v PWHL za posledních 5 zápasů a kdy hrají.').slice(0, 160);
  return {
    title: { absolute: `${title} | momentum.` },
    description,
    alternates: { canonical: URL },
    openGraph: { url: URL, title, description, locale: 'cs_CZ', images: [SHARE_IMAGE] },
    twitter: { card: 'summary_large_image', title, description, images: [SHARE_IMAGE.url] },
  };
}

export default async function CzechPwhlPage() {
  const { d, czech, rows, rank, upcoming, summary } = await view();
  const teams = new Map(d.standings.map(s => [s.team, s.name]));
  const pts = rows.reduce((a, r) => a + r.pts, 0);
  const short = rows.filter(r => r.gp > 0 && r.gp < 5);
  const now = new Date();
  const updated = `${now.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: TZ })} · ${now.toLocaleTimeString('cs-CZ', { hour: 'numeric', minute: '2-digit', timeZone: TZ })}`;
  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('cs-CZ', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: TZ }) : '');
  return (
    <div lang="cs" className="flex flex-col gap-12 pb-20 lg:pb-0">
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Češky v PWHL', url: URL, inLanguage: 'cs', description: summary,
        mainEntity: { '@type': 'ItemList', itemListElement: rows.map((r, i) => ({ '@type': 'ListItem', position: i + 1, name: r.name })) },
      }} />
      <SectionHeading as="h1" size="page"
        kicker={<span className="inline-flex items-center gap-2"><Flag code="CZE" width={18} />ČEŠKY V PWHL · {updated}</span>}
        title="Češky v PWHL." sub={summary} />

      <div className="grid grid-cols-3 gap-2">
        <Tile big={String(czech.length)} small={`${plural(czech.length, 'Češka', 'Češky', 'Češek')} v lize${rank ? `, ${rank}. nejvíc ze všech zemí` : ''}`} />
        <Tile big={String(pts)} small={`${body(pts)} dohromady za posledních 5 zápasů`} />
        <Tile big={String(upcoming.length)} small={`${plural(upcoming.length, 'zápas', 'zápasy', 'zápasů')} s Češkami v příštích 7 dnech`} />
      </div>

      {upcoming.length > 0 && (
        <section data-section="pwhl-cz-next">
          <SectionHeading kicker="KDY HRAJÍ · NÁŠ ČAS" title="Příští zápasy" size="feature" />
          <div className="grid gap-3 lg:grid-cols-2">
            {upcoming.slice(0, 4).map(g => <UpcomingCard key={g.id} g={g} when={when(g.startISO)} derby="ČESKÉ DERBY" />)}
          </div>
          {upcoming.length > 4 && <div className="mt-3"><Note>Další {plural(upcoming.length - 4, 'zápas', 'zápasy', 'zápasů').replace(/^/, `${upcoming.length - 4} `)} do 7 dnů: {upcoming.slice(4).map(g => `${g.away} @ ${g.home} (${when(g.startISO)})`).join(', ')}.</Note></div>}
        </section>
      )}

      <section data-section="pwhl-cz-form">
        <SectionHeading kicker="FORMA · POSLEDNÍCH 5 ZÁPASŮ" title="Forma všech Češek"
          sub={`Góly + asistence za posledních 5 zápasů a kolik minut na ledě potřebuje na jeden bod. Čím méně, tím lepší forma${d.leagueMpp ? `, průměr ligy je ${dec(d.leagueMpp)} minuty` : ''}.`} />
        <FormList rows={rows} teams={teams} l={LABELS} flags={false} />
        <div className="mt-3 flex flex-col gap-1">
          {short.length > 0 && <Note>Méně než 5 zápasů: {short.map(r => `${r.name} (${r.gp})`).join(', ')}.</Note>}
          {d.partial && <Note>Část dat ligy se nepodařilo načíst, zkusíme to znovu za hodinu.</Note>}
          <Note>Data: {PWHL_SOURCE}{d.asOf ? `, zápasy do ${new Date(`${d.asOf}T12:00:00Z`).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' })}` : ''}. Stejný princip jako naše žebříčky NHL: posledních 5 zápasů, body na minutu na ledě.</Note>
        </div>
      </section>

      <div className="flex flex-wrap gap-5 border-t pt-5" style={{ borderColor: 'var(--border-soft)' }}>
        <SectionLink href="/pwhl">Kdo je ve formě v celé PWHL</SectionLink>
        <SectionLink href="/cesi-v-nhl">Češi v NHL</SectionLink>
      </div>
    </div>
  );
}
