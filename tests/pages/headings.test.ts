import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// Every page's main heading comes from the shared SectionHeading (one <h1>, with a
// kicker) — no hand-styled headings, so all pages read as one product. Profile
// pages (players, teams since 27 Nov 2026) put theirs in the hero instead.
const pages = [
  'app/recaps/page.tsx', 'app/recaps/[date]/[slug]/page.tsx',
  'app/accuracy/page.tsx', 'components/nation/NationBody.tsx',
];

describe.each(pages)('%s', file => {
  const src = readFileSync(file, 'utf8');
  it('uses SectionHeading as its h1', () => {
    expect(src).toMatch(/<SectionHeading[\s\S]*?as="h1"/);
  });
  it('has no hand-styled <h1>', () => {
    expect(src).not.toMatch(/<h1[\s>]/);
  });
  it('no longer narrows itself with its own max-width wrapper or var(--neon)', () => {
    expect(src).not.toMatch(/max-w-(lg|2xl|3xl|5xl|6xl) mx-auto/);
    expect(src).not.toContain('var(--neon)');
  });
});

describe('team page (profile style)', () => {
  it('has exactly one <h1>, in the hero, carrying the team name', () => {
    const hero = readFileSync('components/team/TeamHeader.tsx', 'utf8');
    const tabs = readFileSync('components/team/TeamTabs.tsx', 'utf8');
    expect(hero.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(tabs).not.toMatch(/<h1[\s>]/);
  });
});
