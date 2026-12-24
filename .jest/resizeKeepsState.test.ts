declare const require: (path: string) => any;
declare const __dirname: string;
const fs = require('fs');
const path = require('path');
import { drawerScreenOptions, linkingConfig } from '../src/navigation/layoutNav';

const read = (file: string) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

describe('resizing across the wide breakpoint keeps the app state', () => {
  it('renders one navigator tree for every width, not a bare tab navigator on wide screens', () => {
    const src = read('src/navigation/AppNavigator.tsx');
    const body = src.slice(src.indexOf('export default function AppNavigator'));
    expect(body).not.toMatch(/if \(isWide\)/);
    expect(body).toContain('<Drawer.Navigator');
  });

  it('keeps the drawer out of the way on wide layouts and usable on phones', () => {
    expect(drawerScreenOptions(true)).toMatchObject({ swipeEnabled: false, drawerStyle: { width: 0 } });
    expect(drawerScreenOptions(false)).toMatchObject({ swipeEnabled: true, drawerStyle: { width: 280 } });
  });

  it('keeps Learn\'s lyrics (and the review in them) in one place in the tree on both layouts', () => {
    const src = read('src/screens/LearnScreen.tsx');
    expect(src).not.toContain('/* ── Narrow: stacked ── */');
    expect(src).toContain('isWide ? learnSplitStyles.left : styles.narrowLeft');
  });

  it('web addresses stay /learn and /words now that the tabs always sit inside the drawer', () => {
    // An empty path for the drawer's screen leaves it out of the address (no /Tabs/ in front)
    expect(linkingConfig.screens.Tabs.path).toBe('');
    expect(linkingConfig.screens.Tabs.screens).toMatchObject({ Learn: { path: 'learn/:songId?/:slug?' }, Words: 'words' });
    expect(read('App.tsx')).toContain('config: linkingConfig');
  });
});
