import type { CefrProgress } from './cefr';
import { answersToStep } from './levelReview';
import type { ReviewFirst } from './reviewQuiz';
import { SKILL_NAMES, SKILLS, type Skill } from './skills';

/** The room Review setup's two columns need (LYR-652): each as wide as a phone's, where Prioritize most and Recently saved fit one row */
export const SETUP_COLUMNS_MIN = 680;

/** Review setup's folded options as one line: "Meaning, Listening · Most seen · Oldest first" */
export function setupOptionsLabel(skills: readonly Skill[], most: ReviewFirst, saved: 'newest' | 'oldest'): string {
  const picked = SKILLS.filter((s) => skills.includes(s));
  const names = !picked.length ? 'No skill picked' : picked.length === SKILLS.length ? 'All skills' : picked.map((s) => SKILL_NAMES[s]).join(', ');
  return [names, `Most ${most}`, saved === 'newest' ? 'Newest first' : 'Oldest first'].join(' · ');
}

/**
 * What a ticked language's row says of its level: the next step as a pill and "655/700 words known", then
 * "45 words ≈ 180 quizzes", the right answers they take, as the Reach card counts them. Under its ring, what the
 * ring shows: "36%" and "to A2"
 */
export function levelDetails(p: CefrProgress): { step: string | null; words: string; left: string | null; percent: string; level: string | null } {
  const n = (count: number) => count.toLocaleString('en-US');
  const words = (count: number) => `${n(count)} ${count === 1 ? 'word' : 'words'}`;
  const step = p.step.goalLabel || null;
  const quizzes = answersToStep(p);
  return {
    step,
    words: step ? `${n(p.mastered)}/${words(p.step.goal)} known` : `${words(p.mastered)} known · Top level`,
    left: quizzes ? `${words(p.step.goal - p.mastered)} ≈ ${n(quizzes)} ${quizzes === 1 ? 'quiz' : 'quizzes'}` : null,
    // Rounded down, so it's never 100% before the level is reached
    percent: `${Math.floor(p.fraction * 100)}%`,
    level: p.next,
  };
}

/** What Start review asks, under its name: "10 words", "33 letters" or "10 words + 33 letters" */
export function startCountLabel(words: number, letters: number): string {
  const parts = [words ? `${words.toLocaleString('en-US')} ${words === 1 ? 'word' : 'words'}` : '', letters ? `${letters} ${letters === 1 ? 'letter' : 'letters'}` : ''];
  return parts.filter(Boolean).join(' + ');
}
