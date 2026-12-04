import Link from 'next/link';
import { marked } from 'marked';
import { AUTHOR, readingMinutes, type Article } from '@/lib/articles';
import { SITE_URL } from '@/lib/site';
import { JsonLd } from '@/components/seo/JsonLd';

const MONO = { fontFamily: 'var(--font-geist-mono), ui-monospace, monospace' } as const;

// Versioned by the last edit, so an edited draft or article never shows a cached older image.
export const heroPath = (slug: string, modifiedAt?: string) => `/articles/${slug}/image${modifiedAt ? `?v=${Date.parse(modifiedAt)}` : ''}`;
const FORMAT_LABEL: Record<string, string> = {
  breakout: 'Breakout', 'myth-vs-data': 'Myth vs data', 'rookie-watch': 'Rookie watch', 'goalie-form': 'Goalie form',
  preview: 'Preview', 'weekly-list': 'Hot & cold', explainer: 'Explainer', country: 'Country',
};

const longDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' });

// The body's own "# " title is the page H1 rendered above it.
function bodyHtml(body: string): string {
  return marked.parse(body.replace(/^#\s+.+\n+/, ''), { async: false, gfm: true }) as string;
}

export function articleJsonLd(a: Article) {
  const url = `${SITE_URL}/articles/${a.slug}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: a.headline,
    description: a.meta_description,
    image: [`${SITE_URL}${heroPath(a.slug, a.modifiedAt)}`],
    datePublished: a.publishedAt ?? a.createdAt,
    dateModified: a.modifiedAt,
    author: [{ '@type': 'Person', name: AUTHOR.name, url: `${SITE_URL}${AUTHOR.path}` }],
    publisher: { '@type': 'Organization', name: 'momentum.', url: SITE_URL, logo: { '@type': 'ImageObject', url: `${SITE_URL}/apple-icon.png` } },
    mainEntityOfPage: url,
    inLanguage: a.language,
    isAccessibleForFree: true,
    about: a.primary_entities.map(name => ({ '@type': 'Thing', name })),
  };
}

export function ArticleView({ a, draft = false }: { a: Article; draft?: boolean }) {
  const date = a.publishedAt ?? a.modifiedAt;
  return (
    <article className="flex max-w-[720px] flex-col gap-6 pb-20 lg:pb-0">
      {!draft && <JsonLd data={articleJsonLd(a)} />}
      {draft && (
        <div className="rounded-lg border px-4 py-3 text-[13px]" style={{ borderColor: 'var(--heat)', color: 'var(--text)', ...MONO }}>
          DRAFT PREVIEW · not public, not indexed · slug {a.slug}
        </div>
      )}

      <header className="flex flex-col gap-3">
        <div className="text-[11px] font-semibold uppercase tracking-[0.12em]" style={{ color: 'var(--heat)', ...MONO }}>
          <Link href="/articles">Analysis</Link>{FORMAT_LABEL[a.format] ? ` · ${FORMAT_LABEL[a.format]}` : ''}
        </div>
        <h1 className="text-[28px] font-bold leading-[1.15] tracking-[-0.02em] lg:text-[36px]" style={{ color: 'var(--text-bright)' }}>{a.headline}</h1>
        <p className="text-[17px] leading-[1.55]" style={{ color: 'var(--text-dim)' }}>{a.meta_description}</p>
        <div className="flex flex-wrap items-center gap-x-2 text-[13px]" style={{ color: 'var(--text-dim)' }}>
          <span>By <Link href={AUTHOR.path} rel="author" className="font-semibold" style={{ color: 'var(--text-bright)' }}>{AUTHOR.name}</Link></span>
          <span aria-hidden>·</span>
          <time dateTime={date}>{longDate(date)}</time>
          <span aria-hidden>·</span>
          <span>{readingMinutes(a.body)} min read</span>
        </div>
      </header>

      {/* eslint-disable-next-line @next/next/no-img-element -- the 1600x900 hero is itself the og:image */}
      <img src={heroPath(a.slug, a.modifiedAt)} alt={a.image_alt} width={1600} height={900} className="h-auto w-full rounded-xl" fetchPriority="high" />

      <div className="article-body" dangerouslySetInnerHTML={{ __html: bodyHtml(a.body) }} />

      <footer className="flex flex-col gap-3 border-t pt-5 text-[13px] leading-[1.6]" style={{ borderColor: 'var(--border-soft)', color: 'var(--text-dim)' }}>
        <p>
          Data through {longDate(`${a.data_as_of}T12:00:00Z`)}. Heat measures points per minute of ice time over a player&apos;s last five games, scaled 0–100 (<Link href="/about#heat" className="underline">how Heat works</Link>).
          Written with AI assistance from momentum. data; every number checked against the NHL&apos;s official stats and fact-checked by {AUTHOR.name}. <Link href="/about#standards" className="underline">Editorial standards</Link>.
        </p>
        {a.sources.length > 0 && (
          <div>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em]" style={MONO}>Sources</div>
            <ul className="flex flex-col gap-0.5">
              {a.sources.map(s => <li key={s} className="break-all"><a href={s} rel="nofollow noopener" className="underline">{s.replace(/^https?:\/\//, '')}</a></li>)}
            </ul>
          </div>
        )}
      </footer>
    </article>
  );
}
