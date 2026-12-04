import { ImageResponse } from 'next/og';
import { getArticle } from '@/lib/articles';

// The article's lead image and og:image: 1600x900 (16:9, Discover asks for
// ≥1200 px wide), drawn from the site's own numbers — no licensed photos.
// Drafts render too: the image says nothing the preview doesn't.
export const revalidate = 86400;

const W = 1600, H = 900;
const HEAT = '#ff5a24', TEXT = '#f1f5f9', DIM = '#94a3b8', BG = '#0a0b0f';
const TEAM: Record<string, string> = {
  ANA: '#945a2a', UTA: '#1a5276', BOS: '#8b6914', BUF: '#003087', CGY: '#8c1c1c', CAR: '#7a0000', CHI: '#7a0618',
  COL: '#4a1726', CBJ: '#002654', DAL: '#004a30', DET: '#7a0a14', EDM: '#1a3060', FLA: '#041e42', LAK: '#333333',
  MIN: '#0f3022', MTL: '#6e1220', NSH: '#1a2a5c', NJD: '#7a0a14', NYI: '#003a6b', NYR: '#00277a', OTT: '#7a5c1a',
  PHI: '#8b2e00', PIT: '#1a1a1a', SEA: '#001628', SJS: '#004a50', STL: '#001e6b', TBL: '#001a5c', TOR: '#001845',
  VAN: '#00421e', VGK: '#252f34', WSH: '#041e42', WPG: '#041e42',
};

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const a = await getArticle((await params).slug);
  if (!a) return new Response('not found', { status: 404 });
  const h = a.hero;
  const tint = TEAM[h.team ?? ''] ?? '#1d2235';
  const series = (h.series ?? []).slice(-12);
  const max = Math.max(1, ...series);

  return new ImageResponse(
    <div style={{ width: W, height: H, display: 'flex', background: `linear-gradient(120deg, ${tint} 0%, ${BG} 62%)`, fontFamily: 'system-ui, sans-serif', padding: 90 }}>
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', flex: 1 }}>
        <div style={{ display: 'flex', fontSize: 30, letterSpacing: 4, color: HEAT, fontWeight: 700 }}>{h.kicker.toUpperCase()}</div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 28 }}>
            <div style={{ fontSize: 260, lineHeight: 0.9, fontWeight: 800, color: HEAT, letterSpacing: -8 }}>{h.value}</div>
            <div style={{ fontSize: 44, color: DIM, paddingBottom: 26 }}>{h.label}</div>
          </div>
          <div style={{ fontSize: 84, fontWeight: 800, color: TEXT, marginTop: 34, letterSpacing: -2 }}>{h.name}</div>
          <div style={{ fontSize: 40, color: DIM, marginTop: 10 }}>{h.caption}</div>
        </div>
        <div style={{ display: 'flex', fontSize: 34, color: TEXT, fontWeight: 700 }}>momentum<span style={{ color: HEAT }}>.</span></div>
      </div>
      {series.length > 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', width: 520, paddingBottom: 6 }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, height: 440 }}>
            {series.map((v, i) => (
              <div key={i} style={{ flex: 1, height: Math.max(8, Math.round((v / max) * 440)), borderRadius: 6, background: i === series.length - 1 ? HEAT : 'rgba(241,245,249,0.28)' }} />
            ))}
          </div>
          {h.seriesLabel && <div style={{ display: 'flex', fontSize: 26, color: DIM, marginTop: 18 }}>{h.seriesLabel}</div>}
        </div>
      )}
    </div>,
    { width: W, height: H, headers: { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' } },
  );
}
