import { afterEach, describe, expect, it } from 'vitest';
import { canHear, setDeviceVoices } from '../src/utils/voiceAvailable';
import { availableTypes, countsSkill, type SkillWord } from '../src/utils/skills';
import { reviewSkillRows } from '../src/utils/reviewSkillRows';

// LYR-320: a word with no recording is heard by the device's voice, so it has Listening
const word: SkillWord = { language: 'French', audio: [], contexts: [{ context: 'Le voisin chante', definition: 'neighbor' }] } as never;
const note = () => reviewSkillRows(word).find((r) => r.skill === 'listening')?.note;

describe('Listening without a recording', () => {
  afterEach(() => setDeviceVoices(null));

  it('counts and offers listening quizzes when the device has a voice', () => {
    setDeviceVoices([{ language: 'fr-FR' }]);
    expect(countsSkill(word, 'listening')).toBe(true);
    expect(note()).not.toBe('No audio');
    expect(availableTypes(word).some((t) => t.needs.includes('audio'))).toBe(true);
  });

  it('gives a voice that lists nothing a try', () => {
    setDeviceVoices([]);
    expect(canHear(word)).toBe(true);
  });

  it('stays No audio with no voice for the language, or no text-to-speech', () => {
    for (const voices of [[{ language: 'de-DE' }], null]) {
      setDeviceVoices(voices);
      expect(countsSkill(word, 'listening')).toBe(false);
      expect(note()).toBe('No audio');
      expect(availableTypes(word).some((t) => t.needs.includes('audio'))).toBe(false);
    }
  });
});
