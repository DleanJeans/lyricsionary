import { reviewSkillRows } from '../src/utils/reviewSkillRows';
import { afterTypeAnswer, setSpeakingOff, type SkillWord } from '../src/utils/skills';

const start = new Date(2026, 11, 3, 10).getTime();
const word: SkillWord = { language: 'German', pronunciation: 'hɛʁts', contexts: [{ context: 'Mein Herz brennt' }], audio: [{}] };

describe('reviewSkillRows', () => {
  beforeEach(() => setSpeakingOff([]));

  it('lists the four skills in order with their points', () => {
    const w = { ...word, ...afterTypeAnswer(word, 'meaning', true, false, start) };
    const rows = reviewSkillRows(w, 'meaning');
    expect(rows.map((r) => r.skill)).toEqual(['meaning', 'listening', 'writing', 'speaking']);
    expect(rows[0].points).toBe(25);
    expect(rows[0].active).toBe(true);
    expect(rows[1].active).toBe(false);
  });

  it('notes Off for Speaking and No audio for Listening', () => {
    setSpeakingOff(['German']);
    const rows = reviewSkillRows({ ...word, audio: [] });
    expect(rows.find((r) => r.skill === 'speaking')?.note).toBe('Off');
    expect(rows.find((r) => r.skill === 'listening')?.note).toBe('No audio');
  });

  it('shows the Meaning needed while a skill is locked', () => {
    const rows = reviewSkillRows(word);
    expect(rows.find((r) => r.skill === 'writing')?.note).toBe('50%');
  });
});

describe('reviewSkillRows locked', () => {
  it('marks a skill locked until Meaning reaches its mark', () => {
    const rows = reviewSkillRows({ language: 'German', pronunciation: 'x', contexts: [{ context: 'a b' }], audio: [{}] });
    expect(rows.find((r) => r.skill === 'listening')?.locked).toBe(true);
    expect(rows.find((r) => r.skill === 'meaning')?.locked).toBe(false);
  });
});
