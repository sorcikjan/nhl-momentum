import { ImageResponse } from 'next/og';
import { fetchWeek, isPublishedWeek, type WeekSkater } from '@/lib/hot-week';

// Share image and Discover lead image for a week: 1600x900, our own numbers,
// no photos. The three hottest and the three coldest, points in big type.
export const revalidate = 604800;

const W = 1600, H = 900;
const HEAT = '#ff5a24', COLD = '#4da3ff', TEXT = '#f1f5f9', DIM = '#94a3b8', BG = '#0a0b0f';

function Column({ title, rows, color }: { title: string; rows: WeekSkater[]; color: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 26 }}>
      <div style={{ display: 'flex', fontSize: 28, letterSpacing: 4, color, fontWeight: 700 }}>{title}</div>
      {rows.map(r => (
        <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
          <div style={{ display: 'flex', width: 110, justifyContent: 'flex-end', fontSize: 92, fontWeight: 800, color, lineHeight: 1 }}>{r.points}</div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontSize: 40, fontWeight: 700, color: TEXT }}>{r.name}</div>
            <div style={{ display: 'flex', fontSize: 26, color: DIM }}>{`${r.team} · points in ${r.gp} games`}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

export async function GET(_req: Request, { params }: { params: Promise<{ week: string }> }) {
  const { week } = await params;
  if (!isPublishedWeek(week)) return new Response('not found', { status: 404 });
  const v = await fetchWeek(week);
  return new ImageResponse(
    <div style={{ width: W, height: H, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: `linear-gradient(120deg, #3a1608 0%, ${BG} 55%, #0a1a2e 100%)`, fontFamily: 'system-ui, sans-serif', padding: 80 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', fontSize: 30, letterSpacing: 4, color: HEAT, fontWeight: 700 }}>{`HOT & COLD · ${v.label.toUpperCase()}`}</div>
        <div style={{ display: 'flex', fontSize: 64, fontWeight: 800, color: TEXT, letterSpacing: -1.5 }}>Who heated up and who went cold</div>
      </div>
      <div style={{ display: 'flex', gap: 60 }}>
        <Column title="HEATING UP" rows={v.hot.slice(0, 3)} color={HEAT} />
        <Column title="GOING COLD" rows={v.cold.slice(0, 3)} color={COLD} />
      </div>
      <div style={{ display: 'flex', fontSize: 34, color: TEXT, fontWeight: 700 }}>momentum<span style={{ color: HEAT }}>.</span></div>
    </div>,
    { width: W, height: H, headers: { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' } },
  );
}
