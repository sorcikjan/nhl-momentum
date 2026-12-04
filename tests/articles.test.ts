import { describe, expect, it, vi } from 'vitest';

vi.mock('@netlify/blobs', () => ({ getStore: () => ({}) }));

const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');

const md = (front: string, body = `# Jiří Kulich is playing 16 minutes now, and Buffalo is winning his shifts\n\n${words(320)}`) =>
  `---\n${front}\n---\n\n${body}\n\n---\n\n## Editor's note\n\n| # | Claim | Value |\n|---|---|---|\n| 1 | secret fact table | 1 |\n`;

const FRONT = [
  'headline_options: ["A", "B", "C"]',
  'og_title: "Kulich ice time rose from 11 to 16 minutes"',
  'seo_title: "Jiří Kulich: 16 minutes a night now"',
  'meta_description: "Buffalo gave Jiří Kulich five more minutes a night."',
  'slug: "jiri-kulich-ice-time"',
  'language: en',
  'format: breakout',
  'byline: "Jan Šorčík"',
  'data_as_of: "2026-12-04"',
  'primary_entities: ["Jiří Kulich", "Buffalo Sabres"]',
  'image_alt: "Heat card for Jiří Kulich"',
  'sources: ["https://hockeymomentum.com/players/1/x"]',
  'hero: {"kicker": "ICE TIME", "value": "16:02", "label": "per game", "name": "Jiří Kulich", "team": "BUF", "caption": "Up from 11:10", "series": [1, 2, 3]}',
].join('\n');

describe('parseArticle + toFront', () => {
  it('reads the skill output: frontmatter, H1 headline, and drops the editor\'s note', async () => {
    const { parseArticle, toFront, articleProblems } = await import('@/lib/articles');
    const { front, body } = parseArticle(md(FRONT));
    const f = toFront(front, body);
    expect(f.headline).toBe('Jiří Kulich is playing 16 minutes now, and Buffalo is winning his shifts');
    expect(f.primary_entities).toEqual(['Jiří Kulich', 'Buffalo Sabres']);
    expect(f.hero).toMatchObject({ value: '16:02', team: 'BUF', series: [1, 2, 3] });
    expect(body).not.toContain('secret fact table');
    expect(body).not.toMatch(/---\s*$/);
    expect(articleProblems(f, body, true)).toEqual([]);
  });

  it('blocks publishing while the skill marks it unfinished, or without the real byline', async () => {
    const { parseArticle, toFront, articleProblems } = await import('@/lib/articles');
    const raw = md(FRONT.replace('"Jan Šorčík"', '"[USER TO FILL]"'), `# Title\n\nHe has 9 goals [VERIFY: NHL.com]. ${words(320)}`);
    const { front, body } = parseArticle(raw);
    const f = toFront(front, body);
    expect(articleProblems(f, body)).toEqual([]);           // a draft may be saved
    const p = articleProblems(f, body, true).join(' | ');
    expect(p).toMatch(/VERIFY/);
    expect(p).toMatch(/USER TO FILL/);
    expect(p).toMatch(/byline/);
  });

  it('reports shape problems: slug, title lengths, thin body, missing hero', async () => {
    const { parseArticle, toFront, articleProblems } = await import('@/lib/articles');
    const bad = FRONT.replace('"jiri-kulich-ice-time"', '"Jiří Kulich!"').replace(/seo_title: .*/, `seo_title: "${'x'.repeat(70)}"`).replace(/hero: .*/, 'hero: {}');
    const { front, body } = parseArticle(md(bad, '# T\n\nshort'));
    const p = articleProblems(toFront(front, body), body).join(' | ');
    expect(p).toMatch(/slug/);
    expect(p).toMatch(/seo_title/);
    expect(p).toMatch(/under 300 words/);
    expect(p).toMatch(/hero/);
  });

  it('rejects input without frontmatter', async () => {
    const { parseArticle } = await import('@/lib/articles');
    expect(() => parseArticle('# Just a title')).toThrow(/frontmatter/);
  });
});
