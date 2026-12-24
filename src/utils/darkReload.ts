/**
 * Passed to every Updates.reloadAsync: without it expo-updates covers the restarting app with its own
 * reload screen, which is white with a blue spinner (LYR-250). The colors are Colors.background and
 * Colors.primary, written out so the crash screen can use this without the theme.
 */
export const DARK_RELOAD = { reloadScreenOptions: { backgroundColor: '#0F0F1A', spinner: { color: '#6C5CE7' } } };
