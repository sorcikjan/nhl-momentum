import { CheerSection } from '@/components/cheer/CheerSection';
import type { HomeData } from '@/lib/home';
import { ArticleGrid } from './ArticleGrid';
import { HeatHero } from './HeatHero';
import { MoreRankings } from './MoreRankings';
import { ResultsSection } from './ResultsSection';
import { LeadersSection, StandingsSection } from './StandingsSection';
import { TonightSlate } from './TonightSlate';
import { WhatChanged } from './WhatChanged';

// Homepage (agreed 2026-10-22): finished games first — the reason to come
// back — then what changed (data stories, 2026-12-02), then Heat, the USP; tonight's games; goalies and rookies; stories;
// the official standings and leaders (with Heat beside them) last. Every
// heading is a SectionHeading, every player list a PlayerRow.
export const HOME_SECTIONS = ['results', 'changed', 'heat', 'tonight', 'rankings', 'stories', 'standings', 'leaders'] as const;

export function HomeBody({ data }: { data: HomeData }) {
  return (
    <div className="flex flex-col gap-12 lg:gap-16">
      <CheerSection />
      <ResultsSection date={data.resultsDate} results={data.results} />
      <WhatChanged stories={data.changed} />
      <HeatHero leader={data.leader} leaders={data.leaders} heatingUp={data.heatingUp} coolingOff={data.coolingOff} />
      <TonightSlate games={data.tonight} nextGameDate={data.nextGameDate} />
      <MoreRankings goalies={data.goalies} rookies={data.rookies} />
      <ArticleGrid night={data.night} games={data.gameStories} moments={data.moments} />
      <StandingsSection rows={data.standings} />
      <LeadersSection boards={data.statLeaders} />
    </div>
  );
}
