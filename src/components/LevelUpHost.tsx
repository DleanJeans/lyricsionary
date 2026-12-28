import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, PanResponder, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import AppModal from './AppModal';
import Animated, { FadeIn, FadeOutUp, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getFlagForLanguage } from '../constants/languages';
import { Colors, Radius, ui } from '../constants/theme';
import { fillsScreen, levelUpShown, loadReachedLevels, useLevelUps, watchWaitingLevelUps } from '../services/levelUps';
import { CEFR_LEVELS, cefrColor, cefrScale, PRE_A1 } from '../utils/cefr';
import { gradientStyle } from '../utils/gradientStyle';
import { headerTop } from '../utils/headerTop';
import { leadRow, levelNumber, levelUpText, type LevelUp } from '../utils/levelUps';
import { mixColors } from '../utils/mixColors';
import { SKILL_ICONS, SKILL_NAMES, type Skill } from '../utils/skills';
import { Burst, Confetti, Piece } from './Celebration';
import { CefrPill } from './CefrLevel';
import { LevelBadge, levelConfetti, Wave } from './LevelUp';
import SwipeBack from './SwipeBack';
import { Text } from './Text';

/** Over every screen: a skill's new level drops in as a banner, the average's fills the screen with a staircase (LYR-580) */
export default function LevelUpHost() {
  const up = useLevelUps((s) => s.current);
  const reduced = useReducedMotion();
  useEffect(() => {
    void loadReachedLevels();
    return watchWaitingLevelUps();
  }, []);
  useEffect(() => {
    if (up) AccessibilityInfo.announceForAccessibility?.(levelUpText(up).title);
  }, [up]);
  // The banner stays here while there's none, so the last one can slide out
  return (
    <>
      <LevelBanner up={up && !fillsScreen(up) ? up : null} reduced={reduced} />
      {up && fillsScreen(up) ? <LevelStairs key={`${up.language}-${leadRow(up).level}`} up={up} reduced={reduced} onClose={() => levelUpShown(up)} /> : null}
    </>
  );
}

const BADGE = 52;
/** The bar fills, then the badge turns */
const TURN = 880;
const BANNER_TOTAL = 2700;
const BANNER_STAYS = 5000;

function LevelBanner({ up, reduced }: { up: LevelUp | null; reduced: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.over} pointerEvents="box-none">
      {up ? (
        <Animated.View key={`${up.language}-${up.rows.map((r) => r.skill + r.level).join()}`} entering={reduced ? FadeIn.duration(250) : undefined} exiting={FadeOutUp.duration(240)} style={[styles.bannerSpot, { top: headerTop(insets.top, 8) }]} pointerEvents="box-none">
          <Banner up={up} reduced={reduced} />
        </Animated.View>
      ) : null}
    </View>
  );
}

function Banner({ up, reduced }: { up: LevelUp; reduced: boolean }) {
  const { width } = useWindowDimensions();
  const [place, setPlace] = useState<{ x: number; y: number } | null>(null);
  const close = () => levelUpShown(up);
  useEffect(() => {
    const timer = setTimeout(close, BANNER_STAYS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Swiped up it goes, as a tap does
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy < -6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderRelease: (_, g) => { if (g.dy < -6) close(); },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const { level, from, had } = leadRow(up);
  const color = cefrColor(level);
  const text = levelUpText(up);
  const need = cefrScale(up.language).words[levelNumber(level) - 1];
  // Once it turned
  const settled = (
    <>
      <Text style={styles.bannerTitle}>{text.title}</Text>
      <Text style={styles.bannerDetail}>{text.detail}</Text>
    </>
  );
  const card = (
    <Pressable style={styles.banner} onPress={close} accessibilityRole="button" accessibilityLabel={`${text.title}. ${text.detail}. Close`}>
      {reduced ? <View style={[styles.bannerEdge, { borderColor: color }]} /> : <Piece total={BANNER_TOTAL} style={[styles.bannerEdge, { borderColor: color }] as any} moves={[[TURN + 110, { o: 0 }], [TURN + 260, { o: 1 }]]} />}
      <View style={{ width: BADGE, height: BADGE }}>
        {reduced ? (
          <LevelBadge level={level} size={BADGE} />
        ) : (
          <>
            <Piece total={BANNER_TOTAL} style={StyleSheet.absoluteFill as object} moves={[[TURN - 120, { s: 1, sx: 1, o: 1 }, 'ease-in-out'], [TURN, { s: 0.86, sx: 1, o: 1 }], [TURN + 130, { s: 1.1, sx: 0.02, o: 1 }], [TURN + 140, { s: 1.1, sx: 0.02, o: 0 }]]}>
              <LevelBadge level={from} size={BADGE} />
            </Piece>
            <Piece total={BANNER_TOTAL} moves={[[TURN + 129, { s: 1.1, sx: 0.02, o: 0 }], [TURN + 130, { s: 1.1, sx: 0.02, o: 1 }], [TURN + 290, { s: 1.3, sx: 1, o: 1 }, 'ease-in-out'], [TURN + 520, { s: 1, sx: 1, o: 1 }]]}>
              <LevelBadge level={level} size={BADGE} />
            </Piece>
          </>
        )}
      </View>
      <View style={styles.bannerText}>
        {reduced ? (
          settled
        ) : (
          <>
            <Piece total={BANNER_TOTAL} moves={[[TURN + 170, { y: 8, o: 0 }], [TURN + 410, { y: 0, o: 1 }]]}>
              {settled}
            </Piece>
            <Piece total={BANNER_TOTAL} style={styles.bannerOpening} moves={[[TURN + 90, { o: 1 }], [TURN + 180, { o: 0 }]]}>
              <Text style={styles.bannerTitle}>{text.opening}</Text>
              <FillBar color={cefrColor(from)} />
              <Text style={styles.bannerSmall}>{`${had.toLocaleString('en-US')} / ${need.toLocaleString('en-US')} words to ${level}`}</Text>
            </Piece>
          </>
        )}
      </View>
    </Pressable>
  );
  if (reduced) return <View style={styles.bannerWidth}>{card}</View>;
  return (
    <>
      <View style={styles.bannerWidth} onLayout={(e) => { const { x, y } = e.nativeEvent.layout; setPlace((p) => p ?? { x: x + 12 + BADGE / 2, y: y + 12 + BADGE / 2 }); }} {...swipe.panHandlers}>
        <Piece total={BANNER_TOTAL} touches moves={[[0, { y: -130, o: 0 }], [260, { y: 6, o: 1 }, 'ease-in-out'], [400, { y: 0, o: 1 }]]}>
          {card}
        </Piece>
      </View>
      {place ? (
        <View style={styles.bannerFx} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Wave total={BANNER_TOTAL} at={TURN + 180} x={place.x} y={place.y} size={BADGE} radius={14} color={color} to={1.9} />
          <Burst total={BANNER_TOTAL} at={TURN + 180} x={place.x} y={place.y} r={50} color={color} dots={9} />
          <Confetti x={place.x} y={place.y} width={width} at={TURN + 180} total={BANNER_TOTAL} up={0.2} colors={levelConfetti(level)} />
        </View>
      ) : null}
    </>
  );
}

/** The old level's bar filling its last bit. It grows from its left end, so it moves by half of what it's short of */
function FillBar({ color }: { color: string }) {
  const [width, setWidth] = useState(0);
  return (
    <View style={styles.bar} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width ? <Piece total={BANNER_TOTAL} style={{ height: 6, borderRadius: 3, backgroundColor: color }} moves={[[400, { x: -width * 0.035, sx: 0.93 }, 'ease-in-out'], [TURN - 40, { x: 0, sx: 1 }]]} /> : null}
    </View>
  );
}

const STEPS = [PRE_A1, ...CEFR_LEVELS];
const STAIRS_TOTAL = 3700;
const JUMP = 1020;
const LAND = 1500;
const FLAG = 42;

/** A piece that stands still when motion is reduced */
function Move({ still, ...piece }: React.ComponentProps<typeof Piece> & { still: boolean }) {
  return still ? <View style={piece.style}>{piece.children}</View> : <Piece {...piece} />;
}

/** The average's new level over the whole screen: the language's flag hops up onto its step */
function LevelStairs({ up, reduced, onClose }: { up: LevelUp; reduced: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  // Android opens the window without the system's bars and stretches it right after, so the first size isn't the one
  const settling = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(settling.current), []);
  const text = levelUpText(up);
  return (
    <AppModal visible transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={onClose}>
      <SwipeBack onBack={onClose}>
        <Pressable style={styles.stairs} onPress={onClose} onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          clearTimeout(settling.current);
          settling.current = setTimeout(() => setSize({ width, height }), 90);
        }} accessibilityRole="button" accessibilityLabel={`${text.title}. ${text.detail}. Continue`}>
          {size ? <Stairs up={up} still={reduced} width={size.width} height={size.height} top={insets.top} bottom={insets.bottom} /> : null}
        </Pressable>
      </SwipeBack>
    </AppModal>
  );
}

function Stairs({ up, still, width, height, top, bottom }: { up: LevelUp; still: boolean; width: number; height: number; top: number; bottom: number }) {
  const { level, from } = leadRow(up);
  const color = cefrColor(level);
  const text = levelUpText(up);
  const to = levelNumber(level);
  const was = levelNumber(from);
  const all = Math.min(width, 480) - 32;
  const left = (width - all) / 2;
  const step = all / STEPS.length;
  const base = height - bottom - 84;
  // Lower steps and a smaller level where the screen is short, e.g. a phone on its side
  const rise = Math.max(8, Math.min(33, (base - top - 250) / STEPS.length));
  const big = Math.max(48, Math.min(104, (base - top) * 0.2));
  const tall = (i: number) => 18 + i * rise;
  const x = (i: number) => left + step * (i + 0.5);
  const y = (i: number) => base - tall(i) - FLAG / 2;
  const dx = x(to) - x(was);
  const dy = y(to) - y(was);
  const skills = up.rows.filter((r) => r.skill !== 'average');
  const spot = still ? to : was;
  return (
    <>
      <Move still={still} total={STAIRS_TOTAL} style={[StyleSheet.absoluteFill, gradientStyle(Platform.OS, `linear-gradient(to bottom, ${mixColors(Colors.background, color, 0.42)} 0%, ${Colors.background} 55%)`)] as any} moves={[[LAND, { o: 0 }], [LAND + 400, { o: 1 }]]} />
      {STEPS.map((name, i) => {
        const h = tall(i);
        const reached = i <= to;
        const label = (own: string) => <Text style={[styles.stepText, i === 0 && styles.stepGround, { color: own }]}>{name}</Text>;
        const filled = <View style={[StyleSheet.absoluteFill, { backgroundColor: cefrColor(name) }]}><View style={styles.stepLight} /></View>;
        return (
          <Move still={still} key={name} total={STAIRS_TOTAL} style={[styles.step, { left: left + step * i + 1.5, width: step - 3, top: base - h, height: h }] as any} moves={[[160 + i * 55, { y: h + 30, o: 0 }], [500 + i * 55, { y: 0, o: 1 }]]}>
            {i === to && !still ? (
              <>
                {label(Colors.textMuted)}
                <Piece total={STAIRS_TOTAL} style={StyleSheet.absoluteFill as object} moves={[[LAND, { y: h / 2, sy: 0.01, o: 0 }], [LAND + 10, { y: h / 2, sy: 0.02, o: 1 }], [LAND + 300, { y: 0, sy: 1, o: 1 }]]}>
                  {filled}
                </Piece>
                <Piece total={STAIRS_TOTAL} style={StyleSheet.absoluteFill as object} moves={[[LAND + 160, { o: 0 }], [LAND + 320, { o: 1 }]]}>
                  {label(Colors.background)}
                </Piece>
              </>
            ) : (
              <>
                {reached ? filled : null}
                {label(reached ? Colors.background : Colors.textMuted)}
              </>
            )}
          </Move>
        );
      })}
      {still ? null : (
        <>
          <Wave total={STAIRS_TOTAL} at={LAND} x={x(to)} y={y(to)} size={44} radius={22} color={color} to={2.4} />
          <Burst total={STAIRS_TOTAL} at={LAND} x={x(to)} y={base - tall(to)} r={44} color={color} dots={10} />
        </>
      )}
      <Move
        still={still}
        total={STAIRS_TOTAL}
        style={[styles.flag, { left: x(spot) - FLAG / 2, top: y(spot) - FLAG / 2, borderColor: color }] as any}
        moves={[
          [640, { s: 0, o: 0 }],
          [820, { s: 1.12, o: 1 }, 'ease-in-out'],
          [900, { s: 1, o: 1 }],
          [JUMP - 60, { y: 3, sx: 1.14, sy: 0.84, o: 1 }],
          [JUMP + 20, { x: dx * 0.12, y: dy * 0.35 - 24, sx: 0.92, sy: 1.1, r: 6, o: 1 }],
          [JUMP + 240, { x: dx * 0.55, y: dy - 46, r: 12, o: 1 }, 'ease-in'],
          [LAND, { x: dx, y: dy, o: 1 }],
          [LAND + 80, { x: dx, y: dy + 4, sx: 1.2, sy: 0.8, o: 1 }, 'ease-in-out'],
          [LAND + 300, { x: dx, y: dy, o: 1 }],
        ]}
      >
        <Text style={styles.flagText}>{getFlagForLanguage(up.language)}</Text>
      </Move>
      <View style={[styles.lead, { left: left + 8, width: all - 16, top: top + 28 }]}>
        <Move still={still} total={STAIRS_TOTAL} style={styles.leadLevel} moves={[[LAND + 20, { s: 1.9, o: 0 }], [LAND + 260, { s: 0.94, o: 1 }, 'ease-in-out'], [LAND + 430, { s: 1, o: 1 }]]}>
          <Text style={[styles.big, { color, fontSize: big, lineHeight: big * 1.08 }]}>{level}</Text>
        </Move>
        <Move still={still} total={STAIRS_TOTAL} moves={[[LAND + 260, { y: 12, o: 0 }], [LAND + 500, { y: 0, o: 1 }]]}>
          <Text style={styles.leadTitle}>{text.title}</Text>
          <Text style={styles.leadDetail}>{text.detail}</Text>
        </Move>
        {skills.length ? (
          <Move still={still} total={STAIRS_TOTAL} style={styles.leadSkills} moves={[[LAND + 560, { y: 10, o: 0 }], [LAND + 800, { y: 0, o: 1 }]]}>
            {skills.map((r) => (
              <View key={r.skill} style={styles.leadSkill}>
                <Ionicons name={SKILL_ICONS[r.skill as Skill] as any} size={14} color={Colors.primaryLight} />
                <Text style={styles.leadSkillText}>{SKILL_NAMES[r.skill as Skill]}</Text>
                <CefrPill level={r.level} small />
              </View>
            ))}
          </Move>
        ) : null}
      </View>
      {still ? null : (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Confetti x={x(to)} y={y(to)} width={width} at={LAND + 20} total={STAIRS_TOTAL} colors={levelConfetti(level)} />
        </View>
      )}
      <Move still={still} total={STAIRS_TOTAL} style={[styles.go, { left, width: all, bottom: bottom + 16 }] as any} moves={[[LAND + 500, { o: 0 }], [LAND + 760, { o: 1 }]]}>
        <View style={ui.button}>
          <Text style={ui.buttonText}>Continue</Text>
        </View>
      </Move>
    </>
  );
}

const styles = StyleSheet.create({
  over: { ...StyleSheet.absoluteFillObject, zIndex: 50, elevation: 50 },
  bannerSpot: { position: 'absolute', left: 8, right: 8, alignItems: 'center' },
  bannerWidth: { width: '100%', maxWidth: 420 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 76, padding: 12, paddingRight: 14, borderRadius: Radius.dialog, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceLight, elevation: 10, shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  bannerEdge: { position: 'absolute', left: -1, right: -1, top: -1, bottom: -1, borderRadius: Radius.dialog, borderWidth: 1.5 },
  // Tall enough for either of its two texts
  bannerText: { flex: 1, minHeight: 50, justifyContent: 'center' },
  bannerOpening: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'center', gap: 5 },
  bannerTitle: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: Colors.text },
  bannerDetail: { marginTop: 2, fontSize: 13, lineHeight: 18, color: Colors.textSecondary },
  bannerSmall: { fontSize: 12, lineHeight: 15, color: Colors.textSecondary },
  bannerFx: { ...StyleSheet.absoluteFillObject, zIndex: 1 },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: 'rgba(255, 255, 255, 0.1)' },
  stairs: { flex: 1, overflow: 'hidden', backgroundColor: Colors.background },
  step: { position: 'absolute', overflow: 'hidden', alignItems: 'center', borderTopLeftRadius: 9, borderTopRightRadius: 9, backgroundColor: Colors.surfaceLight },
  stepLight: { height: 5, backgroundColor: 'rgba(255, 255, 255, 0.35)' },
  stepText: { alignSelf: 'center', marginTop: 9, fontSize: 14, lineHeight: 18, fontWeight: '700', textAlign: 'center' },
  stepGround: { marginTop: 1, fontSize: 11, lineHeight: 16 },
  flag: { position: 'absolute', width: FLAG, height: FLAG, borderRadius: FLAG / 2, borderWidth: 3, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.background },
  flagText: { fontSize: 20, lineHeight: 26, textAlign: 'center' },
  lead: { position: 'absolute' },
  leadLevel: { alignSelf: 'flex-start', transformOrigin: 'left center' },
  big: { fontWeight: '700' },
  leadTitle: { fontSize: 25, lineHeight: 31, fontWeight: '700', color: Colors.text },
  leadDetail: { marginTop: 4, fontSize: 14, lineHeight: 19, color: Colors.textSecondary },
  leadSkills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  leadSkill: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 34, paddingHorizontal: 10, borderRadius: 17, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  leadSkillText: { fontSize: 12, color: Colors.text },
  go: { position: 'absolute' },
});
