-- Feature articles (/articles), moved from Netlify Blobs on 2026-12-07: Blobs
-- writes hung in the site's functions (draft and publish timed out for hours)
-- while reads worked. One row per article; pages read it once per render and
-- are cached, so the database sees a handful of reads a day.
--
-- `front` holds the frontmatter (headline, og_title, seo_title, meta_description,
-- language, format, byline, data_as_of, primary_entities, image_alt, sources,
-- hero) exactly as lib/articles.ts ArticleFront; `body` is the Markdown.
create table if not exists articles (
  slug          text primary key,
  status        text not null default 'draft' check (status in ('draft', 'published')),
  token         text not null,
  front         jsonb not null,
  body          text not null,
  created_at    timestamptz not null default now(),
  published_at  timestamptz,
  modified_at   timestamptz not null default now()
);

create index if not exists articles_published_idx on articles (published_at desc) where status = 'published';

-- Drafts carry a preview secret: no public policy, only the service role reads.
alter table articles enable row level security;
