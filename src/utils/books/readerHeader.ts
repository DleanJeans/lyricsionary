/**
 * Whether a book's title fits beside the Read screen's pills (LYR-214): in at most two lines, with no word
 * wider than the room, so a long word is never broken in the middle ("ess entiellement"). Estimated from the
 * text's length, since web can't report how text wraps; a title that doesn't fit takes the whole row and the
 * pills move under it, beside the author.
 */
export function titleFitsBeside(title: string, room: number, fontSize: number, fontScale = 1): boolean {
  if (room <= 0) return false;
  const size = fontSize * fontScale;
  const words = title.trim().split(/\s+/);
  const longest = Math.max(0, ...words.map((w) => w.length));
  // A long word's bold letters are about 0.58 of the size each; a line of mixed letters about 0.55 each
  if (longest * size * 0.58 > room) return false;
  return Math.ceil((title.trim().length * size * 0.55) / room) <= 2;
}

/** Room left for the title beside the cover and the pills, from the whole header row's width */
export const TITLE_COVER_WIDTH = 34;
export const TITLE_GAP = 10;
export const PILLS_WIDTH = 3 * 44 + 2 * 6;
/** pills: how many pills the header shows (listen, search, pick, settings, hide menus, and versions for a book that has them, LYR-217) */
export const titleRoomBeside = (rowWidth: number, pills = 5) => rowWidth - TITLE_COVER_WIDTH - (pills * 44 + (pills - 1) * 6) - 2 * TITLE_GAP;

/** What Android Back does on the Read screen (LYR-214): the topmost thing open closes first, else back to Books */
export function readerBackStep(s: { listenOpen?: boolean; timerOpen?: boolean; settingsOpen: boolean; settingsClosing: boolean; selected: boolean; footnote?: boolean; uiHidden?: boolean; markMode: boolean; searchOpen: boolean }): 'listen' | 'timer' | 'settings' | 'word' | 'footnote' | 'menus' | 'pick' | 'search' | 'books' {
  if (s.listenOpen) return 'listen';
  if (s.timerOpen) return 'timer';
  if (s.settingsOpen && !s.settingsClosing) return 'settings';
  if (s.selected) return 'word';
  if (s.footnote) return 'footnote';
  // Hidden menus come back before anything else is left (LYR-214)
  if (s.uiHidden) return 'menus';
  if (s.markMode) return 'pick';
  if (s.searchOpen) return 'search';
  return 'books';
}

/** The Read header's cover when shown in full (beside the title) and as the mini-cover (LYR-227): the mini one is as tall as a pill (32) and keeps the cover's 52:74 shape */
export const COVER_FULL_WIDTH = TITLE_COVER_WIDTH;
export const PILL_HEIGHT = 32;
export function coverBox(mini: number): { width: number; height: number; scale: number } {
  // Runs inside useAnimatedStyle on the UI thread: without this, Android throws on the Read screen's first
  // frame (a non-worklet function called on the UI thread) and the crash screen takes the app's place (LYR-232)
  'worklet';
  const fullH = Math.round((COVER_FULL_WIDTH * 74) / 52);
  const miniScale = PILL_HEIGHT / fullH;
  const scale = 1 + (miniScale - 1) * mini;
  return { width: COVER_FULL_WIDTH * scale, height: fullH * scale, scale };
}

/** An icon pill of the Read header: 44 wide, narrower (down to 30) when the row has no room for all of them (LYR-252) */
export const HEADER_PILL = { width: 44, minWidth: 30, flexShrink: 1, paddingHorizontal: 0 } as const;

/** Room the timer's pill takes, up to "1h 25m" */
const TIMER_WIDTH = 100;
/** The version's quick pill: its flag and two lines */
const QUICK_WIDTH = 66;
/** Least room for the chapter select beside the pills: its arrows and a short name on two lines */
const CHAPTER_ROOM = 240;
const PILL_GAP = 6;

/**
 * Where the Read header's parts go (LYR-443). `beside`: the pills sit at the right of the title and the chapter
 * select, else they go in a row of their own under them. `timer`: in the pills' row, or at the end of the chapter's
 * when that row has no room for it.
 */
export function readerHeaderLayout(o: { width: number; title: string; icons: number; quick: boolean; mini: boolean; fontScale?: number }): { beside: boolean; timer: 'pills' | 'chapter' } {
  const quick = o.quick ? QUICK_WIDTH + PILL_GAP : 0;
  const timer = TIMER_WIDTH * (o.fontScale ?? 1) + PILL_GAP;
  const pills = o.icons * HEADER_PILL.width + (o.icons - 1) * PILL_GAP + quick;
  const cover = o.mini ? coverBox(1).width : TITLE_COVER_WIDTH;
  const fits = (taken: number) => {
    const room = o.width - cover - 2 * TITLE_GAP - taken;
    return room >= CHAPTER_ROOM && (o.mini || titleFitsBeside(o.title, room, 20, o.fontScale));
  };
  if (fits(pills + timer)) return { beside: true, timer: 'pills' };
  // The mini-cover's header is one row or two, so its chapter never shares the pills' column
  if (!o.mini && fits(pills)) return { beside: true, timer: 'chapter' };
  const narrowest = o.icons * HEADER_PILL.minWidth + (o.icons - 1) * PILL_GAP + quick;
  return { beside: false, timer: narrowest + timer <= o.width ? 'pills' : 'chapter' };
}

/** An icon pill on a phone's chapter row when full width pills leave the chapter's name too little room */
export const PHONE_NARROW_PILL = 36;
/** The chapter's arrows, and the least room for its button (name, chevron and padding) at font scale 1 */
const ARROWS_WIDTH = 56;
const NAME_ROOM = 104;

/** Versions, pick words and hide menus. `pickAbove`: pick words is in the glass row at the top instead (LYR-566) */
const phoneIcons = (o: { versions: boolean; pickAbove?: boolean }) => (o.versions ? 1 : 0) + (o.pickAbove ? 0 : 1) + 1;

/**
 * A phone's third Read header row (LYR-494): the chapter, then versions, the quick pill, pick words and hide menus.
 * `beside`: they share the row, the pills `pill` wide; else the pills go on their own line under the chapter.
 */
export function phoneReaderPills(o: { width: number; versions: boolean; quick: boolean; pickAbove?: boolean; fontScale?: number }): { beside: boolean; pill: number } {
  const icons = phoneIcons(o);
  const room = (pill: number) => o.width - (icons * pill + (icons - 1) * PILL_GAP + (o.quick ? QUICK_WIDTH + PILL_GAP : 0)) - PILL_GAP;
  const needed = ARROWS_WIDTH + NAME_ROOM * (o.fontScale ?? 1);
  for (const pill of [HEADER_PILL.width, PHONE_NARROW_PILL]) if (room(pill) >= needed) return { beside: true, pill };
  return { beside: false, pill: HEADER_PILL.width };
}

/** A chapter button's own room around its name: padding, gap and chevron */
const NAME_PADDING = 40;

/** How wide the Read header's book title and chapter name can be, which decides when they're shortened (LYR-517) */
export function readerNameRoom(o: { width: number; wide: boolean; mini: boolean; versions: boolean; quick: boolean; pickAbove?: boolean; fontScale?: number }): { title: number; chapter: number } {
  const scale = o.fontScale ?? 1;
  const timer = TIMER_WIDTH * scale;
  const row = o.width - ARROWS_WIDTH - NAME_PADDING;
  // A wide page's title can take the whole row, with the pills under it
  if (o.wide) return { title: o.width - TITLE_COVER_WIDTH - 2 * TITLE_GAP, chapter: row };
  const title = o.width - TITLE_COVER_WIDTH - 2 * TITLE_GAP - timer;
  // The shrunk header has the chapter beside the mini-cover and the timer
  if (o.mini) return { title, chapter: row - coverBox(1).width - 2 * TITLE_GAP - timer };
  const phone = phoneReaderPills(o);
  if (!phone.beside) return { title, chapter: row };
  const icons = phoneIcons(o);
  const pills = icons * phone.pill + (icons - 1) * PILL_GAP + (o.quick ? QUICK_WIDTH + PILL_GAP : 0);
  return { title, chapter: row - pills - PILL_GAP };
}
