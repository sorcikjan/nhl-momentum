// The team page's three panels (spec 2026-11-27-team-page-v2-design.md):
// Now answers "where are they and how are they doing", Schedule and Players
// hold the tables people look things up in. All server-rendered.
import Link from 'next/link';
import { Card } from '@/components/player/v3/Card';
import { heatColor, heatMinText } from '@/lib/heat';
import { ordinal, type GameRow, type TeamView } from '@/lib/team-view';
import { LeagueBars, RaceChart, ResultChip } from './TeamCharts';

const MONO = { fontFamily: 'ui-monospace,monospace' } as const;
const logo = (abbrev: string) => `https://assets.nhle.com/logos/nhl/svg/${abbrev}_dark.svg`;
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const Empty = ({ text }: { text: string }) => <div className="py-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>{text}</div>;

export function TeamNowTab({ v }: { v: TeamView }) {
  return (
    <div className="pb-4">
      <div className="mt-2 grid grid-cols-4 gap-1.5 lg:mt-8 lg:gap-2.5">
        {v.tiles.map(t => (
          <div key={t.sub} className="rounded-[10px] px-1.5 py-2 text-center lg:rounded-xl lg:py-3" style={{ background: 'var(--bg-card)' }}>
            <b className="block whitespace-nowrap text-[13px] font-black lg:text-base" style={{ color: t.tone === 'up' ? 'var(--rise)' : t.tone === 'down' ? '#ff4d6a' : 'var(--text-bright)' }}>{t.value}</b>
            <span className="mt-0.5 block text-[9px] leading-tight lg:text-[11px]" style={{ color: 'var(--text-dim)' }}>{t.sub}</span>
          </div>
        ))}
      </div>
      <p className="mx-1 mb-1 mt-3.5 text-[15px] font-extrabold leading-snug lg:mt-7 lg:text-2xl lg:tracking-[-.4px]" style={{ color: 'var(--text-bright)' }}>{v.verdict}</p>
      <p className="mx-1 text-[10px] lg:text-xs" style={{ color: 'var(--text-muted)' }}>Updated <time dateTime={v.updatedIso}>{v.updated}</time></p>

      <Card kicker="STANDINGS" title="Where they stand" right={`${v.division} · ${v.updated.replace(/, \d{4}$/, '')}`}>
        <div className="grid grid-cols-[16px_1fr_26px_58px_34px_28px] gap-1 px-1 pb-1 text-[8px] font-bold tracking-[.8px] lg:grid-cols-[24px_1fr_60px_110px_70px_60px] lg:text-[10px]" style={{ ...MONO, color: 'var(--text-muted)' }}>
          <span /><span>TEAM</span><span className="text-right">GP</span><span className="text-right">W-L-OT</span><span className="text-right">DIFF</span><span className="text-right">PTS</span>
        </div>
        {v.standings.map(r => {
          const name = (
            <span className="flex min-w-0 items-center gap-1.5 font-bold" style={{ color: r.me ? '#fff' : 'var(--text-bright)' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logo(r.abbrev)} alt="" className="h-[18px] w-[18px] shrink-0 object-contain" /><span className="truncate">{r.name}</span>
            </span>
          );
          return (
            <div key={r.abbrev} className="grid grid-cols-[16px_1fr_26px_58px_34px_28px] items-center gap-1 rounded-lg border-t px-1 py-[7px] text-[12.5px] lg:grid-cols-[24px_1fr_60px_110px_70px_60px] lg:py-2.5 lg:text-sm"
              style={{ borderColor: r.me ? 'transparent' : 'var(--border-soft)', background: r.me ? 'rgba(255,90,31,.14)' : undefined }}>
              <span className="text-[11px]" style={{ color: r.me ? '#ff8a4c' : 'var(--text-muted)' }}>{r.place}</span>
              {r.href && !r.me ? <Link href={r.href} className="min-w-0">{name}</Link> : name}
              <span className="text-right">{r.gp}</span>
              <span className="text-right">{r.record}</span>
              <span className="text-right" style={{ color: r.gd > 0 ? 'var(--rise)' : r.gd < 0 ? '#ff4d6a' : undefined }}>{r.gd > 0 ? `+${r.gd}` : r.gd < 0 ? `−${-r.gd}` : '0'}</span>
              <b className="text-right font-black" style={{ color: r.me ? '#fff' : 'var(--text-bright)' }}>{r.pts}</b>
            </div>
          );
        })}
        <Link href="/standings" className="mt-2.5 block rounded-lg p-2 text-center text-[11px]" style={{ background: 'var(--bg)', color: 'var(--text-dim)' }}>
          {[v.confPlace && `${ordinal(v.confPlace)} in the ${v.conference.replace(/ern$/, '')}`, v.leaguePlace && `${ordinal(v.leaguePlace)} in the NHL`].filter(Boolean).join(' · ')} · full NHL standings ›
        </Link>
      </Card>

      {v.race.length > 1 && v.race.some(l => l.points.length > 2) && (
        <Card kicker="RACE" title={`The ${v.division} race`} right="points after each game">
          <div className="lg:hidden"><RaceChart lines={v.race} /></div>
          <div className="hidden lg:block"><RaceChart lines={v.race} w={1000} h={260} /></div>
        </Card>
      )}

      <Card kicker="FORM" title="How they're playing" goto={{ tab: 'schedule', label: 'Schedule' }}>
        {v.form.tiles.length === 0 ? <Empty text="No games yet this season" /> : <>
          <div className="mb-1.5 flex items-end gap-2.5">
            <span className="text-[44px] font-black leading-[.8] tracking-[-2px]" style={{ color: 'var(--heat)' }}>{v.form.record}</span>
            <span className="pb-0.5 text-[13px] font-extrabold" style={{ color: 'var(--text-bright)' }}>last 10<small className="block text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>goals {v.form.goals}</small></span>
            <span className="ml-auto text-right text-[8px] font-bold leading-snug tracking-[1px]" style={{ ...MONO, color: 'var(--text-muted)' }}>OLDEST → NEWEST</span>
          </div>
          <div className="mt-2 grid grid-cols-5 gap-1.5 lg:grid-cols-10 lg:gap-2.5">
            {v.form.tiles.map((t, i) => (
              <Link key={t.href} href={t.href} className="min-h-[38px] rounded-lg py-1.5 text-center lg:py-2.5" style={{ background: 'var(--bg)', outline: i === v.form.tiles.length - 1 ? '1.5px solid var(--heat)' : undefined, outlineOffset: -1.5 }}>
                <b className="block text-xs font-black leading-tight lg:text-sm" style={{ color: '#ff8a4c' }}>{t.score}</b>
                <span className="mt-1 flex items-center justify-center gap-[3px] text-[9px] lg:text-[11px]" style={{ color: 'var(--text-dim)' }}><ResultChip r={t.result} small />{t.home ? '' : '@'}{t.opp}</span>
              </Link>
            ))}
          </div>
        </>}
        <div className="mt-2 flex gap-1.5 lg:gap-2.5">
          <div className="flex-1 rounded-[10px] px-2 py-1.5 text-[11px] lg:py-2.5" style={{ background: 'var(--bg)', color: 'var(--text-dim)' }}><b className="block text-[15px] font-black" style={{ color: 'var(--text-bright)' }}>{v.form.home}</b>at home</div>
          <div className="flex-1 rounded-[10px] px-2 py-1.5 text-[11px] lg:py-2.5" style={{ background: 'var(--bg)', color: 'var(--text-dim)' }}><b className="block text-[15px] font-black" style={{ color: 'var(--text-bright)' }}>{v.form.road}</b>on the road</div>
        </div>
        {v.power && (
          <div className="mt-3 flex items-center gap-3 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
            <div className="text-[34px] font-black leading-[.9]" style={{ color: 'var(--heat)' }}>{ordinal(v.power.rank)}</div>
            <div className="flex-1 text-xs" style={{ color: 'var(--text-dim)' }}>
              <b className="block text-[13px] font-extrabold" style={{ color: 'var(--text-bright)' }}>Power ranking by form (Heat)</b>
              of {v.power.of} NHL teams on their top skaters&apos; last five games. <Link href="/hot/teams" className="font-bold" style={{ color: '#ff8a4c' }}>All teams ›</Link>
            </div>
          </div>
        )}
      </Card>

      {v.ladders.length > 0 && (
        <Card kicker="LEAGUE" title="Compared to the league" right={`all ${v.ladders[0].values.length} teams`}>
          {v.ladders.map(l => <LeagueBars key={l.label} l={l} />)}
        </Card>
      )}

      {v.leaders.length > 0 && (
        <Card kicker="LEADERS" title="Team leaders" goto={{ tab: 'players', label: 'Players' }}>
          <div className="flex gap-1.5 lg:gap-2.5">
            {v.leaders.map(l => (
              <Link key={l.label} href={l.href} className="flex-1 rounded-[10px] px-1 pb-1.5 pt-2 text-center lg:py-3" style={{ background: 'var(--bg)' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {l.photo ? <img src={l.photo} alt="" className="mx-auto h-9 w-9 rounded-full object-cover lg:h-12 lg:w-12" style={{ background: 'var(--bg-card)' }} /> : <span className="mx-auto block h-9 w-9" />}
                <span className="mt-1 block text-[7.5px] font-bold tracking-[1px] lg:text-[9px]" style={{ ...MONO, color: 'var(--text-muted)' }}>{l.label}</span>
                <b className="block text-[19px] font-black leading-tight lg:text-2xl" style={{ color: 'var(--text-bright)' }}>{l.value}</b>
                <em className="block truncate text-[11px] font-extrabold not-italic" style={{ color: 'var(--text-bright)' }}>{l.last}</em>
                <small className="block text-[9px] lg:text-[11px]" style={{ color: 'var(--text-dim)' }}>{l.note}</small>
              </Link>
            ))}
          </div>
        </Card>
      )}

      {v.hot.length > 0 && (
        <Card kicker="HEAT" title="Who's hot" right="Minutes per point · last 5 games">
          {v.hot.map(h => (
            <Link key={h.href} href={h.href} className="grid grid-cols-[38px_1fr_60px_52px] items-center gap-2 border-t py-1.5 first:border-t-0 lg:grid-cols-[48px_1fr_220px_64px] lg:py-2.5" style={{ borderColor: 'var(--border-soft)' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {h.photo ? <img src={h.photo} alt="" className="h-[38px] w-[38px] rounded-full object-cover lg:h-12 lg:w-12" style={{ background: 'var(--bg)' }} /> : <span />}
              <span className="min-w-0"><b className="block truncate text-[13px] font-extrabold lg:text-base" style={{ color: 'var(--text-bright)' }}>{h.name}</b><span className="text-[10px] lg:text-xs" style={{ color: 'var(--text-dim)' }}>{ordinal(h.place)} on the team</span></span>
              <span className="block h-1.5 overflow-hidden rounded-[3px]" style={{ background: 'var(--border)' }}><i className="block h-1.5 rounded-[3px]" style={{ width: `${h.heat}%`, background: heatColor(h.heat) }} /></span>
              <b className="whitespace-nowrap text-right text-base font-black lg:text-xl" style={{ color: heatColor(h.heat) }}>{heatMinText(h.heat)}</b>
            </Link>
          ))}
        </Card>
      )}

      {v.out.length > 0 && (
        <Card kicker="LINEUP" title="Out of the lineup" right="from the latest box scores">
          {v.out.slice(0, 8).map(o => (
            <div key={o.href} className="grid grid-cols-[1fr_auto] gap-1.5 border-t py-[7px] text-[12.5px] first:border-t-0 lg:py-2.5 lg:text-sm" style={{ borderColor: 'var(--border-soft)' }}>
              <Link href={o.href} className="font-extrabold" style={{ color: 'var(--text-bright)' }}>{o.name}</Link>
              <span className="text-[11px] font-bold lg:text-xs" style={{ color: o.long ? '#ff4d6a' : '#ffb000' }}>{o.note}</span>
            </div>
          ))}
        </Card>
      )}

      {v.next && (
        <Link href={v.next.href} className="mt-2.5 flex items-center gap-3 rounded-[14px] p-3 lg:mt-14 lg:px-7 lg:py-4" style={{ background: 'var(--bg-card)' }}>
          <div className="flex-1 text-sm">
            <b className="font-extrabold" style={{ color: 'var(--text-bright)' }}>{v.next.when} {v.next.label}</b>
            <span className="block text-[11px]" style={{ color: 'var(--text-dim)' }}>next game</span>
          </div>
          <span className="text-[11px] font-bold lg:text-sm" style={{ color: '#ff8a4c' }}>Preview &amp; prediction ›</span>
        </Link>
      )}

      {v.nations.length > 0 && (
        <Card kicker="COUNTRIES" title={`${v.common} by country`}>
          <div className="flex flex-wrap gap-1.5">
            {v.nations.map(n => (
              <Link key={n.code} href={n.path} className="rounded-lg px-2 py-1.5 text-[11px] lg:text-sm" style={{ background: 'var(--bg)', color: 'var(--text-bright)' }}>
                {n.flag} <b className="font-extrabold">{n.names.join(' · ')}</b>
              </Link>
            ))}
          </div>
        </Card>
      )}

      {v.faq.length > 0 && (
        <Card kicker="FAQ" title="Quick answers">
          {v.faq.map(f => (
            <div key={f.q} className="border-t py-2 first:border-t-0 lg:py-3" style={{ borderColor: 'var(--border-soft)' }}>
              <h3 className="text-[12.5px] font-extrabold lg:text-base" style={{ color: 'var(--text-bright)' }}>{f.q}</h3>
              <p className="text-xs lg:text-sm" style={{ color: 'var(--text-dim)' }}>{f.a}</p>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

function GameList({ rows }: { rows: GameRow[] }) {
  return <>{rows.map(g => (
    <Link key={g.href} href={g.href} className="grid grid-cols-[84px_1fr_auto] items-center gap-1 border-t py-2 text-[13px] first:border-t-0 lg:grid-cols-[120px_1fr_auto] lg:py-2.5 lg:text-sm" style={{ borderColor: 'var(--border-soft)' }}>
      <span className="text-[11px] lg:text-[13px]" style={{ color: 'var(--text-dim)' }}>{day(g.date)}</span>
      <span className="flex items-center gap-1.5 font-bold" style={{ color: 'var(--text-bright)' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo(g.opp)} alt="" className="h-[18px] w-[18px] object-contain" />{g.home ? 'vs' : 'at'} {g.opp}
      </span>
      {g.result
        ? <span className="flex items-center gap-1.5" style={{ color: 'var(--text-bright)' }}><ResultChip r={g.result.result} />{g.result.score}{g.result.ot ? ` ${g.result.ot}` : ''}</span>
        : <span className="text-[11px] font-bold" style={{ color: '#ff8a4c' }}>Preview ›</span>}
    </Link>
  ))}</>;
}

export function TeamScheduleTab({ v }: { v: TeamView }) {
  return (
    <div className="pb-4">
      <Card kicker="SCHEDULE" title={`${v.common} schedule`} right="next games">
        {v.schedule.next.length ? <GameList rows={v.schedule.next} /> : <Empty text="No games scheduled" />}
      </Card>
      <Card kicker="RESULTS" title="Results" right="last 10">
        {v.schedule.results.length ? <GameList rows={v.schedule.results} /> : <Empty text="No games yet this season" />}
      </Card>
    </div>
  );
}

export function TeamPlayersTab({ v }: { v: TeamView }) {
  const cols = 'grid-cols-[20px_1fr_16px_22px_20px_20px_24px_28px] lg:grid-cols-[40px_1fr_40px_60px_60px_60px_60px_60px]';
  return (
    <div className="pb-4">
      <Card kicker="SKATERS" title={`${v.common} player stats ${v.season}`} right="by points">
        {v.skaters.length === 0 ? <Empty text="No games yet this season" /> : <>
          <div className={`grid gap-1 text-[8px] font-bold tracking-[.8px] lg:text-[10px] ${cols}`} style={{ ...MONO, color: 'var(--text-muted)' }}>
            <span>#</span><span>PLAYER</span><span /><span className="text-right">GP</span><span className="text-right">G</span><span className="text-right">A</span><span className="text-right">P</span><span className="text-right">HEAT</span>
          </div>
          {v.skaters.map(p => (
            <div key={p.href} className={`grid items-center gap-1 border-t py-2 text-[13px] lg:py-2.5 lg:text-sm ${cols}`} style={{ borderColor: 'var(--border-soft)' }}>
              <span className="text-[11px]" style={{ color: 'var(--text-dim)' }}>{p.number ?? ''}</span>
              <Link href={p.href} className="truncate font-bold" style={{ color: 'var(--text-bright)' }}>{p.name}</Link>
              <span className="text-[11px]" style={{ color: 'var(--text-dim)' }}>{p.pos}</span>
              <span className="text-right">{p.gp}</span>
              <span className="text-right" style={{ color: p.g ? undefined : '#333a48' }}>{p.g}</span>
              <span className="text-right" style={{ color: p.a ? undefined : '#333a48' }}>{p.a}</span>
              <span className="text-right font-black" style={{ color: '#ff7a3a' }}>{p.p}</span>
              <span className="text-right font-extrabold" style={{ color: p.heat != null ? heatColor(p.heat) : 'var(--text-muted)' }}>{p.heat != null ? heatMinText(p.heat, '') : '–'}</span>
            </div>
          ))}
        </>}
      </Card>
      {v.goalies.length > 0 && (
        <Card kicker="GOALIES" title="Goalies">
          <div className="grid grid-cols-[1fr_26px_26px_40px_38px] gap-1 text-[8px] font-bold tracking-[.8px] lg:grid-cols-[1fr_60px_60px_80px_80px] lg:text-[10px]" style={{ ...MONO, color: 'var(--text-muted)' }}>
            <span>GOALIE</span><span className="text-right">GP</span><span className="text-right">W</span><span className="text-right">SV%</span><span className="text-right">GAA</span>
          </div>
          {v.goalies.map(g => (
            <div key={g.href} className="grid grid-cols-[1fr_26px_26px_40px_38px] items-center gap-1 border-t py-2 text-[13px] lg:grid-cols-[1fr_60px_60px_80px_80px] lg:py-2.5 lg:text-sm" style={{ borderColor: 'var(--border-soft)' }}>
              <Link href={g.href} className="truncate font-bold" style={{ color: 'var(--text-bright)' }}>{g.name}</Link>
              <span className="text-right">{g.gp}</span><span className="text-right">{g.w}</span>
              <span className="text-right font-black" style={{ color: '#ff7a3a' }}>{g.sv != null ? g.sv.toFixed(3).replace(/^0/, '') : '–'}</span>
              <span className="text-right">{g.gaa != null ? g.gaa.toFixed(2) : '–'}</span>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
