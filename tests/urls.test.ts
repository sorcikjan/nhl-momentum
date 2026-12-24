import { describe, expect, it } from 'vitest';
import { playerUrl, playerUrlFromName, slugify, teamUrl } from '@/lib/urls';

describe('slugify', () => {
  it('folds accents instead of dropping letters', () => {
    expect(slugify('Tim Stützle')).toBe('tim-stutzle');
    expect(slugify('Montréal Canadiens')).toBe('montreal-canadiens');
    expect(slugify('Martin Fehérváry')).toBe('martin-fehervary');
    expect(slugify('David Pastrňák')).toBe('david-pastrnak');
    expect(slugify('Mats Zuccarello-Aasen Ø')).toBe('mats-zuccarello-aasen-o');
  });
  it('keeps the existing shape for plain names', () => {
    expect(slugify("J.T. Miller")).toBe('j-t-miller');
    expect(playerUrl(8478402, 'Connor', 'McDavid')).toBe('/players/8478402/connor-mcdavid');
    expect(teamUrl(22, 'Edmonton Oilers')).toBe('/teams/22/edmonton-oilers');
  });
});

describe('playerUrlFromName', () => {
  it('links straight to the canonical profile from a full name', () => {
    expect(playerUrlFromName(8477492, 'Nathan MacKinnon')).toBe(playerUrl(8477492, 'Nathan', 'MacKinnon'));
    expect(playerUrlFromName(8482116, 'Tim Stützle')).toBe('/players/8482116/tim-stutzle');
    expect(playerUrlFromName(8476885, 'J.T. Miller')).toBe(playerUrl(8476885, 'J.T.', 'Miller'));
  });
  it('falls back to the id URL when the name is abbreviated or missing', () => {
    expect(playerUrlFromName(8477492, 'N. MacKinnon')).toBe('/players/8477492');
    expect(playerUrlFromName(8477492, 'MacKinnon')).toBe('/players/8477492');
    expect(playerUrlFromName(8477492, undefined)).toBe('/players/8477492');
  });
});
