// Feature articles (/articles): written in a Claude Code session with the
// hockey-article-writer and google-discover-optimizer skills, read by a human,
// then published. They live in the `articles` table (migration 018): publishing
// needs no deploy, and the pages are cached, so the database sees a handful of
// reads a day. They lived in Netlify Blobs until 2026-12-07, when Blobs writes
// hung for hours while reads worked.
//
// Input is the skill's own output: Markdown with a frontmatter block, the
// article, then an "Editor's note" for the human that never reaches the page.
import { randomBytes } from 'node:crypto';
import { supabaseAdmin } from './supabase';

export const AUTHOR = { name: 'Jan Šorčík', slug: 'jan-sorcik', path: '/authors/jan-sorcik' } as const;

// The hero graphic (1600x900, made from the site's own data: no licensed photos).
export type Hero = {
  kicker: string;            // e.g. "HEAT · LAST 5 GAMES"
  value: string;             // the big number, e.g. "92"
  label: string;             // what the number is, e.g. "Heat"
  name: string;              // player or team
  team?: string;             // team abbrev, colours the card
  caption: string;           // one line, e.g. "Up from 41 two weeks ago"
  series?: number[];         // optional bars (e.g. points per game, last 10)
  seriesLabel?: string;
};

export type ArticleFront = {
  headline: string;          // H1 = schema headline (the first of headline_options unless set)
  og_title: string;
  seo_title: string;
  meta_description: string;
  slug: string;
  language: string;
  format: string;
  byline: string;
  data_as_of: string;
  primary_entities: string[];
  image_alt: string;
  sources: string[];
  hero: Hero;
};

export type Article = ArticleFront & {
  body: string;              // Markdown, editor's note removed
  status: 'draft' | 'published';
  token: string;             // draft preview link secret
  createdAt: string;
  publishedAt: string | null;
  modifiedAt: string;
};

export type ArticleSummary = Pick<Article, 'slug' | 'headline' | 'meta_description' | 'publishedAt' | 'modifiedAt' | 'hero' | 'format'>;

// ─── Parsing ────────────────────────────────────────────────────────────────

// Frontmatter values: "quoted strings", bare strings, or JSON arrays/objects
// (the skill writes arrays as ["a", "b"]; hero is a JSON object).
function parseValue(raw: string): unknown {
  const v = raw.trim();
  if (v.startsWith('[') || v.startsWith('{')) return JSON.parse(v);
  if (v.startsWith('"') && v.endsWith('"')) return JSON.parse(v);
  return v;
}

export function parseArticle(md: string): { front: Record<string, unknown>; body: string } {
  const m = md.replace(/^﻿/, '').match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!m) throw new Error('missing frontmatter (--- block at the top)');
  const front: Record<string, unknown> = {};
  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const i = line.indexOf(':');
    if (i < 1) throw new Error(`bad frontmatter line: ${line}`);
    const key = line.slice(0, i).trim();
    try { front[key] = parseValue(line.slice(i + 1)); } catch { throw new Error(`bad value for ${key}`); }
  }
  // Everything from the editor's note on is for the human reviewer only.
  const body = m[2].split(/^\s*(?:#{1,3}\s*|\*\*)?Editor['’]s note\b/im)[0].replace(/\n-{3,}\s*$/, '').trim();
  return { front, body };
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '') : []);

export const slugOk = (s: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) && s.length <= 90;

// The H1 is the body's first "# " line; the frontmatter is the fallback.
export function toFront(front: Record<string, unknown>, body: string): ArticleFront {
  const h1 = body.match(/^#\s+(.+)$/m)?.[1]?.trim();
  const hero = (front.hero ?? {}) as Partial<Hero>;
  return {
    headline: str(front.headline) || h1 || strs(front.headline_options)[0] || '',
    og_title: str(front.og_title),
    seo_title: str(front.seo_title),
    meta_description: str(front.meta_description),
    slug: str(front.slug),
    language: str(front.language) || 'en',
    format: str(front.format),
    byline: str(front.byline),
    data_as_of: str(front.data_as_of),
    primary_entities: strs(front.primary_entities),
    image_alt: str(front.image_alt),
    sources: strs(front.sources),
    hero: {
      kicker: str(hero.kicker), value: str(String(hero.value ?? '')), label: str(hero.label),
      name: str(hero.name), team: str(hero.team) || undefined, caption: str(hero.caption),
      series: Array.isArray(hero.series) ? hero.series.filter(n => typeof n === 'number') : undefined,
      seriesLabel: str(hero.seriesLabel) || undefined,
    },
  };
}

// Problems that block a draft (shape) and, with `publish`, publication (the
// skill's own "not ready" markers and a real byline).
export function articleProblems(f: ArticleFront, body: string, publish = false): string[] {
  const p: string[] = [];
  if (!slugOk(f.slug)) p.push('slug: lowercase words joined by hyphens, at most 90 characters');
  if (!f.headline) p.push('headline: missing (no "# " title in the body)');
  if (f.seo_title.length === 0 || f.seo_title.length > 60) p.push(`seo_title: 1-60 characters (has ${f.seo_title.length})`);
  if (f.meta_description.length === 0 || f.meta_description.length > 160) p.push(`meta_description: 1-160 characters (has ${f.meta_description.length})`);
  if (!f.og_title) p.push('og_title: missing');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.data_as_of)) p.push('data_as_of: YYYY-MM-DD');
  if (!f.image_alt) p.push('image_alt: missing');
  if (!f.sources.length) p.push('sources: at least one');
  if (!f.hero.value || !f.hero.name || !f.hero.caption) p.push('hero: needs value, name and caption');
  if (body.replace(/^#\s+.+$/m, '').trim().split(/\s+/).length < 300) p.push('body: under 300 words');
  if (publish) {
    const text = `${JSON.stringify(f)}\n${body}`;
    if (/\[VERIFY/i.test(text)) p.push('contains [VERIFY]: the skill marks it a draft');
    if (/\[USER TO FILL\]/i.test(text)) p.push('contains [USER TO FILL]');
    if (f.byline !== AUTHOR.name) p.push(`byline: must be "${AUTHOR.name}"`);
  }
  return p;
}

// ─── Store ──────────────────────────────────────────────────────────────────

type Row = {
  slug: string; status: 'draft' | 'published'; token: string; front: Omit<ArticleFront, 'slug'>; body: string;
  created_at: string; published_at: string | null; modified_at: string;
};
const COLS = 'slug, status, token, front, body, created_at, published_at, modified_at';

const fromRow = (r: Row): Article => ({
  ...r.front, slug: r.slug, body: r.body, status: r.status, token: r.token,
  createdAt: r.created_at, publishedAt: r.published_at, modifiedAt: r.modified_at,
});
function toRow(a: Article): Row {
  const { slug, body, status, token, createdAt, publishedAt, modifiedAt, ...front } = a;
  return { slug, status, token, front, body, created_at: createdAt, published_at: publishedAt, modified_at: modifiedAt };
}

// Reads never break a page: a database error means "no article" (404 / empty list).
export async function getArticle(slug: string): Promise<Article | null> {
  if (!slugOk(slug)) return null;
  const { data, error } = await supabaseAdmin.from('articles').select(COLS).eq('slug', slug).maybeSingle();
  return error || !data ? null : fromRow(data as Row);
}

// Published articles, newest first.
export async function listArticles(): Promise<ArticleSummary[]> {
  const { data, error } = await supabaseAdmin.from('articles').select(COLS)
    .eq('status', 'published').order('published_at', { ascending: false });
  return error || !data ? [] : (data as Row[]).map(r => summary(fromRow(r)));
}

const summary = (a: Article): ArticleSummary =>
  ({ slug: a.slug, headline: a.headline, meta_description: a.meta_description, publishedAt: a.publishedAt, modifiedAt: a.modifiedAt, hero: a.hero, format: a.format });

async function write(a: Article): Promise<void> {
  const { error } = await supabaseAdmin.from('articles').upsert(toRow(a));
  if (error) throw new Error(`database: ${error.message}`);
}

// A draft saved again keeps its preview token; a published article saved
// again stays published with a new modified date (substantive edits only).
export async function saveDraft(front: ArticleFront, body: string): Promise<Article> {
  const now = new Date().toISOString();
  const prev = await getArticle(front.slug);
  const article: Article = {
    ...front, body,
    status: prev?.status ?? 'draft',
    token: prev?.token ?? randomBytes(12).toString('hex'),
    createdAt: prev?.createdAt ?? now,
    publishedAt: prev?.publishedAt ?? null,
    modifiedAt: now,
  };
  await write(article);
  return article;
}

export async function publish(slug: string): Promise<Article> {
  const a = await getArticle(slug);
  if (!a) throw new Error(`no article "${slug}"`);
  const problems = articleProblems(a, a.body, true);
  if (problems.length) throw new Error(problems.join('; '));
  const now = new Date().toISOString();
  const published: Article = { ...a, status: 'published', publishedAt: a.publishedAt ?? now, modifiedAt: a.publishedAt ? a.modifiedAt : now };
  await write(published);
  return published;
}

// Reading time at ~230 words a minute.
export const readingMinutes = (body: string) => Math.max(1, Math.round(body.split(/\s+/).length / 230));
