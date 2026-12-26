import { useEffect } from 'react';
import { Platform } from 'react-native';
import { Colors } from '../constants/theme';
import { shortcutHint, shortcutOf } from '../utils/webShortcuts';

/** Hints show this long after Alt goes down, so Alt Tab doesn't flash them */
const HINT_DELAY = 150;

const isTyping = (target: EventTarget | null) => !!(target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]');

/** Whether a control can be pressed now: shown, on top (not on a screen behind, nor under a dialog) and on */
function pressable(el: HTMLElement): boolean {
  if (el.closest('[aria-disabled="true"]')) return false;
  const { left, top, width, height } = el.getBoundingClientRect();
  if (!width || !height) return false;
  // A faded button (the reader's menus hidden) takes no pointer, yet its key still works
  const own = el.style.getPropertyValue('pointer-events');
  el.style.setProperty('pointer-events', 'auto', 'important');
  const hit = document.elementFromPoint(left + width / 2, top + height / 2);
  el.style.setProperty('pointer-events', own);
  return !!hit && el.contains(hit);
}

const marked = (selector: string) => Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(pressable);
const withKey = (key: string) => marked('[data-shortcut]').filter((el) => el.dataset.shortcut === key);

/** Presses the control with this key, opening the ⋮ menu that holds it if need be. False when there's none */
function press(key: string): boolean {
  // Two Esc controls (a screen's back arrow, the panel's ✕): the one drawn last is the nearer
  const found = withKey(key);
  const el = key === 'Esc' ? found[found.length - 1] : found[0];
  if (el) {
    el.click();
    return true;
  }
  const menu = marked('[data-shortcut-menu]').find((m) => m.dataset.shortcutMenu?.split(' ').includes(key));
  if (!menu) return false;
  menu.click();
  // The menu takes a moment to open
  let tries = 10;
  const inside = () => {
    const item = withKey(key)[0];
    if (item) item.click();
    else if (--tries) setTimeout(inside, 50);
  };
  setTimeout(inside, 50);
  return true;
}

function drawHints(layer: HTMLElement, mac: boolean) {
  layer.textContent = '';
  const add = (el: HTMLElement, text: string) => {
    const { right, top } = el.getBoundingClientRect();
    const hint = document.createElement('div');
    hint.textContent = text;
    hint.dataset.testid = 'shortcut-hint';
    hint.style.cssText = `position:fixed;left:${right}px;top:${Math.max(top, 9)}px;transform:translate(-75%,-50%);background:${Colors.warning};color:#1a1400;font:700 12px/16px system-ui,sans-serif;padding:1px 5px;border-radius:5px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.6)`;
    layer.appendChild(hint);
  };
  for (const el of marked('[data-shortcut]')) add(el, shortcutHint(el.dataset.shortcut!, mac));
  for (const el of marked('[data-shortcut-menu]')) add(el, el.dataset.shortcutMenu!.split(' ').map((k) => shortcutHint(k, mac)).join(' '));
}

/**
 * Web keyboard shortcuts (LYR-474), mounted once. Holding Alt / ⌥ shows each control's key over it; Alt plus the
 * key presses it. They pause while typing, since Option types special characters.
 */
export function useWebShortcuts() {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const mac = /Mac|iPhone|iPad/.test(navigator.platform);
    let layer: HTMLElement | null = null;
    let delay: ReturnType<typeof setTimeout> | undefined;
    let redraw: ReturnType<typeof setInterval> | undefined;

    const hide = () => {
      clearTimeout(delay);
      clearInterval(redraw);
      delay = undefined;
      layer?.remove();
      layer = null;
    };
    const show = () => {
      layer = document.createElement('div');
      layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647';
      document.body.appendChild(layer);
      drawHints(layer, mac);
      // A key pressed with Alt still down can change the screen
      redraw = setInterval(() => layer && drawHints(layer, mac), 250);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Alt') {
        if (e.ctrlKey || e.metaKey || isTyping(e.target)) return;
        e.preventDefault();
        if (delay === undefined && !layer) delay = setTimeout(show, HINT_DELAY);
        return;
      }
      if (e.key === 'Escape') {
        const field = e.target as HTMLElement;
        // Esc leaves a text box first, unless the box (a search) used it
        if (isTyping(field)) setTimeout(() => !e.defaultPrevented && field.blur?.());
        return;
      }
      if (!e.altKey || e.repeat || isTyping(e.target)) return;
      const key = shortcutOf(e);
      if (!key || !press(key)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key !== 'Alt') return;
      // Alt let go alone would open the browser's menu on Windows and Linux
      e.preventDefault();
      hide();
    };
    // Esc not used by a search, a menu or a dialog goes back or closes
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.repeat || isTyping(e.target)) return;
      if (press('Esc')) e.preventDefault();
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keydown', onEscape);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', hide);
    return () => {
      hide();
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keydown', onEscape);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', hide);
    };
  }, []);
}
