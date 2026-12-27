import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({ OS: 'android' }));
const dismiss = vi.hoisted(() => vi.fn());
vi.mock('react-native', () => ({ Platform: platform, Keyboard: { dismiss } }));

import { closeQuizKeyboard, quizKeyboardType } from '../src/utils/quizKeyboard';

describe('the keyboard for typed answers (LYR-574)', () => {
  it('is visible password on Android where plain letters and the accent keys are enough', () => {
    for (const language of ['English', 'en', 'French', 'fr', 'German', 'Vietnamese']) {
      expect(quizKeyboardType(language)).toBe('visible-password');
    }
  });

  it('stays the usual one for other writing systems and an unknown language', () => {
    for (const language of ['Korean', 'Russian', 'Japanese', 'Chinese', '']) expect(quizKeyboardType(language)).toBeUndefined();
  });

  it('stays the usual one off Android', () => {
    platform.OS = 'ios';
    expect(quizKeyboardType('French')).toBeUndefined();
    platform.OS = 'android';
  });

  it.each(['WordQuiz', 'LineTypingQuiz', 'Dictation'])('is asked for by %s, whose accent keys follow the cursor', (name) => {
    const source = readFileSync(`src/components/${name}.tsx`, 'utf8');
    expect(source).toContain('keyboardType={quizKeyboardType(');
    expect(source).toContain('onSelectionChange={onSelectionChange}');
    expect(source).toContain('cursor={cursor} />');
  });

  it('closes on Check on Android, in every typing quiz', () => {
    closeQuizKeyboard();
    expect(dismiss).toHaveBeenCalledTimes(1);
    platform.OS = 'web';
    closeQuizKeyboard();
    expect(dismiss).toHaveBeenCalledTimes(1);
    platform.OS = 'android';
    for (const name of ['WordQuiz', 'LineTypingQuiz', 'Dictation']) {
      expect(readFileSync(`src/components/${name}.tsx`, 'utf8')).toContain('closeQuizKeyboard();');
    }
  });

  it('has the accent keys on phones too', () => {
    const keys = readFileSync('src/components/AccentKeys.tsx', 'utf8');
    expect(keys).not.toContain("Platform.OS !== 'web' || keys.length === 0");
    expect(keys).toContain('input?.setSelection?.(next.cursor, next.cursor)');
  });
});
