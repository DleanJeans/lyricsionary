import { letterDiff, slipDiff } from '../src/utils/letterDiff';

const kinds = (typed: string, answer: string) => letterDiff(typed, answer).map((o) => o.t).join(' ');

describe('letterDiff', () => {
  it('finds a missing letter', () => {
    const ops = letterDiff('capriceuse', 'capricieuse');
    expect(ops.filter((o) => o.t !== 'eq')).toEqual([{ t: 'ins', b: 'i' }]);
  });
  it('finds swapped letters', () => {
    expect(letterDiff('capricuese', 'capricieuse').filter((o) => o.t !== 'eq').map((o) => o.t)).toEqual(['ins', 'swp']);
  });
  it('finds an extra and a wrong letter in a long word', () => {
    const ops = letterDiff('Geschwindichkeitssbegrenzung', 'Geschwindigkeitsbegrenzung').filter((o) => o.t !== 'eq');
    expect(ops.map((o) => o.t).sort()).toEqual(['del', 'del', 'sub']);
  });
  it('marks a missing accent or a lowercase letter as an accent slip', () => {
    expect(kinds('deja vu', 'déjà vu')).toBe('eq acc eq acc eq eq eq');
    expect(kinds('haus', 'Haus')).toBe('acc eq eq eq');
  });
  it('keeps the typed and the answer letters, so either word can be read back', () => {
    const ops = letterDiff('ich hab Angst', 'ich habe Angst');
    expect(ops.map((o) => ('b' in o ? o.b : '')).join('')).toBe('ich habe Angst');
    expect(ops.map((o) => ('a' in o ? o.a : '')).join('')).toBe('ich hab Angst');
  });
});

describe('slipDiff', () => {
  it('shows a diff for a slip', () => {
    expect(slipDiff(' capriceuse ', 'capricieuse')).not.toBeNull();
  });
  it('shows none when the typed word is too far off or blank', () => {
    expect(slipDiff('maison', 'capricieuse')).toBeNull();
    expect(slipDiff('  ', 'capricieuse')).toBeNull();
  });
});
