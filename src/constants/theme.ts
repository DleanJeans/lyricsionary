import { StyleSheet } from 'react-native';

export const Fonts = {
  regular: 'GoogleSans',
  bold: 'GoogleSans-Bold',
};

export const Colors = {
  primary: '#6C5CE7',
  primaryLight: '#A29BFE',
  secondary: '#00CEC9',
  blue: '#3498DB',
  background: '#0F0F1A',
  surface: '#1A1A2E',
  surfaceLight: '#25253D',
  text: '#FFFFFF',
  textSecondary: '#A0A0B8',
  textMuted: '#6C6C80',
  border: '#2D2D44',
  danger: '#FF6B6B',
  dangerDark: '#E74C3C',
  success: '#00B894',
  warning: '#FDCB6E',
  white: '#FFFFFF',
  /** The frame around a selected word (LYR-463). Opaque, so frames that overlap don't show a brighter joint */
  selectionOutline: '#C3C3C7',
  // Mastery level colors
  masterySeen: '#FF6B6B',          // Red-orange
  masteryRecognized: '#FDCB6E',    // Yellow
  masteryRecalled: '#A3E635',      // Lime
  masteryKnown: '#00B894',         // Green
  spotify: '#1DB954',
  /** Something needs attention, e.g. no music service connected */
  orange: '#ff9f43',
};

export const getMasteryLevelColor = (level?: 'Seen' | 'Recognized' | 'Recalled' | 'Known'): string => {
  switch (level) {
    case 'Recognized':
      return Colors.masteryRecognized;
    case 'Recalled':
      return Colors.masteryRecalled;
    case 'Known':
      return Colors.masteryKnown;
    case 'Seen':
    default:
      return Colors.masterySeen;
  }
};

export const globalStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  screenPadding: {
    paddingHorizontal: 16,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: Colors.text,
  },
  bodyText: {
    fontSize: 16,
    color: Colors.text,
  },
  input: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: Colors.text,
    fontSize: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  button: {
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    flexDirection: 'row' as const,
    gap: 8,
  },
  buttonText: {
    color: Colors.white,
    fontSize: 16,
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.4,
  },
});

/**
 * One look per kind of element (LYR-183). Round pills are choices (switches, filter chips, tabs);
 * rounded rectangles (radius 12) are actions. Selected is always solid primary with white text;
 * a purple outline means "tap to act", a grey outline means "can be switched on".
 */
export const Radius = {
  chip: 16,
  button: 12,
  tile: 12,
  badge: 8,
  card: 14,
  dialog: 16,
  /** A box inside a card, e.g. Review setup's Skills group */
  group: 12,
};

/** The purple tint of a picked tile or box, and the fade of pressed and disabled controls */
export const Tint = { selected: 'rgba(108, 92, 231, 0.18)' };
export const Opacity = { pressed: 0.72, disabled: 0.4 };

export const ui = StyleSheet.create({
  /** Filter chip: also used for the Editor's translation and version tabs */
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: Radius.chip,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  chipTextOn: { color: Colors.white },
  /** Dashed "add" chip: nothing here yet, tap to add */
  addChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: Radius.chip,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.primary,
  },
  addText: { fontSize: 13, fontWeight: '600', color: Colors.primaryLight },
  /** Main action: 48 tall, for the one main button of a screen */
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 20,
    borderRadius: Radius.button,
    backgroundColor: Colors.primary,
  },
  buttonText: { fontSize: 16, fontWeight: '600', color: Colors.white },
  /** Main action inside a card: 36 tall */
  buttonCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: Radius.button,
    backgroundColor: Colors.primary,
  },
  buttonCompactText: { fontSize: 14, fontWeight: '600', color: Colors.white },
  /** Secondary action: purple outline, 40 tall */
  outlineButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: Radius.button,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  /** Secondary action, compact: 32 tall */
  outlineButtonCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 32,
    paddingHorizontal: 12,
    borderRadius: Radius.button,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  outlineText: { fontSize: 14, fontWeight: '600', color: Colors.primaryLight },
  outlineCompactText: { fontSize: 13, fontWeight: '600', color: Colors.primaryLight },
  /** A toggle button that is on: solid primary */
  buttonOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  /** Tappable tile or box */
  tile: { borderRadius: Radius.tile, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  tileOn: { borderColor: Colors.primary, backgroundColor: Tint.selected },
  /** Icon-only button inside a row or card; bare 44 IconButton is for headers and toolbars */
  iconRound: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surfaceLight },
  /** Count inside a chip or tab */
  count: { minWidth: 18, paddingHorizontal: 5, borderRadius: Radius.badge, backgroundColor: 'rgba(162, 155, 254, 0.18)', alignItems: 'center', justifyContent: 'center' },
  countOn: { backgroundColor: 'rgba(255, 255, 255, 0.22)' },
  countText: { fontSize: 11, fontWeight: '700', color: Colors.primaryLight },
  countTextOn: { color: Colors.white },
  /** Small status pill, e.g. Saved or a score; tint its background and text with the status colour */
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: Radius.badge },
  badgeText: { fontSize: 12, fontWeight: '700' },
  /** Group heading, e.g. SKILLS or PRIORITIZE MOST */
  sectionLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: Colors.textMuted },
  card: { backgroundColor: Colors.surface, borderRadius: Radius.card, borderWidth: 1, borderColor: Colors.border },
  dialog: { backgroundColor: Colors.surface, borderRadius: Radius.dialog, borderWidth: 1, borderColor: Colors.border },
  group: { backgroundColor: Colors.surfaceLight, borderRadius: Radius.group },
  pressed: { opacity: Opacity.pressed },
  disabled: { opacity: Opacity.disabled },
});
