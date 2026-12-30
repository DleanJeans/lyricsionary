import { useEffect, useRef, type RefObject } from 'react';
import { Platform, type View } from 'react-native';
import { enterReplays, replayTarget, spaceReplays, type ReplayPlace } from '../utils/replayKeys';

interface Target {
  place: ReplayPlace;
  node: () => HTMLElement | null;
  replay: () => void;
  /** Enter replays it too; pick quizzes with a Check step call replayListening() themselves */
  unanswered: () => boolean;
}

const targets: Target[] = [];

/** Hidden screens (display none, aria-hidden) and anything behind a dialog don't take keys */
function onScreen(target: Target): boolean {
  const node = target.node();
  if (!node || node.offsetParent === null || node.closest('[aria-hidden="true"]')) return false;
  const dialogs = Array.from(document.querySelectorAll('[aria-modal="true"]'));
  return !dialogs.length || dialogs.some((d) => d.contains(node));
}

const current = () => replayTarget(targets.filter(onScreen));

/** Plays the listening quiz on screen again, for a quiz that handles Enter itself */
export function replayListening() {
  current()?.replay();
}

/** A text box that can be typed in (an answered quiz's locked box can't) */
function isTyping(el: HTMLElement | null): boolean {
  if (!el) return false;
  if (el.isContentEditable) return true;
  return (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && !(el as HTMLInputElement).readOnly && !(el as HTMLInputElement).disabled;
}

const modified = (e: KeyboardEvent) => e.metaKey || e.ctrlKey || e.altKey || e.shiftKey;

// Captured, so Space doesn't also press the button or option left focused, or scroll the page
function onSpace(e: KeyboardEvent) {
  if (!spaceReplays({ key: e.key, typing: isTyping(e.target as HTMLElement | null), modified: modified(e) })) return;
  const target = current();
  if (!target) return;
  e.preventDefault();
  e.stopPropagation();
  if (!e.repeat) target.replay();
}

function onEnter(e: KeyboardEvent) {
  if (e.key !== 'Enter') return;
  const el = e.target as HTMLElement | null;
  const typing = isTyping(el);
  const onButton = !!el?.closest?.('button, a, [role="button"]');
  const target = current();
  if (!target) return;
  const unanswered = target.unanswered();
  // After the other handlers, so an Enter one of them used (Next, say) isn't also a replay
  setTimeout(() => {
    if (enterReplays({ key: e.key, typing, modified: modified(e), onButton, unanswered, repeat: e.repeat, used: e.defaultPrevented })) target.replay();
  });
}

/** True where there's likely a keyboard to show a key hint for */
export const showsKeyHints = () => Platform.OS === 'web' && typeof window !== 'undefined' && (window.matchMedia?.('(pointer: fine)').matches ?? true);

/** Lets Space (and Enter, while `unanswered`) play this listening quiz again on web. Off without `place` */
export function useReplayKeys(ref: RefObject<View | null>, place: ReplayPlace | undefined, replay: () => void, unanswered = false) {
  const latest = useRef({ replay, unanswered });
  latest.current = { replay, unanswered };
  useEffect(() => {
    if (!place || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const target: Target = {
      place,
      node: () => ref.current as unknown as HTMLElement | null,
      replay: () => latest.current.replay(),
      unanswered: () => latest.current.unanswered,
    };
    if (!targets.length) {
      window.addEventListener('keydown', onSpace, true);
      window.addEventListener('keydown', onEnter);
    }
    targets.push(target);
    return () => {
      targets.splice(targets.indexOf(target), 1);
      if (!targets.length) {
        window.removeEventListener('keydown', onSpace, true);
        window.removeEventListener('keydown', onEnter);
      }
    };
  }, [place, ref]);
}
