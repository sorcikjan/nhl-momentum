import { NextRequest, NextResponse } from 'next/server';
import { requireIngestAuth } from '@/lib/ingest-auth';
import { getStore } from '@netlify/blobs';
import { kindsFor, lastPostAt, postWithImage } from '@/lib/bluesky';
import { todayET } from '@/lib/home';
import { articleBlueskyPost, blueskyPost, SHARE_KINDS, type ShareKind } from '@/lib/share-cards';
import { getArticle, listArticles } from '@/lib/articles';
import { SITE_URL } from '@/lib/site';
import { fetchShareData } from '@/lib/share-data';
import { CARD_SIZE, shareCardImage } from '@/lib/share-image';

export const dynamic = 'force-dynamic';

// POST /api/social/bluesky — the morning card on Bluesky (called by bluesky-morning cron).
//   ?dry=1           build the post and report it, don't post
//   ?kind=heat       post this card instead of today's rotation
//   ?kind=article    post the newest article (by default only one published in the last 24 h)
//   ?force=1         post even if the account already posted in the last 12 h
export async function POST(req: NextRequest) {
  const authError = requireIngestAuth(req);
  if (authError) return authError;

  const q = req.nextUrl.searchParams;
  const dry = q.get('dry') === '1';
  const handle = process.env.BLUESKY_HANDLE, appPassword = process.env.BLUESKY_APP_PASSWORD;
  if (!dry && (!handle || !appPassword)) {
    return NextResponse.json({ error: 'BLUESKY_HANDLE / BLUESKY_APP_PASSWORD not set' }, { status: 503 });
  }

  // A retried cron must not post twice.
  if (!dry && q.get('force') !== '1' && handle) {
    const last = await lastPostAt(handle).catch(() => null);
    if (last && Date.now() - last.getTime() < 12 * 3_600_000) {
      return NextResponse.json({ skipped: `already posted at ${last.toISOString()}` });
    }
    // Two calls seconds apart both passed the check above (the first was still
    // making its card) and posted 2–3 times a day (Nov 2026). One claim per day,
    // taken atomically, decides which call posts.
    if (!(await claimToday())) return NextResponse.json({ skipped: 'another call is posting today' });
  }

  // A new article takes the day's slot: published since the last morning post.
  const askedKind = q.get('kind');
  if (!askedKind || askedKind === 'article') {
    const res = await postArticle({ dry, any: askedKind === 'article', handle, appPassword });
    if (res) return res;
    if (askedKind === 'article') return NextResponse.json({ skipped: 'no article to post' });
  }

  const d = await fetchShareData();
  const asked = askedKind as ShareKind | null;
  const kinds = asked && SHARE_KINDS.includes(asked) ? [asked] : kindsFor(new Date());
  // "Last night" only when the games really were last night (not after an off-day).
  const yesterday = new Date(Date.parse(`${todayET()}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

  for (const kind of kinds) {
    if (kind === 'night' && d.night?.date !== yesterday) continue;
    const post = blueskyPost(kind, d);
    if (!post) continue;
    const image = new Uint8Array(await (await shareCardImage(kind, d)).arrayBuffer());
    if (image.length > 950_000) {
      console.error(`[bluesky] ${kind} card is ${image.length} bytes, over the upload limit`);
      continue;
    }
    if (dry) return NextResponse.json({ dry: true, kind, text: post.text, alt: post.alt, bytes: image.length });
    try {
      const uri = await postWithImage({ handle: handle!, appPassword: appPassword!, ...post, image, ...CARD_SIZE });
      console.log(`[bluesky] posted ${kind}: ${uri}`);
      return NextResponse.json({ posted: kind, uri });
    } catch (err) {
      console.error('[bluesky] post failed:', err);
      return NextResponse.json({ error: String(err) }, { status: 502 });
    }
  }
  return NextResponse.json({ skipped: 'no card has data today', tried: kinds });
}

// True for the first call of the day (ET), false for any other. If the store
// can't be reached, posting goes ahead: a missed post is worse than a rare double.
async function claimToday(): Promise<boolean> {
  try {
    const store = getStore({ name: 'social', consistency: 'strong' });
    const res = await store.set(`bluesky/claim/${todayET()}`, new Date().toISOString(), { onlyIfNew: true });
    return res.modified;
  } catch {
    return true;
  }
}

const DAY = 24 * 3_600_000;

// The newest published article, if it came out in the last 24 h (or any, when
// asked for). Its hero graphic is the image. null = nothing to post, fall
// through to the card; a failure to post is reported, not retried.
async function postArticle(o: { dry: boolean; any: boolean; handle?: string; appPassword?: string }): Promise<NextResponse | null> {
  const newest = (await listArticles().catch(() => []))[0];
  if (!newest?.publishedAt || (!o.any && Date.now() - Date.parse(newest.publishedAt) > DAY)) return null;
  const a = await getArticle(newest.slug);
  if (!a) return null;
  const post = articleBlueskyPost(a);
  const img = await fetch(`${SITE_URL}/articles/${a.slug}/image`, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
  const image = img?.ok ? new Uint8Array(await img.arrayBuffer()) : null;
  if (!image || image.length > 950_000) {
    console.error(`[bluesky] article ${a.slug}: no usable image (${image?.length ?? 'fetch failed'})`);
    return null;
  }
  if (o.dry) return NextResponse.json({ dry: true, kind: 'article', slug: a.slug, text: post.text, alt: post.alt, bytes: image.length });
  try {
    const uri = await postWithImage({ handle: o.handle!, appPassword: o.appPassword!, ...post, image, width: 1600, height: 900 });
    console.log(`[bluesky] posted article ${a.slug}: ${uri}`);
    return NextResponse.json({ posted: 'article', slug: a.slug, uri });
  } catch (err) {
    console.error('[bluesky] article post failed:', err);
    return NextResponse.json({ error: String(err) }, { status: 502 });
  }
}
