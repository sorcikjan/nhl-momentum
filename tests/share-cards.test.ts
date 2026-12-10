import { describe, expect, it } from 'vitest';
import { articleBlueskyPost, blueskyPost, sharePosts, shareLink, type ShareData } from '@/lib/share-cards';
import type { PlayerRowData } from '@/lib/player-row';

const row = (name: string, value: string, chip: string | null = '+40%'): PlayerRowData => ({
  playerId: name.length, href: '/p', name, photo: null, team: 'BOS', mark: '↑', markTone: 'rise', pos: 'C',
  l5: 'L5 3G 4A', chip: chip ? { text: chip, tone: 'rise' } : null, value: `${Math.round(833 / Number(value))} min`, valueHeat: Number(value),
});
const d: ShareData = {
  dateLabel: 'TUE, NOV 3',
  leader: { playerId: 1, href: '/p', first: 'David', last: 'Pastrnak', photo: null, team: 'BOS', teamName: 'Boston Bruins', pos: 'RW', heat: 97, pace: 60, goals: 5, assists: 4, games: 5, ppm: 0.12, seasonPpm: 0.06, tonight: null },
  top: [row('Jack Eichel', '90'), row('Cale Makar', '88'), row('Nikita Kucherov', '85'), row('Leon Draisaitl', '84')],
  heatingUp: [row('Adam Klapka', '70'), row('Andrew Copp', '66')],
  coolingOff: [row('Sidney Crosby', '20', '−45%')],
  night: { dateLabel: 'MON, NOV 2', games: [{ away: 'VGK', awayScore: 2, home: 'BOS', homeScore: 3 }], goals: [] },
};

describe('share posts', () => {
  it('Heat top 5 for Reddit: the list in the post, the link only in the comment', () => {
    const [reddit, social] = sharePosts('heat', d);
    expect(reddit.body).toContain('1. David Pastrnak (BOS) — a point every 8.3 min · 5G 4A in his last 5');
    expect(reddit.body).toContain('5. Leon Draisaitl (BOS) — a point every 10 min · 3G 4A');
    expect(reddit.body).not.toContain('http');
    expect(reddit.comment).toContain(shareLink('/hot', 'reddit'));
    expect(social.body).toContain('utm_source=bluesky');
  });
  it('trends name the pace and stay honest about small samples', () => {
    const [reddit] = sharePosts('trends', d);
    expect(reddit.title).toContain('2 skaters');
    expect(reddit.body).toContain('Adam Klapka (BOS, C) — 3G 4A (+40% vs season pace)');
    expect(reddit.body).toContain('Cooling off:');
  });
  it('a card without data has nothing to post', () => {
    expect(sharePosts('heat', { ...d, leader: null })).toEqual([]);
    expect(sharePosts('night', { ...d, night: null })).toEqual([]);
  });
  it('keeps OT upper-case when the goal kicker goes into a sentence', () => {
    const goal = { scorer: 'Cole Caufield', kicker: 'OT WINNER', score: 'MTL 5–4 UTA', when: 'OT 0:30' };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [post] = sharePosts('night', { ...d, night: { ...d.night!, goals: [goal as any] } });
    expect(post.body).toContain('Cole Caufield, OT winner (MTL 5–4 UTA, OT 0:30)');
  });
});

describe('bluesky post', () => {
  it('uses the short social text and describes the card in the alt text', () => {
    const p = blueskyPost('heat', d)!;
    expect(p.text).toContain('Hottest in the NHL right now');
    expect(p.text).toContain('utm_source=bluesky');
    expect(p.text.endsWith('#NHL #hockey #HockeySky')).toBe(true);
    expect(p.alt).toContain('#1 David Pastrnak (BOS) a point every 8.3 min, 5G 4A in 5 games');
    expect(p.alt).toContain('Jack Eichel (BOS) a point every 9 min, 3G 4A');
    expect([...p.text].length).toBeLessThanOrEqual(300);
  });
  it('lists last night\'s scores in the night alt text', () => {
    expect(blueskyPost('night', d)!.alt).toContain('VGK 2, BOS 3');
  });
  it('nothing to post without data', () => {
    expect(blueskyPost('heat', { ...d, leader: null })).toBeNull();
  });
});

describe('article on bluesky', () => {
  const a = {
    slug: 'quinn-hughes-point-streak-wild-record', headline: 'H',
    og_title: 'Quinn Hughes: a point in 12 straight',
    meta_description: 'What the streak is made of.',
    image_alt: 'Quinn Hughes: 12-game point streak',
  };
  it('title, pitch, tracked link, tags — under the limit', () => {
    const p = articleBlueskyPost(a);
    expect(p.text.startsWith(a.og_title)).toBe(true);
    expect(p.text).toContain(a.meta_description);
    expect(p.text).toContain('/articles/quinn-hughes-point-streak-wild-record?utm_source=bluesky&utm_medium=social&utm_campaign=article');
    expect(p.text.endsWith('#NHL #hockey #HockeySky')).toBe(true);
    expect([...p.text].length).toBeLessThanOrEqual(300);
    expect(p.alt).toBe(a.image_alt);
  });
  it('drops the pitch rather than go over 300', () => {
    const p = articleBlueskyPost({ ...a, meta_description: 'x'.repeat(200) });
    expect(p.text).not.toContain('xxxx');
    expect([...p.text].length).toBeLessThanOrEqual(300);
  });
});
