import Link from 'next/link';
import { TeamChip } from '@/components/ds';
import { heatColor, heatMinText } from '@/lib/heat';
import type { StandingRow } from '@/lib/nhl-stats';

const MONO = { fontFamily: 'var(--font-geist-mono), ui-monospace, monospace' } as const;

// One standings table: the official record, then each team's Heat (its five
// hottest skaters). `detail` adds GD and last 10 for the full standings page.
// Every column must fit a 390 px phone (no sideways scroll, Heat stays visible):
// on phones the streak, last 10 and the Heat bar drop out, the Heat number stays.
export function StandingsTable({ caption, rows, detail = false }: { caption: string; rows: StandingRow[]; detail?: boolean }) {
  const th = 'px-1 pb-2 pt-1.5 font-bold text-right sm:px-2';
  const wide = 'hidden sm:table-cell';
  return (
    <div className="overflow-hidden rounded-[14px] border" style={{ background: 'var(--bg-card)', borderColor: 'var(--border)' }}>
      <table className="w-full border-collapse text-[12px] sm:text-[13px]">
        <caption className="px-4 pb-2.5 pt-3.5 text-left text-[15px] font-extrabold" style={{ color: 'var(--text-bright)' }}>{caption}</caption>
        <thead>
          <tr className="text-[10px]" style={{ ...MONO, color: 'var(--text-muted)', letterSpacing: 0.8 }}>
            <th scope="col" className="pb-2 pl-3 pr-1 pt-1.5 text-left font-bold sm:pl-4 sm:pr-2">#</th>
            <th scope="col" className="px-1.5 pb-2 pt-1.5 text-left font-bold sm:px-2">TEAM</th>
            <th scope="col" className={th}>GP</th>
            <th scope="col" className={th}>W-L-OT</th>
            <th scope="col" className={th} style={{ color: 'var(--text-bright)' }}>PTS</th>
            {detail && <th scope="col" className={th}>GD</th>}
            {detail && <th scope="col" className={`${th} ${wide}`}>L10</th>}
            <th scope="col" className={`${th} ${wide}`}>STRK</th>
            <th scope="col" className="pb-2 pl-1.5 pr-3 pt-1.5 text-right font-bold sm:pl-2 sm:pr-4" style={{ color: 'var(--heat)' }}>HEAT</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t, i) => (
            <tr key={t.abbrev} className="border-t" style={{ borderColor: 'var(--border-soft)' }}>
              <td className="py-[7px] pl-3 pr-1 text-[11px] sm:pl-4 sm:pr-2" style={{ ...MONO, color: 'var(--text-muted)' }}>{i + 1}</td>
              <td className="px-1.5 py-[7px] sm:px-2">
                {t.href
                  ? <Link href={t.href} className="flex items-center gap-1.5 font-semibold sm:gap-2 hover:underline" style={{ color: 'var(--text-bright)' }}><TeamChip abbrev={t.abbrev} size={22} />{t.name}</Link>
                  : <span className="flex items-center gap-1.5 font-semibold sm:gap-2" style={{ color: 'var(--text-bright)' }}><TeamChip abbrev={t.abbrev} size={22} />{t.name}</span>}
              </td>
              <td className="px-1 py-[7px] text-right tabular-nums sm:px-2" style={{ color: 'var(--text)' }}>{t.gp}</td>
              <td className="px-1 py-[7px] text-right tabular-nums sm:px-2" style={{ color: 'var(--text)' }}>{t.w}-{t.l}-{t.otl}</td>
              <td className="px-1 py-[7px] text-right font-extrabold sm:px-2 tabular-nums" style={{ color: 'var(--text-bright)' }}>{t.pts}</td>
              {detail && <td className="px-1 py-[7px] text-right tabular-nums sm:px-2" style={{ color: 'var(--text)' }}>{t.gd > 0 ? `+${t.gd}` : t.gd}</td>}
              {detail && <td className={`px-1 py-[7px] text-right tabular-nums sm:px-2 ${wide}`} style={{ color: 'var(--text)' }}>{t.l10}</td>}
              <td className={`px-1 py-[7px] text-right text-[11px] sm:px-2 ${wide}`} style={{ ...MONO, color: 'var(--text)' }}>{t.streak}</td>
              <td className="py-[7px] pl-1.5 pr-3 sm:pl-2 sm:pr-4">
                {t.heat == null ? <span className="block text-right" style={{ color: 'var(--text-muted)' }}>–</span> : (
                  <span className="flex items-center justify-end gap-2">
                    <span aria-hidden className="hidden h-1 w-11 overflow-hidden rounded-sm sm:block" style={{ background: 'var(--bg-raised)' }}>
                      <span className="block h-full" style={{ width: `${t.heat}%`, background: heatColor(t.heat) }} />
                    </span>
                    <span className="whitespace-nowrap sm:min-w-[44px] text-right font-extrabold tabular-nums" style={{ color: heatColor(t.heat) }} title="Team Heat: its five hottest skaters, minutes on ice per point">{heatMinText(t.heat)}</span>
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Teams of one conference or division, in league order.
export const byGroup = (rows: StandingRow[], key: 'conference' | 'division') =>
  [...new Set(rows.map(r => r[key]))].filter(Boolean).sort().map(name => ({ name, rows: rows.filter(r => r[key] === name) }));
