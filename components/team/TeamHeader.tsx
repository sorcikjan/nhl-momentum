// The team's hero and compact header, in the player profile's style: team
// colours, the logo, the tri-code faded large, the name as the page's H1.
import { TEAMS } from '@/lib/team-colors';
import type { TeamView } from '@/lib/team-view';

const logo = (abbrev: string) => `https://assets.nhle.com/logos/nhl/svg/${abbrev}_dark.svg`;
const bgOf = (abbrev: string) => TEAMS[abbrev]?.bg ?? '#252a38';

export function TeamHero({ v }: { v: TeamView }) {
  const bg = bgOf(v.abbrev);
  return (
    <div className="relative h-[178px] overflow-hidden lg:h-[200px]" style={{ background: `linear-gradient(135deg, ${bg} 0%, color-mix(in srgb, ${bg} 50%, #000) 50%, #0d0f14 100%)` }}>
      <div className="absolute -right-1 -top-2 text-[120px] font-black leading-none lg:right-[150px] lg:-top-5 lg:text-[180px]" style={{ color: 'rgba(255,255,255,.08)' }}>{v.abbrev}</div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo(v.abbrev)} alt={`${v.name} logo`} className="absolute bottom-9 right-4 h-[100px] w-[100px] object-contain lg:right-12 lg:h-[130px] lg:w-[130px]" />
      <div className="absolute bottom-3 left-4 lg:bottom-[18px] lg:left-[26px]">
        <div className="text-[15px] font-semibold lg:text-[17px]" style={{ color: 'rgba(255,255,255,.85)' }}>{v.place}</div>
        <h1 className="text-[32px] font-black uppercase leading-none tracking-[-.5px] text-white lg:text-[40px]">
          {v.common}<span className="sr-only"> standings, stats &amp; schedule {v.season}</span>
        </h1>
        <div className="mt-1 text-[11px] lg:text-[13px]" style={{ color: 'rgba(255,255,255,.75)' }}>Standings, stats &amp; schedule {v.season} · {v.division}</div>
      </div>
    </div>
  );
}

export function TeamMini({ v }: { v: TeamView }) {
  const bg = bgOf(v.abbrev);
  return (
    <div className="flex h-16 items-center gap-2.5 px-3.5" style={{ background: `linear-gradient(135deg, ${bg} 0%, color-mix(in srgb, ${bg} 55%, #000) 60%, #0d0f14 100%)` }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo(v.abbrev)} alt="" className="h-11 w-11 object-contain" />
      <div className="min-w-0">
        <b className="block truncate text-base font-black leading-tight text-white">{v.name}</b>
        <span className="block truncate text-[11px]" style={{ color: 'rgba(255,255,255,.85)' }}>
          {v.tiles[0].value} {v.division} · {v.tiles[2].value}
          {v.next && <> · <b className="text-white">{v.next.when} {v.next.label}</b></>}
        </span>
      </div>
      <div className="ml-auto text-right text-[22px] font-black leading-none text-white">
        {v.tiles[1].value}
        <small className="block text-[8px] font-bold tracking-[1px]" style={{ color: 'rgba(255,255,255,.75)', fontFamily: 'ui-monospace,monospace' }}>POINTS</small>
      </div>
    </div>
  );
}
