import { CardTabs, MoreLink, PlayerList, SectionHeading } from '@/components/ds';
import type { PlayerRowData } from '@/lib/player-row';

// Best in net + rookies: one card, two tabs, top five each (compact homepage,
// 2026-12-21), the same rows as the Heat lists.
export function MoreRankings({ goalies, rookies }: { goalies: PlayerRowData[]; rookies: PlayerRowData[] }) {
  if (!goalies.length && !rookies.length) return null;
  return (
    <section data-section="rankings" className="flex flex-col">
      <SectionHeading kicker="GOALIES · LAST 5 STARTS · ROOKIES" title="Best in net, rookies on the rise." sub="Goalies: goals kept out compared with an average goalie facing the same shots. Rookies (up to 50 NHL games): by Heat." />
      <CardTabs label="Goalies and rookies" tabs={[
        { key: 'goalies', label: 'Goalies', panel: <><PlayerList dense rows={goalies.slice(0, 5)} /><MoreLink href="/hot/goalies" label="All goalies" /></> },
        { key: 'rookies', label: 'Rookies', panel: <><PlayerList dense rows={rookies.slice(0, 5)} /><MoreLink href="/rankings" label="All rookies" /></> },
      ]} />
    </section>
  );
}
