// Share images (1200×630) for social posts. Satori rules: every element with
// more than one child needs display:flex, and no CSS variables — hence literals.
import { ImageResponse } from 'next/og';
import { gameView } from '@/lib/game-state';
import { lastName, type CardSide, type GameCardData } from '@/lib/game-card';
import { heatColor } from '@/lib/heat';
import { teamColor, teamLogo } from '@/lib/team-colors';

export const OG_SIZE = { width: 1200, height: 630 };
const BG = '#0a0b0f', CARD = '#111318', BORDER = '#1d2235', TEXT = '#e2e8f0', DIM = '#8a94a6', HEAT = '#ff5a24', RISE = '#00e5a0', COLD = '#3a88ff';

// Social crawlers re-fetch often; the CDN serves the image for 30 min.
const CACHE = { 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=86400' };

// Inter (regular/bold/extra-bold) for real weights; the default font has none
// and no ✓/✗ glyphs. Loaded once per server instance; if the CDN is unreachable
// the image still renders with the default font.
type OgFont = { name: string; data: ArrayBuffer; weight: 400 | 700 | 800; style: 'normal' };
let fontsPromise: Promise<OgFont[]> | null = null;
function loadFonts(): Promise<OgFont[]> {
  fontsPromise ??= Promise.all(([400, 700, 800] as const).map(async weight => {
    const res = await fetch(`https://cdn.jsdelivr.net/npm/@fontsource/inter@5/files/inter-latin-${weight}-normal.woff`);
    if (!res.ok) throw new Error(`font ${res.status}`);
    return { name: 'Inter', data: await res.arrayBuffer(), weight, style: 'normal' as const };
  })).catch(() => { fontsPromise = null; return []; });
  return fontsPromise;
}
async function opts() {
  const fonts = await loadFonts();
  return { ...OG_SIZE, headers: CACHE, ...(fonts.length ? { fonts } : {}) };
}

// components/ds/HeatPulseMark.tsx, with literal colours for Satori.
function Mark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <path d="M4 30 L12 30 L15 22 L19 36 L23 14 L27 28 L30 24 C32 22 35 22 36 26 C37 30 35 34 30 36 C28 37 26 37 24 36"
        stroke={HEAT} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="36" cy="26" r="2.5" fill={HEAT} />
    </svg>
  );
}

function Wordmark({ size }: { size: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', fontSize: size, letterSpacing: -size / 30, color: TEXT, fontWeight: 800 }}>
      <Mark size={size * 1.25} />
      <div style={{ display: 'flex', marginLeft: size / 4 }}>momentum<span style={{ color: HEAT }}>.</span></div>
    </div>
  );
}

function Frame({ children, kicker }: { children: React.ReactNode; kicker: string }) {
  return (
    <div style={{ width: 1200, height: 630, background: BG, display: 'flex', flexDirection: 'column', padding: '44px 56px', fontFamily: 'Inter, sans-serif', color: TEXT }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 22, letterSpacing: 3, color: HEAT, fontWeight: 700 }}>
        <div style={{ display: 'flex' }}>{kicker}</div>
        <Wordmark size={30} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, marginTop: 28 }}>{children}</div>
    </div>
  );
}

function Face({ src, team, size }: { src: string | null; team: string; size: number }) {
  return src
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={src} width={size} height={size} style={{ borderRadius: size / 2, background: teamColor(team).bg }} alt="" />
    : <div style={{ display: 'flex', width: size, height: size, borderRadius: size / 2, background: teamColor(team).bg }} />;
}

function Side({ s, g, other }: { s: CardSide; g: GameCardData; other: CardSide }) {
  const scored = gameView(g.state) !== 'upcoming' && s.score != null && other.score != null;
  const lit = !scored || s.score! > other.score!;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, background: CARD, border: `2px solid ${BORDER}`, borderRadius: 24, padding: '28px 32px' }}>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={teamLogo(s.abbrev)} width={126} height={84} alt="" />
        <div style={{ display: 'flex', flex: 1, marginLeft: 20, fontSize: 38, fontWeight: 800, color: lit ? TEXT : DIM }}>{teamColor(s.abbrev).name}</div>
        {scored && <div style={{ display: 'flex', fontSize: 84, fontWeight: 800, color: lit ? TEXT : DIM }}>{s.score}</div>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', marginTop: 22 }}>
        {s.players.slice(0, 3).map(p => (
          <div key={p.playerId} style={{ display: 'flex', alignItems: 'center', marginTop: 12 }}>
            <Face src={p.photo} team={s.abbrev} size={52} />
            <div style={{ display: 'flex', flex: 1, marginLeft: 16, fontSize: 28, fontWeight: 600, color: TEXT }}>
              {lastName(p.name)}{p.stat ? <span style={{ marginLeft: 12, color: DIM, fontSize: 22 }}>{p.stat}</span> : null}
            </div>
            {p.heat != null && <div style={{ display: 'flex', fontSize: 30, fontWeight: 800, color: heatColor(p.heat) }}>{p.heat}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

export async function gameImage(g: GameCardData, dateLabel: string): Promise<ImageResponse> {
  const view = gameView(g.state);
  const pickLine = !g.pick ? null
    : view === 'final' && g.pickResult
      ? { text: `${g.pickResult === 'hit' ? 'PICK HIT' : 'PICK MISS'} · ${g.pick.abbrev} ${g.pick.pct}%`, color: g.pickResult === 'hit' ? RISE : COLD }
      : { text: `OUR PICK · ${g.pick.abbrev} ${g.pick.pct}%`, color: HEAT };
  return new ImageResponse(
    <Frame kicker={`${view === 'final' ? 'FINAL' : view === 'live' ? 'LIVE' : 'TONIGHT'} · ${dateLabel.toUpperCase()}`}>
      <div style={{ display: 'flex', gap: 24, flex: 1 }}>
        <Side s={g.away} g={g} other={g.home} />
        <Side s={g.home} g={g} other={g.away} />
      </div>
      {pickLine && <div style={{ display: 'flex', marginTop: 22, fontSize: 28, fontWeight: 800, letterSpacing: 2, color: pickLine.color }}>{pickLine.text}</div>}
    </Frame>,
    await opts(),
  );
}

export type ListRow = { photo?: string | null; team: string; label: string; sub?: string; value: string; valueColor?: string };

export async function listImage(kicker: string, title: string, rows: ListRow[]): Promise<ImageResponse> {
  return new ImageResponse(
    <Frame kicker={kicker}>
      <div style={{ display: 'flex', fontSize: 48, fontWeight: 800, letterSpacing: -1.5 }}>{title}</div>
      <div style={{ display: 'flex', flexDirection: 'column', marginTop: 10 }}>
        {rows.slice(0, 6).map((r, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', marginTop: 10, background: CARD, border: `2px solid ${BORDER}`, borderRadius: 16, padding: '7px 22px' }}>
            {r.photo !== undefined
              ? <Face src={r.photo} team={r.team} size={44} />
              // eslint-disable-next-line @next/next/no-img-element
              : <img src={teamLogo(r.team)} width={66} height={44} alt="" />}
            <div style={{ display: 'flex', flex: 1, marginLeft: 18, fontSize: 30, fontWeight: 700 }}>
              {r.label}{r.sub ? <span style={{ marginLeft: 14, color: DIM, fontSize: 24 }}>{r.sub}</span> : null}
            </div>
            <div style={{ display: 'flex', fontSize: 32, fontWeight: 800, color: r.valueColor ?? HEAT }}>{r.value}</div>
          </div>
        ))}
      </div>
    </Frame>,
    await opts(),
  );
}

export async function fallbackImage(kicker: string, title: string): Promise<ImageResponse> {
  return new ImageResponse(
    <Frame kicker={kicker}><div style={{ display: 'flex', fontSize: 64, fontWeight: 800 }}>{title}</div></Frame>,
    await opts(),
  );
}

export type CoverData = {
  away: string; home: string; awayScore: number; homeScore: number; date: string; tag: string | null;
  star: { name: string; line: string; photo: string | null; team: string } | null;
};

function StarIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24"><path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7.1L12 17.3 5.8 21l1.6-7.1L2 9.2l7.1-.6z" fill="#ffc94d" /></svg>
  );
}

// A finished game's cover (story cards, the night recap, sharing): both teams'
// colours split on a diagonal, the final score, the first star. One template,
// different for every game — instead of the NHL's identical highlight thumbnails.
export async function coverImage(c: CoverData): Promise<ImageResponse> {
  const a = teamColor(c.away), h = teamColor(c.home);
  // Same primary colour (Florida and Ottawa are both red): the home side takes its second colour.
  const homeBg = a.bg.toLowerCase() === h.bg.toLowerCase() ? h.fg : h.bg;
  const awayWon = c.awayScore > c.homeScore;
  const dim = (won: boolean) => (won ? 1 : 0.5);
  const side = (abbrev: string, won: boolean) => (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 255 }}>
      {/* NHL logo SVGs are 3:2 (viewBox 960×640) — a square box squeezes them */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={teamLogo(abbrev)} width={255} height={170} alt="" />
      <div style={{ display: 'flex', fontSize: 32, fontWeight: 800, marginTop: 4, opacity: dim(won) }}>{abbrev}</div>
    </div>
  );
  return new ImageResponse(
    <div style={{ width: 1200, height: 675, display: 'flex', position: 'relative', background: BG, fontFamily: 'Inter, sans-serif', color: TEXT, overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: 1200, height: 675, display: 'flex', background: `linear-gradient(115deg, ${a.bg} 0%, ${a.bg} 49.8%, ${homeBg} 50.2%, ${homeBg} 100%)` }} />
      <div style={{ position: 'absolute', left: 0, top: 0, width: 1200, height: 675, display: 'flex', background: 'linear-gradient(180deg, rgba(10,11,15,0.1) 0%, rgba(10,11,15,0.5) 50%, rgba(10,11,15,0.94) 100%)' }} />
      <div style={{ position: 'absolute', left: 56, top: 40, display: 'flex', fontSize: 22, fontWeight: 700, letterSpacing: 3, color: 'rgba(244,245,248,0.85)' }}>FINAL · {c.date}</div>
      <div style={{ position: 'absolute', right: 56, top: 34, display: 'flex' }}><Wordmark size={26} /></div>
      <div style={{ position: 'absolute', left: 0, top: 110, width: 1200, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
        {side(c.away, awayWon)}
        <div style={{ display: 'flex', fontSize: 190, fontWeight: 800, letterSpacing: -6, lineHeight: 1, margin: '0 40px' }}>
          <span style={{ opacity: dim(awayWon) }}>{c.awayScore}</span>
          <span style={{ opacity: 0.45, margin: '0 26px' }}>–</span>
          <span style={{ opacity: dim(!awayWon) }}>{c.homeScore}</span>
        </div>
        {side(c.home, !awayWon)}
      </div>
      {c.star && (
        <div style={{ position: 'absolute', left: 56, right: 56, bottom: 44, display: 'flex', alignItems: 'center' }}>
          {c.star.photo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={c.star.photo} width={150} height={150} alt="" style={{ borderRadius: 75, background: teamColor(c.star.team).bg, border: `5px solid ${HEAT}` }} />
            : <div style={{ display: 'flex', width: 150, height: 150, borderRadius: 75, background: teamColor(c.star.team).bg, border: `5px solid ${HEAT}` }} />}
          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, marginLeft: 26 }}>
            <div style={{ display: 'flex', alignItems: 'center', fontSize: 22, fontWeight: 700, letterSpacing: 2.5, color: '#ffc94d' }}><StarIcon size={24} /><span style={{ marginLeft: 8 }}>FIRST STAR</span></div>
            <div style={{ display: 'flex', fontSize: 52, fontWeight: 800, letterSpacing: -1.5, marginTop: 2 }}>{c.star.name}<span style={{ color: HEAT, marginLeft: 18 }}>{c.star.line}</span></div>
          </div>
          {c.tag && <div style={{ display: 'flex', padding: '12px 20px', borderRadius: 12, background: HEAT, color: BG, fontSize: 26, fontWeight: 800, letterSpacing: 2 }}>{c.tag}</div>}
        </div>
      )}
    </div>,
    { ...(await opts()), width: 1200, height: 675, headers: { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' } },
  );
}

export type BrandLeader = { name: string; team: string; photo: string | null; heat: number };

// The site's default share image (homepage and every page without its own):
// brand, the promise, and who is hottest right now. Brand-only without data.
export async function brandImage(leaders: BrandLeader[]): Promise<ImageResponse> {
  const [first, ...rest] = leaders;
  return new ImageResponse(
    <div style={{ width: 1200, height: 630, display: 'flex', background: `linear-gradient(105deg, ${BG} 0%, ${BG} 45%, #2a130c 100%)`, padding: '56px 64px', fontFamily: 'Inter, sans-serif', color: TEXT }}>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'space-between' }}>
        <Wordmark size={40} />
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 22, letterSpacing: 3, color: HEAT, fontWeight: 700 }}>NHL · HEAT INDEX</div>
          <div style={{ display: 'flex', flexDirection: 'column', fontSize: first ? 64 : 80, fontWeight: 800, letterSpacing: -2.5, lineHeight: 1.02, marginTop: 14 }}>
            <div style={{ display: 'flex' }}>Who&apos;s hot in the</div>
            <div style={{ display: 'flex' }}>NHL right <span style={{ color: HEAT, marginLeft: 18 }}>now.</span></div>
          </div>
          <div style={{ display: 'flex', fontSize: 28, color: DIM, marginTop: 20 }}>Every player&apos;s form: a point every so many minutes.</div>
        </div>
      </div>
      {!first && <div style={{ display: 'flex', alignItems: 'center', marginLeft: 40 }}><Mark size={340} /></div>}
      {first && (
        <div style={{ display: 'flex', flexDirection: 'column', width: 380, marginLeft: 40, justifyContent: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', background: CARD, border: `2px solid rgba(255,90,36,0.45)`, borderRadius: 28, padding: '30px 24px 26px' }}>
            <div style={{ display: 'flex', fontSize: 18, letterSpacing: 2.5, color: HEAT, fontWeight: 700 }}>#1 RIGHT NOW</div>
            <div style={{ display: 'flex', marginTop: 18 }}><Face src={first.photo} team={first.team} size={132} /></div>
            <div style={{ display: 'flex', fontSize: 34, fontWeight: 800, marginTop: 16, letterSpacing: -1 }}>{first.name}</div>
            <div style={{ display: 'flex', alignItems: 'baseline', marginTop: 4 }}>
              <div style={{ display: 'flex', fontSize: 22, color: DIM, marginRight: 14 }}>{first.team} · HEAT</div>
              <div style={{ display: 'flex', fontSize: 72, fontWeight: 800, color: heatColor(first.heat) }}>{first.heat}</div>
            </div>
          </div>
          {rest.slice(0, 2).map((r, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', marginTop: 12, background: CARD, border: `2px solid ${BORDER}`, borderRadius: 18, padding: '8px 20px' }}>
              <Face src={r.photo} team={r.team} size={44} />
              <div style={{ display: 'flex', flex: 1, marginLeft: 14, fontSize: 24, fontWeight: 700 }}>{r.name}</div>
              <div style={{ display: 'flex', fontSize: 30, fontWeight: 800, color: heatColor(r.heat) }}>{r.heat}</div>
            </div>
          ))}
        </div>
      )}
    </div>,
    await opts(),
  );
}

// ─── Morning share cards (1080×1350, portrait: fits Reddit, Instagram, X) ─────

export const POST_SIZE = { width: 1080, height: 1350 };
const POST_CACHE = { 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=3600' };
async function postOpts() {
  return { ...(await opts()), ...POST_SIZE, headers: POST_CACHE };
}

// `title` is one entry per line: Satori doesn't lay out fragments, so lines are explicit.
function PostFrame({ kicker, title, children, foot }: { kicker: string; title: React.ReactNode[]; children: React.ReactNode; foot: string }) {
  return (
    <div style={{ width: 1080, height: 1350, display: 'flex', flexDirection: 'column', background: `linear-gradient(170deg, #1a0f0b 0%, ${BG} 38%)`, padding: '60px 64px 52px', fontFamily: 'Inter, sans-serif', color: TEXT }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', fontSize: 24, letterSpacing: 3.5, color: HEAT, fontWeight: 700 }}>{kicker}</div>
        <Wordmark size={34} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', fontSize: 74, fontWeight: 800, letterSpacing: -2.6, lineHeight: 1.04, marginTop: 34 }}>
        {title.map((line, i) => <div key={i} style={{ display: 'flex' }}>{line}</div>)}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, marginTop: 40 }}>{children}</div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: `2px solid ${BORDER}`, marginTop: 28, paddingTop: 24, fontSize: 22, color: DIM }}>
        <div style={{ display: 'flex' }}>{foot}</div>
        <div style={{ display: 'flex', color: TEXT, fontWeight: 700 }}>hockeymomentum.com</div>
      </div>
    </div>
  );
}

export type PostRow = { photo: string | null; team: string; name: string; sub: string; value: string; heat: number | null; chip?: { text: string; color: string } | null };

function PostRows({ rows, compact = false }: { rows: PostRow[]; compact?: boolean }) {
  const k = compact ? 0.82 : 1;
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {rows.map((r, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', marginTop: compact ? 10 : 14, background: CARD, border: `2px solid ${BORDER}`, borderRadius: 22, padding: compact ? '9px 24px' : '14px 26px' }}>
          <Face src={r.photo} team={r.team} size={Math.round(76 * k)} />
          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, marginLeft: 22 }}>
            <div style={{ display: 'flex', fontSize: Math.round(36 * k), fontWeight: 800, letterSpacing: -0.8 }}>{r.name}</div>
            <div style={{ display: 'flex', fontSize: Math.round(24 * k), color: DIM, marginTop: 3 }}>{r.sub}</div>
          </div>
          {r.chip && <div style={{ display: 'flex', fontSize: Math.round(26 * k), fontWeight: 800, color: r.chip.color, marginRight: 26 }}>{r.chip.text}</div>}
          <div style={{ display: 'flex', fontSize: Math.round(56 * k), fontWeight: 800, color: r.heat == null ? COLD : heatColor(r.heat) }}>{r.value}</div>
        </div>
      ))}
    </div>
  );
}

export type HeatPostLeader = { name: string; team: string; teamName: string; photo: string | null; heat: number; line: string; pace: number | null };

export async function heatPostImage(dateLabel: string, leader: HeatPostLeader, rows: PostRow[]): Promise<ImageResponse> {
  return new ImageResponse(
    <PostFrame kicker={`HEAT INDEX · ${dateLabel}`} title={['Who\'s hot in the', <>NHL right <span style={{ color: HEAT, marginLeft: 22 }}>now.</span></>]}
      foot="Heat = minutes on ice per point, last 5 games">
      <div style={{ display: 'flex', alignItems: 'center', background: CARD, border: '2px solid rgba(255,90,36,0.5)', borderRadius: 30, padding: '30px 34px' }}>
        <Face src={leader.photo} team={leader.team} size={170} />
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, marginLeft: 30 }}>
          <div style={{ display: 'flex', fontSize: 22, letterSpacing: 3, color: HEAT, fontWeight: 700 }}>#1 RIGHT NOW</div>
          <div style={{ display: 'flex', fontSize: 50, fontWeight: 800, letterSpacing: -1.5, marginTop: 8 }}>{leader.name}</div>
          <div style={{ display: 'flex', fontSize: 26, color: DIM, marginTop: 6 }}>{leader.teamName} · {leader.line}</div>
          {leader.pace != null && leader.pace > 0 && <div style={{ display: 'flex', fontSize: 26, fontWeight: 800, color: RISE, marginTop: 10 }}>+{leader.pace}% vs his season pace</div>}
        </div>
        <div style={{ display: 'flex', fontSize: 140, fontWeight: 800, letterSpacing: -5, color: heatColor(leader.heat) }}>{leader.heat}</div>
      </div>
      <PostRows rows={rows} />
    </PostFrame>,
    await postOpts(),
  );
}

export async function trendsPostImage(dateLabel: string, up: PostRow[], down: PostRow[]): Promise<ImageResponse> {
  const head = (text: string, color: string) => <div style={{ display: 'flex', fontSize: 24, letterSpacing: 3, color, fontWeight: 700 }}>{text}</div>;
  return new ImageResponse(
    <PostFrame kicker={`FORM WATCH · ${dateLabel}`} title={['Heating up.', <span key="c" style={{ color: DIM }}>Cooling off.</span>]}
      foot="Last 5 games vs their own season pace · big number = minutes per point">
      {head('↑ HEATING UP', RISE)}
      <PostRows rows={up} compact />
      {down.length > 0 && <div style={{ display: 'flex', marginTop: 26 }}>{head('↓ COOLING OFF', COLD)}</div>}
      {down.length > 0 && <PostRows rows={down} compact />}
    </PostFrame>,
    await postOpts(),
  );
}

export type NightPostGoal = { scorer: string; team: string; photo: string | null; kicker: string; score: string; when: string };

// A quiet night gets big rows and three goals; a full one two columns and fewer goals.
export async function nightPostImage(dateLabel: string, games: { away: string; awayScore: number; home: string; homeScore: number }[], goals: NightPostGoal[]): Promise<ImageResponse> {
  const wide = games.length <= 6;
  const shown = games.slice(0, 14);
  const best = goals.slice(0, wide ? 3 : games.length <= 10 ? 2 : 1);
  const Score = ({ n, lit }: { n: number; lit: boolean }) => <div style={{ display: 'flex', fontSize: wide ? 52 : 40, fontWeight: 800, color: lit ? TEXT : DIM }}>{n}</div>;
  return new ImageResponse(
    <PostFrame kicker={`LAST NIGHT · ${dateLabel}`} title={[`${games.length} game${games.length === 1 ? '' : 's'}. Here's the night.`]}
      foot={games.length > shown.length ? `+${games.length - shown.length} more on the site` : 'Every score, story and goal on the site'}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        {shown.map((g, i) => {
          const awayWon = g.awayScore > g.homeScore;
          return (
            <div key={i} style={{ display: 'flex', alignItems: 'center', width: wide ? 952 : 466, marginBottom: 12, background: CARD, border: `2px solid ${BORDER}`, borderRadius: 18, padding: wide ? '14px 28px' : '12px 20px' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={teamLogo(g.away)} width={wide ? 72 : 60} height={wide ? 48 : 40} alt="" />
              {wide && <div style={{ display: 'flex', fontSize: 32, fontWeight: 700, marginLeft: 16, color: awayWon ? TEXT : DIM }}>{teamColor(g.away).name}</div>}
              <div style={{ display: 'flex', flex: 1 }} />
              <Score n={g.awayScore} lit={awayWon} />
              <div style={{ display: 'flex', fontSize: 26, color: DIM, margin: '0 18px' }}>–</div>
              <Score n={g.homeScore} lit={!awayWon} />
              <div style={{ display: 'flex', flex: 1 }} />
              {wide && <div style={{ display: 'flex', fontSize: 32, fontWeight: 700, marginRight: 16, color: awayWon ? DIM : TEXT }}>{teamColor(g.home).name}</div>}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={teamLogo(g.home)} width={wide ? 72 : 60} height={wide ? 48 : 40} alt="" />
            </div>
          );
        })}
      </div>
      {best.length > 0 && <div style={{ display: 'flex', fontSize: 24, letterSpacing: 3, color: HEAT, fontWeight: 700, marginTop: 'auto', marginBottom: 2 }}>{best.length === 1 ? 'GOAL OF THE NIGHT' : 'BEST GOALS OF THE NIGHT'}</div>}
      {best.map((g, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', marginTop: 12, background: CARD, border: `2px solid ${i === 0 ? 'rgba(255,90,36,0.5)' : BORDER}`, borderRadius: 24, padding: '16px 26px' }}>
          <Face src={g.photo} team={g.team} size={92} />
          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, marginLeft: 24 }}>
            <div style={{ display: 'flex', fontSize: 20, letterSpacing: 2.5, color: HEAT, fontWeight: 700 }}>{g.kicker}</div>
            <div style={{ display: 'flex', fontSize: 38, fontWeight: 800, letterSpacing: -1, marginTop: 4 }}>{g.scorer}</div>
            <div style={{ display: 'flex', fontSize: 24, color: DIM, marginTop: 2 }}>{g.score} · {g.when}</div>
          </div>
        </div>
      ))}
    </PostFrame>,
    await postOpts(),
  );
}

export { heatColor };
