import { Ionicons } from '@expo/vector-icons';
import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cubicBezier, useReducedMotion } from 'react-native-reanimated';
import { createStore, useStore as useZustand, type StoreApi } from 'zustand';
import { Colors } from '../constants/theme';
import type { WordEntry } from '../types';
import {
  celebrationFor,
  ART_MS,
  BOOK_LETTERS,
  bookLetters,
  BUBBLE_LETTERS,
  bubbleLetters,
  celebrationTimes,
  confetti,
  fallPoses,
  fitSize,
  FLY_MS,
  lettersOf,
  MAX_MEANING,
  PENCIL_MS,
  shortMeaning,
  STAGE_BACK_MS,
  STAGE_STAGGER_MS,
  stageMeaning,
  stillEarned,
  restingStyle,
  textWidth,
  track,
  WORD_MS,
  type Celebration,
  type CelebrationOrigin,
  type Pose,
  type StageWords,
} from '../utils/celebration';
import { SKILL_NAMES, SKILLS, type Skill } from '../utils/skills';
import { holdLevelUps } from '../utils/earnedPoints';
import PullDown from './PullDown';
import { REVEAL, REVEAL_MS } from './Reveal';
import { Text } from './Text';

/** Each skill's color while it's celebrated */
export const SKILL_COLORS: Record<Skill, string> = { meaning: Colors.primaryLight, listening: Colors.secondary, writing: Colors.warning, speaking: Colors.orange };
/** The solid icons, for a skill at 100% */
export const FULL_ICONS: Record<Skill, React.ComponentProps<typeof Ionicons>['name']> = { meaning: 'book', listening: 'ear', writing: 'pencil', speaking: 'mic' };
const CONFETTI_COLORS = [...SKILLS.map((s) => SKILL_COLORS[s]), Colors.success, Colors.white];

/** The bars are full at this point after an answer: the celebration starts from there */
const BARS_FULL_MS = REVEAL.fill + REVEAL_MS;
/** Points earned by saying it show in a row of their own, with no bars to wait for */
const SAID_WAIT_MS = 250;
/** A beat after flown points have filled the bars (LYR-635) */
const AFTER_FLIGHT_MS = 250;
/** A change of points this long after the answer isn't the answer's */
const ARMED_MS = 5000;

// Made when first used, so nothing runs as the app starts
let curves: { back: unknown; out: unknown } | undefined;
const ease = () => (curves ??= { back: cubicBezier(0.3, 1.6, 0.5, 1), out: cubicBezier(0.2, 0.8, 0.3, 1) });

export type Moves = [at: number, pose: Pose, easing?: unknown][];

/** One moving piece. Its moves are read once, so drawing the screen again never starts it over */
export const Piece = React.memo(
  function Piece({ total, moves, style, touches = false, children }: { total: number; moves: Moves; style?: object; /** What's in it can be pressed */ touches?: boolean; children?: React.ReactNode }) {
    const [anim] = useState(() => track(total, moves));
    const [resting] = useState(() => restingStyle(moves));
    return (
      <Animated.View pointerEvents={touches ? 'box-none' : 'none'} style={[style, resting, anim as object]}>
        {children}
      </Animated.View>
    );
  },
  () => true
);

/** Dots flying out in a ring: one piece that grows, not one for each dot */
export function Burst({ total, at, x, y, r, color, dots = 7 }: { total: number; at: number; x: number; y: number; r: number; color: string; dots?: number }) {
  return (
    <Piece total={total} style={{ position: 'absolute', left: x - r, top: y - r, width: r * 2, height: r * 2 }} moves={[[at, { s: 0.15, o: 0 }], [at + 60, { s: 0.35, o: 1 }], [at + 300, { s: 0.85, o: 1 }], [at + 480, { s: 1, o: 0 }]]}>
      {Array.from({ length: dots }, (_, i) => {
        const a = (i / dots) * Math.PI * 2 + 0.3;
        const size = i % 2 ? 4 : 5;
        return <View key={i} style={{ position: 'absolute', left: r + Math.cos(a) * r * 0.92 - size / 2, top: r + Math.sin(a) * r * 0.92 - size / 2, width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;
      })}
    </Piece>
  );
}

/** A unit's width on the stage; what it shows is placed from its middle */
const UNIT = 156;
const MID = UNIT / 2;
/** The unit's height, with the skill's name under it, and the icon's middle in it */
const UNIT_HEIGHT = 84;
const ICON_Y = 34;
const ICON = 40;

interface UnitProps {
  skill: Skill;
  word: string;
  meaning: string;
  total: number;
  /** When it starts and when the whole stage ends */
  start: number;
  end: number;
  /** The skill's own icon in its row, from the middle of this unit, that the big one grows out of and goes back to */
  home?: { x: number; y: number };
  /** Goes on into the word, so it doesn't go back to its row */
  flies: boolean;
  /** Three or four skills at once leave room for the icons only */
  iconOnly: boolean;
  /** With the skill's name under it */
  named: boolean;
}

/** Pages turn and the meaning rises out of the book */
function BookArt({ text, x, t, total }: { text: string; x: number; t: number; total: number }) {
  const size = fitSize(text, 98, 24);
  const letters = bookLetters(text);
  const color = SKILL_COLORS.meaning;
  let left = 0;
  return (
    <>
      {[0, 1, 2].map((i) => {
        const at = t + i * 130;
        return (
          <Piece key={i} total={total} style={[styles.page, { left: x, top: ICON_Y - 12, backgroundColor: i % 2 ? '#D9D5FF' : Colors.white }] as any} moves={[[at, { turn: 0, o: 0 }], [at + 60, { turn: -20, o: 0.95 }, 'ease-in-out'], [at + 330, { turn: -160, o: 0.95 }], [at + 390, { turn: -178, o: 0 }]]} />
        );
      })}
      <Burst total={total} at={t + 120} x={x} y={ICON_Y - 10} r={30} color={color} />
      {letters ? (
        <View style={[styles.textRow, { left: x + 28, top: ICON_Y - size * 0.65 }]}>
          {letters.map((letter, i) => {
            const at = t + BOOK_LETTERS.at + i * BOOK_LETTERS.each;
            const dx = -left - 26;
            left += textWidth(letter, size);
            return (
              <Piece key={i} total={total} moves={[[at, { x: dx, y: 6, r: -40, s: 0.1, o: 0 }, ease().out], [at + 200, { x: dx * 0.45, y: -22, r: -12, s: 0.8, o: 1 }, 'ease-in-out'], [at + BOOK_LETTERS.takes, { x: 0, y: 0, r: 0, s: 1, o: 1 }]]}>
                <Text style={[styles.artText, { fontSize: size, color }]}>{letter}</Text>
              </Piece>
            );
          })}
        </View>
      ) : text && text.length <= MAX_MEANING ? (
        <Piece total={total} style={[styles.block, { left: x + 26, top: ICON_Y - 24 }] as any} moves={[[t + 140, { x: -30, y: 4, s: 0.2, o: 0 }, ease().back], [t + 560, { x: 0, y: 0, s: 1, o: 1 }]]}>
          <Text style={[styles.blockText, { color }]}>{text}</Text>
        </Piece>
      ) : null}
    </>
  );
}

const WAVE = [18, 30, 20, 34, 24, 15, 26, 11];

/** The sound wave ripples and runs into the ear */
function EarArt({ x, t, total }: { x: number; t: number; total: number }) {
  const color = SKILL_COLORS.listening;
  return (
    <>
      {[0, 1].map((i) => (
        <Piece key={i} total={total} style={[styles.ring, { left: x - 32, top: ICON_Y - 32, borderColor: color }] as any} moves={[[t + i * 260, { s: 1.12, o: 0 }], [t + i * 260 + 200, { s: 0.8, o: 0.8 }, 'ease-in'], [t + i * 260 + 500, { s: 0.3, o: 0 }]]} />
      ))}
      {WAVE.map((h, i) => {
        const at = t + (WAVE.length - 1 - i) * 20;
        const run = 830 + i * 24;
        const left = 32 + i * 10;
        return (
          <Piece
            key={i}
            total={total}
            style={{ position: 'absolute', left: x + left, top: ICON_Y - h / 2, width: 5, height: h, borderRadius: 3, backgroundColor: color }}
            moves={[[at, { sy: 0.02, x: 0, o: 0 }, 'ease-in-out'], [at + run * 0.18, { sy: 1.15, o: 1 }, 'ease-in-out'], [at + run * 0.36, { sy: 0.4, o: 1 }, 'ease-in-out'], [at + run * 0.54, { sy: 1.1, o: 1 }, 'ease-in-out'], [at + run * 0.68, { sy: 0.6, o: 1 }, 'ease-in'], [at + run, { sy: 0.15, x: -left, o: 0 }]]}
          />
        );
      })}
    </>
  );
}

/** How wide the written word is, and where it starts */
const written = (word: string) => {
  const size = fitSize(word, 112, 25);
  const width = size ? Math.min(114, textWidth(word, size)) : 100;
  return { size, width, left: MID - width / 2 - 6 };
};

/** Letters appear under the pencil's tip, then a line under them */
function PencilArt({ word, t, total }: { word: string; t: number; total: number }) {
  const { size, width, left } = written(word);
  const letters = size ? lettersOf(word) : null;
  const color = SKILL_COLORS.writing;
  return (
    <>
      <View style={[styles.textRow, { left, top: ICON_Y - (size || 14) * 0.65 }]}>
        {(letters ?? [word]).map((letter, i, all) => {
          const at = t + 40 + (i * 560) / all.length;
          return (
            <Piece key={i} total={total} moves={[[at, { y: 4, s: 0.7, o: 0 }], [at + (all.length > 1 ? 110 : 500), { y: 0, s: 1, o: 1 }]]}>
              <Text style={[styles.artText, styles.italic, { fontSize: size || 13, color }, !size && styles.narrow]}>{letter}</Text>
            </Piece>
          );
        })}
      </View>
      {/* Grows from its left end: a line half as far left as it is short */}
      <Piece total={total} style={{ position: 'absolute', left, top: ICON_Y + 17, width, height: 3, borderRadius: 2, backgroundColor: color }} moves={[[t + 740, { x: -width / 2, sx: 0.01, o: 0 }, 'ease-in-out'], [t + 741, { x: -width / 2, sx: 0.01, o: 1 }, 'ease-in-out'], [t + PENCIL_MS, { x: 0, sx: 1, o: 1 }]]} />
    </>
  );
}

/** Rings go out of the mic and the word comes out in a bubble */
function MicArt({ word, x, t, total }: { word: string; x: number; t: number; total: number }) {
  const color = SKILL_COLORS.speaking;
  const size = fitSize(word, 92, 18);
  const letters = bubbleLetters(word);
  return (
    <>
      {[0, 1].map((i) => (
        <Piece key={i} total={total} style={[styles.ring, { left: x - 32, top: ICON_Y - 32, borderColor: color }] as any} moves={[[t + i * 260, { s: 0.35, o: 0 }], [t + i * 260 + 20, { s: 0.37, o: 0.9 }], [t + i * 260 + 540, { s: 1.15, o: 0 }]]} />
      ))}
      <Burst total={total} at={t + 130} x={x + 28} y={ICON_Y} r={26} color={color} />
      <Piece total={total} style={[styles.bubbleSpot, { left: x + 28 }] as any} moves={[[t + 120, { x: -26, s: 0.05, r: -14, o: 0 }], [t + 340, { x: 2, s: 1.1, r: 3, o: 1 }, 'ease-in-out'], [t + 480, { x: 0, s: 1, r: 0, o: 1 }]]}>
        <View style={styles.bubble}>
          <View style={styles.bubbleTail} />
          {letters ? (
            letters.map((letter, i) => (
              <Piece key={i} total={total} moves={[[t + BUBBLE_LETTERS.at + i * BUBBLE_LETTERS.each, { y: 0 }, 'ease-in-out'], [t + BUBBLE_LETTERS.at + BUBBLE_LETTERS.takes / 2 + i * BUBBLE_LETTERS.each, { y: -5 }, 'ease-in-out'], [t + BUBBLE_LETTERS.at + BUBBLE_LETTERS.takes + i * BUBBLE_LETTERS.each, { y: 0 }]]}>
                <Text style={[styles.bubbleText, { fontSize: size }]}>{letter}</Text>
              </Piece>
            ))
          ) : (
            <Text style={[styles.bubbleText, styles.bubbleLong]}>{word}</Text>
          )}
        </View>
      </Piece>
    </>
  );
}

/** The big icon's own moves while its skill plays, from where it stands */
function iconMoves(skill: Skill, t: number, word: string, iconOnly: boolean): Moves {
  if (skill === 'writing' && !iconOnly) {
    const { width } = written(word);
    const moves: Moves = [];
    for (let k = 0; k <= 8; k++) moves.push([t + 20 + k * 70, { x: 12 + (width * k) / 8, y: -14 + (k % 2 ? -3 : 3) }, 'linear']);
    // Back to the start of the word, then along under it
    return [...moves, [t + 620, { x: width + 12, y: -11 }, 'ease-in-out'], [t + 740, { x: 14, y: 3 }, 'ease-in-out'], [t + PENCIL_MS, { x: width + 16, y: 3 }]];
  }
  if (skill === 'listening' || skill === 'writing') return [[t + 70, { s: 1 }, 'ease-in-out'], [t + 230, { r: -9, s: 1.06 }, 'ease-in-out'], [t + 400, { r: 7, s: 1.1 }, 'ease-in-out'], [t + 560, { r: -5, s: 1.08 }, 'ease-in-out'], [t + 780, { r: 0, s: 1.22 }, 'ease-in-out'], [t + 940, { s: 1 }]];
  if (skill === 'speaking') return [[t, { s: 1 }, 'ease-in-out'], [t + 150, { s: 1.22 }, 'ease-in-out'], [t + 310, { s: 1 }, 'ease-in-out'], [t + 460, { s: 1.14 }, 'ease-in-out'], [t + 620, { s: 1 }]];
  return [[t, { s: 1 }, 'ease-in-out'], [t + 200, { y: 3, sx: 1.12, sy: 0.94 }, 'ease-in-out'], [t + 420, { s: 1 }]];
}

/** Where the big icon stands in its unit, from the left */
const iconX = (skill: Skill, word: string, iconOnly: boolean) => (iconOnly ? MID : skill === 'writing' ? written(word).left - 2 : MID - 48);

/** How big the units are in a box and where their tops go: the icon line sits on its middle, or a little above it with the name under it */
function unitPlace(width: number, height: number, n: number) {
  // A low row (Said it) has no room for the name: only what's on the icon line shows, as big as fits
  const low = height < 60;
  const scale = Math.min(1, height / (low ? 46 : 68), width / n / (n > 2 ? 64 : UNIT));
  return { low, scale, top: low ? height / 2 - ICON_Y * scale : Math.max(0, (height - 68 * scale) / 2) - (ICON_Y - 28) * scale };
}

/** Where a skill's big icon is as the stage ends, in the box it plays over */
function endsAt(skill: Skill, i: number, n: number, word: string, width: number, height: number) {
  const { scale, top } = unitPlace(width, height, n);
  const moves = iconMoves(skill, 0, word, n > 2);
  const last = moves[moves.length - 1][1];
  return { x: (width * (i + 0.5)) / n + (iconX(skill, word, n > 2) - MID + (last.x ?? 0)) * scale, y: top + (ICON_Y + (last.y ?? 0)) * scale };
}

/** One skill on the stage: its icon grows out of its row, does its thing and goes back */
function Unit({ skill, word, meaning, total, start, end, home, flies, iconOnly, named }: UnitProps) {
  const color = SKILL_COLORS[skill];
  const x = iconX(skill, word, iconOnly);
  const t = start + ART_MS;
  const from: Pose = home ? { x: home.x - (x - MID), y: home.y, s: 0.4 } : { s: 0.4 };
  const own = iconMoves(skill, t, word, iconOnly);
  const last = own[own.length - 1][1];
  const icon: Moves = [
    [start, { ...from, o: 0 }],
    [start + 8, { ...from, o: 1 }, ease().back],
    [start + 228, { x: 0, y: 0, s: 1, o: 1 }],
    ...own.map(([at, pose, easing]) => [at, { o: 1, ...pose }, easing] as Moves[number]),
    [end, { ...last, o: 1 }, 'ease-in-out'],
    flies ? [end + 160, { ...last, o: 0 }] : [end + STAGE_BACK_MS, { ...from, o: home ? 1 : 0 }],
  ];
  // What isn't the icon goes as the stage ends
  const gone: Moves = [[0, { o: 1 }], [end, { o: 1 }], [end + 130, { o: 0 }]];
  return (
    <View style={styles.unit}>
      <Piece total={total} style={StyleSheet.absoluteFill as object} moves={gone}>
        {iconOnly ? null : skill === 'meaning' ? <BookArt text={shortMeaning(meaning)} x={x} t={t} total={total} /> : skill === 'listening' ? <EarArt x={x} t={t} total={total} /> : skill === 'writing' ? <PencilArt word={word} t={t} total={total} /> : <MicArt word={word} x={x} t={t} total={total} />}
        {named ? (
        <Piece total={total} style={styles.caption} moves={[[start + 300, { y: 5, o: 0 }], [start + 520, { y: 0, o: 1 }]]}>
          <Text style={styles.captionText}>
            {iconOnly ? '' : `${SKILL_NAMES[skill]} `}
            <Text style={[styles.captionText, { color }]}>100%</Text>
          </Text>
        </Piece>
        ) : null}
      </Piece>
      <Piece total={total} style={[styles.icon, { left: x - ICON / 2, top: ICON_Y - ICON / 2 }] as any} moves={icon}>
        <Ionicons name={FULL_ICONS[skill]} size={ICON} color={color} />
      </Piece>
    </View>
  );
}

export type Box = { x: number; y: number; width: number; height: number };
export const measure = (node: View | null | undefined) =>
  new Promise<Box | null>((done) => {
    if (!node?.measureInWindow) return done(null);
    node.measureInWindow((x, y, width, height) => done(width > 0 && height > 0 ? { x, y, width, height } : null));
  });
const middle = (b: Box) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

export type SkillIcons = Partial<Record<Skill, View | null>>;

/**
 * The skills that got to 100%, playing side by side over the box this is drawn in. It takes no touches and no
 * space. `icons` are the skills' own in their rows; without them the big ones pop up in place.
 */
export const SkillStage = React.memo(function SkillStage({ skills, word, meaning, icons, box, flies = false }: { skills: Skill[]; word: string; meaning?: string; icons?: React.RefObject<SkillIcons>; /** Given the box it plays over, for where the icons fly on from */ box?: React.RefObject<View | null>; flies?: boolean }) {
  const root = useRef<View>(null);
  const [place, setPlace] = useState<{ height: number; width: number; homes: Partial<Record<Skill, { x: number; y: number }>> } | null>(null);
  useEffect(() => {
    let off = false;
    void Promise.all([measure(root.current), ...skills.map((s) => measure(icons?.current?.[s]))]).then(([box, ...found]) => {
      if (off || !box) return;
      const homes: Partial<Record<Skill, { x: number; y: number }>> = {};
      skills.forEach((s, i) => {
        const home = found[i];
        if (!home) return;
        const m = middle(home);
        homes[s] = { x: m.x - (box.x + (box.width * (i + 0.5)) / skills.length), y: m.y - box.y };
      });
      setPlace({ height: box.height, width: box.width, homes });
    });
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { stageEnd } = celebrationTimes({ skills, word: false, text: word, meaning });
  const total = stageEnd + STAGE_BACK_MS;
  const iconOnly = skills.length > 2;
  const { low, scale, top } = unitPlace(place?.width ?? UNIT, place?.height ?? UNIT_HEIGHT, skills.length);
  return (
    <View ref={(node) => { root.current = node; if (box) box.current = node; }} collapsable={false} style={styles.stage} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {place
        ? skills.map((skill, i) => {
            const home = place.homes[skill];
            return (
              <View key={skill} style={[styles.slot, { left: (place.width * (i + 0.5)) / skills.length - MID, top: top - (UNIT_HEIGHT * (1 - scale)) / 2, transform: [{ scale }] }]}>
                <Unit skill={skill} word={word} meaning={meaning ?? ''} total={total} start={i * STAGE_STAGGER_MS} end={stageEnd} home={home ? { x: home.x / scale, y: (home.y - top) / scale - ICON_Y } : undefined} flies={flies} iconOnly={iconOnly} named={!low} />
              </View>
            );
          })
        : null}
    </View>
  );
});

/** What the stage covers fades out for it and comes back as it ends. Its children stay as they are */
export function CoveredByStage({ playing, style, children }: { /** What's on it now */ playing: (StageWords & { skills: Skill[] }) | null; style?: object; children: React.ReactNode }) {
  const anim = useMemo(() => {
    if (!playing) return null;
    const { stageEnd } = celebrationTimes({ ...playing, word: false });
    return track(stageEnd + STAGE_BACK_MS, [[0, { o: 1 }], [160, { o: 0 }], [stageEnd + 40, { o: 0 }], [stageEnd + STAGE_BACK_MS, { o: 1 }]]);
  }, [playing]);
  return <Animated.View style={[style, anim as object]}>{children}</Animated.View>;
}

/** Confetti thrown from a point, falling over a width */
export function Confetti({ x, y, width, at = 0, total = WORD_MS, up = 1, colors = CONFETTI_COLORS }: { /** Six of them */ colors?: string[]; x: number; y: number; width: number; at?: number; total?: number; up?: number }) {
  const [pieces] = useState(() => confetti());
  return (
    <>
      {pieces.map((p, i) => (
        <Piece key={i} total={total} style={{ position: 'absolute', left: x, top: y, width: p.size, height: p.dot ? p.size : p.size * 1.7, borderRadius: p.dot ? p.size / 2 : 1.5, backgroundColor: colors[p.color] }} moves={fallPoses({ ...p, up: p.up * up }, 8 + p.to * (width - 16) - x, at) as Moves} />
      ))}
    </>
  );
}

/** The whole word at 100%: its skills fly out of the panel into the word on the answer card, then confetti */
function WordFlight({ flight }: { flight: { icons: { skill: Skill; x: number; y: number; big: boolean }[]; word: Box; width: number } }) {
  const { icons, word, width } = flight;
  const total = FLY_MS + WORD_MS;
  const n = icons.length;
  return (
    <>
      {icons.map(({ skill, x, y, big }, i) => {
        const tx = word.x + (word.width * (i + 0.5)) / n;
        const ty = word.y + word.height / 2;
        const side = i % 2 ? 46 : -46;
        const at = i * 80;
        return (
          <React.Fragment key={skill}>
            <Piece
              total={total}
              style={[styles.icon, { left: tx - ICON / 2, top: ty - ICON / 2 }] as any}
              moves={[
                [at, { x: x - tx, y: y - ty, s: big ? 1 : 0.4, o: 0 }],
                [at + 20, { x: x - tx, y: y - ty, s: big ? 1 : 0.4, o: 1 }, 'ease-in'],
                [at + 330, { x: Math.max(20 - tx, Math.min(width - 20 - tx, (x - tx) * 0.55 + side)), y: (y - ty) * 0.5, s: 0.95, r: side / 3, o: 1 }, 'ease-out'],
                [at + 610, { x: 0, y: 0, s: 0.3, o: 0.9 }],
                [at + 640, { x: 0, y: 0, s: 0.2, o: 0 }],
              ]}
            >
              <Ionicons name={FULL_ICONS[skill]} size={ICON} color={SKILL_COLORS[skill]} />
            </Piece>
            <Burst total={total} at={at + 600} x={tx} y={ty} r={28} color={SKILL_COLORS[skill]} />
          </React.Fragment>
        );
      })}
      <Confetti x={word.x + word.width / 2} y={word.y + word.height / 2} width={width} at={FLY_MS} total={total} />
    </>
  );
}

interface Active extends Celebration {
  key: number;
  entryId: string;
  origin: CelebrationOrigin;
  /** The word itself */
  text: string;
  meaning?: string;
}

interface StageState {
  active: Active | null;
  /** The skills are playing now */
  playing: boolean;
  /** They have played: the panel shows them as full, and can go */
  done: boolean;
  /** The skills have reached the word: its letters and score light up */
  lit: boolean;
}

const RESTING: StageState = { active: null, playing: false, done: false, lit: false };

/** A review's stage. Its moments live in a store of their own, so only the pieces that show them are drawn again, not the whole review */
interface Stage {
  store: StoreApi<StageState>;
  /** Where the pieces fly from and to: the panel's icons, the box the skills play over, and the word */
  icons: React.RefObject<SkillIcons>;
  box: React.RefObject<View | null>;
  word: React.RefObject<View | null>;
  /** Says that points are about to be earned over what `base` has: the change that follows is celebrated */
  arm: (origin: CelebrationOrigin, base: WordEntry | null | undefined) => void;
  /** What changes from here on wasn't earned, e.g. set by hand in Look up */
  disarm: () => void;
  /** While points are still flying to the skills (LYR-635), nothing is celebrated */
  hold: (held: boolean) => void;
  /** For what draws the word's new score, before it's on screen: the old one is held from the first frame */
  check: (entry?: WordEntry) => void;
}

const CelebrationContext = createContext<Stage | null>(null);
/** The review's stage, without following what happens on it */
export const useStage = () => useContext(CelebrationContext);
const NO_STAGE = createStore<StageState>(() => RESTING);
/** What is being celebrated right now, for the pieces that show it */
export const useCelebrating = () => useZustand(useStage()?.store ?? NO_STAGE);

/**
 * A review's celebrations. Points count only when an answer (or saying the word or its line) announced them with
 * `arm`, so a level set by hand in Look up, or a word changed by a sync, never sets one off.
 */
export function useCelebrations(shown: WordEntry | null, questionKey: string): Stage {
  const reduced = useReducedMotion();
  const icons = useRef<SkillIcons>({});
  const box = useRef<View | null>(null);
  const word = useRef<View | null>(null);
  const latest = useRef({ shown, reduced });
  latest.current = { shown, reduced };
  const [show] = useState(() => {
    const store = createStore<StageState>(() => RESTING);
    let timers: ReturnType<typeof setTimeout>[] = [];
    let armed: { origin: CelebrationOrigin; base: WordEntry; until: number } | null = null;
    let held = false;
    const stop = () => {
      timers.forEach(clearTimeout);
      timers = [];
      if (store.getState().active) store.setState(RESTING, true);
    };
    const play = (active: Active, wait: number) => {
      const { stageEnd, hit, end } = celebrationTimes(active);
      timers = [
        setTimeout(() => store.setState({ playing: true }), wait),
        setTimeout(() => store.setState({ playing: false, done: true }), wait + stageEnd + STAGE_BACK_MS),
        ...(active.word ? [setTimeout(() => store.setState({ lit: true }), wait + hit)] : []),
        setTimeout(stop, wait + end + 60),
      ];
    };
    const start = (active: Active) => {
      stop();
      store.setState({ ...RESTING, active }, true);
      // While points are flying, the old score is held but nothing plays yet
      if (!held) play(active, active.origin === 'answer' ? BARS_FULL_MS : SAID_WAIT_MS);
    };
    const check = (now = latest.current.shown) => {
      if (!now || !armed) return;
      const { base, until, origin } = armed;
      if (base.id !== now.id || Date.now() > until) {
        armed = null;
        return;
      }
      const found = celebrationFor(base, now);
      if (!found) return;
      armed = null;
      if (!latest.current.reduced) start({ ...found, key: Date.now(), entryId: now.id, origin, text: now.word, meaning: stageMeaning(now) });
    };
    return {
      store,
      stop,
      check,
      arm: (origin: CelebrationOrigin, base: WordEntry | null | undefined) => {
        if (!base) return;
        armed = { origin, base, until: Date.now() + ARMED_MS };
        check();
      },
      disarm: () => {
        armed = null;
      },
      // The answered card asks for a check before the flights start, so one already waiting to play is put off too
      hold: (now: boolean) => {
        held = now;
        const { active, playing, done } = store.getState();
        if (!active || playing || done) return check();
        timers.forEach(clearTimeout);
        timers = [];
        // The bars have filled by the time the flights end
        if (!held) play(active, AFTER_FLIGHT_MS);
      },
    };
  });
  // Next is never held back: another question ends it before it's drawn
  useLayoutEffect(() => {
    show.disarm();
    return show.stop;
  }, [questionKey, show]);
  useEffect(() => {
    show.check();
    // Don't count: the points are gone, and so is what celebrated them
    const { active } = show.store.getState();
    if (active && shown?.id === active.entryId && !stillEarned(active, shown)) show.stop();
  }, [shown, show]);
  return useMemo(() => ({ store: show.store, icons, box, word, arm: show.arm, disarm: show.disarm, hold: show.hold, check: show.check }), [show]);
}

/** Whether the skills panel stays up: until the skills have played on it, even with the bonus Speaking quiz on screen */
export function usePanelHeld(): boolean {
  const { active, done } = useCelebrating();
  return active?.origin === 'answer' && active.skills.length > 0 && !done;
}

export function CelebrationProvider({ stage, children }: { stage: Stage; children: React.ReactNode }) {
  return <CelebrationContext.Provider value={stage}>{children}</CelebrationContext.Provider>;
}

/** What a row says once the word (or its line) is said: Speaking plays over it when that took it to 100%, since the skills panel is away then */
export function SaidStage({ origin, style, children }: { origin: CelebrationOrigin; style: object; children: React.ReactNode }) {
  const stage = useStage();
  const { active, playing: now } = useCelebrating();
  const playing = active?.origin === origin && now && active.skills.length ? active : null;
  return (
    <>
      <CoveredByStage playing={playing} style={style}>
        {children}
      </CoveredByStage>
      {playing ? <SkillStage key={playing.key} skills={playing.skills} word={playing.text} meaning={playing.meaning} box={stage?.box} flies={playing.word} /> : null}
    </>
  );
}

/** An answer's rows outside the review's panel (Learn, a typed line, a guessed meaning): what they celebrate, once, as they first show it */
export function useTrackCelebration(from: WordEntry, entry: WordEntry, on: boolean, meaning?: string) {
  const reduced = useReducedMotion();
  const icons = useRef<SkillIcons>({});
  const [state, setState] = useState<{ active: Celebration & StageWords; part: 'wait' | 'skills' | 'word' } | null>(null);
  // Points that come later, or by hand, aren't this answer's
  const open = useRef(!reduced);
  useEffect(() => {
    const timer = setTimeout(() => { open.current = false; }, ARMED_MS);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (state && !stillEarned(state.active, entry)) setState(null);
    if (!on || !open.current) return;
    const found = celebrationFor(from, entry);
    if (!found) return;
    open.current = false;
    setState({ active: { ...found, text: entry.word, meaning }, part: 'wait' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry, on]);
  const active = state?.active ?? null;
  useEffect(() => {
    if (!active) return;
    const { stageEnd } = celebrationTimes(active);
    const skillsEnd = BARS_FULL_MS + stageEnd + STAGE_BACK_MS;
    // A new CEFR level comes after it (LYR-580)
    holdLevelUps(Date.now() + skillsEnd + (active.word ? WORD_MS : 0));
    const go = (part: 'skills' | 'word' | null) => () => setState((s) => (s?.active === active ? (part ? { active, part } : null) : s));
    const timers = [
      setTimeout(go('skills'), BARS_FULL_MS),
      setTimeout(go(active.word ? 'word' : null), skillsEnd),
      ...(active.word ? [setTimeout(go(null), skillsEnd + WORD_MS)] : []),
    ];
    return () => timers.forEach(clearTimeout);
  }, [active]);
  return {
    icons,
    /** The skills playing over the rows now */
    playing: active && active.skills.length && state!.part === 'skills' ? active : null,
    /** Not shown as full yet, since they're about to play */
    waiting: active && state!.part !== 'word' ? active.skills : [],
    word: !!active?.word && state!.part === 'word',
    byHand: () => { open.current = false; },
  };
}

/** The word's confetti where there's no answer card to fly into: out of the rows' own score */
export function TrackConfetti() {
  const [width, setWidth] = useState(0);
  return (
    <View style={styles.over} pointerEvents="none" onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {width ? <Confetti x={width / 2} y={20} width={width} up={0.6} /> : null}
    </View>
  );
}

/** Over the whole review, taking no touches: the skills flying into the word, and its confetti */
export function WordCelebration({ counted }: { /** The skills in the word's score, those switched off left out */ counted: Skill[] }) {
  const stage = useStage();
  const now = useCelebrating().active;
  const root = useRef<View>(null);
  const active = now?.word ? now : null;
  const [flight, setFlight] = useState<{ key: number; view: React.ComponentProps<typeof WordFlight>['flight'] } | null>(null);
  useEffect(() => {
    if (!active || !stage) return;
    let off = false;
    const start = (active.origin === 'answer' ? BARS_FULL_MS : SAID_WAIT_MS) + celebrationTimes(active).stageEnd;
    const timer = setTimeout(() => {
      void Promise.all([measure(root.current), measure(stage.word.current), measure(stage.box.current), ...counted.map((s) => measure(stage.icons.current[s]))]).then(([box, word, played, ...found]) => {
        if (off || !box) return;
        const at = (b: Box): Box => ({ ...b, x: b.x - box.x, y: b.y - box.y });
        const inView = (b: Box | null) => !!b && b.y >= box.y && b.y + b.height <= box.y + box.height - 40;
        // The word scrolled out of sight, as when it's said for Speaking: the row that says so takes its place
        const target = inView(word) ? word : active.origin !== 'answer' && inView(played) ? played : null;
        if (!target) return;
        const icons = counted.map((skill, i) => {
          const icon = found[i];
          // A skill that just played flies on from where it stood
          const k = active.skills.indexOf(skill);
          if (played && k >= 0 && inView({ ...played, height: 0 })) {
            const spot = endsAt(skill, k, active.skills.length, active.text, played.width, played.height);
            return { skill, x: at(played).x + spot.x, y: at(played).y + spot.y, big: true };
          }
          const from = icon && inView({ ...icon, height: 0 }) ? middle(at(icon)) : { x: (box.width * (i + 0.5)) / counted.length, y: box.height - 40 };
          return { skill, ...from, big: false };
        });
        setFlight({ key: active.key, view: { icons, word: at(target), width: box.width } });
      });
    }, start - 40);
    return () => {
      off = true;
      clearTimeout(timer);
      setFlight(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  return (
    <View ref={root} collapsable={false} style={styles.over} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {flight && active?.key === flight.key ? <WordFlight flight={flight.view} /> : null}
    </View>
  );
}

/** A frame growing out of the answer card as its word gets to 100% */
export function CardRings({ radius }: { radius: number }) {
  return (
    <>
      {[0, 170].map((at) => (
        <Piece key={at} total={900} style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: 2, borderColor: Colors.success }] as any} moves={[[at, { s: 1, o: 0 }], [at + 10, { s: 1, o: 0.9 }], [at + 620, { sx: 1.06, sy: 1.18, o: 0 }]]} />
      ))}
    </>
  );
}

/** Pops its children once, e.g. the score as it gets to 100% */
export function Pop({ children, style }: { children: React.ReactNode; style?: object }) {
  return (
    <Piece total={520} style={style} moves={[[0, { s: 1 }, 'ease-out'], [210, { s: 1.6, x: 6 }, 'ease-in-out'], [520, { s: 1, x: 0 }]]}>
      {children}
    </Piece>
  );
}

/** The word on the answer card with its letters hopping one after another in the skills' colors, or whole when it can't be taken apart */
export function HoppingWord({ word, style }: { word: string; style: object }) {
  const letters = lettersOf(word) ?? [word];
  const total = 640 + letters.length * 45;
  return (
    <View style={styles.hopRow} accessible accessibilityLabel={word}>
      {letters.map((letter, i) => {
        const color = SKILL_COLORS[SKILLS[Math.min(3, Math.floor((i / letters.length) * 4))]];
        const at = i * 45;
        return (
          <Piece key={i} total={total} moves={[[at, { y: 0, s: 1 }], [at + 240, { y: -11, s: letters.length > 1 ? 1.22 : 1.08 }, 'ease-in-out'], [at + 430, { y: 2, s: 1 }, 'ease-out'], [at + 600, { y: 0, s: 1 }]]}>
            <Text style={style}>{letter}</Text>
            {/* The color is a second letter fading in and out over it: changing a text's own color each frame costs a lot more */}
            <Piece total={total} style={StyleSheet.absoluteFill as object} moves={[[at, { o: 0 }], [at + 200, { o: 1 }], [at + 420, { o: 1 }], [at + 600, { o: 0 }]]}>
              <Text style={[style, { color }]}>{letter}</Text>
            </Piece>
          </Piece>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { ...StyleSheet.absoluteFillObject, zIndex: 2 },
  over: { ...StyleSheet.absoluteFillObject, zIndex: 5 },
  slot: { position: 'absolute', width: UNIT, height: UNIT_HEIGHT },
  unit: { width: UNIT, height: UNIT_HEIGHT },
  icon: { position: 'absolute', width: ICON, height: ICON, alignItems: 'center', justifyContent: 'center' },
  page: { position: 'absolute', width: 15, height: 22, borderTopRightRadius: 4, borderBottomRightRadius: 4, transformOrigin: 'left center' },
  ring: { position: 'absolute', width: 64, height: 64, borderRadius: 32, borderWidth: 2 },
  textRow: { position: 'absolute', flexDirection: 'row' },
  artText: { fontWeight: '700' },
  // A slanted letter leans past its own box, where Android cuts it off
  italic: { fontStyle: 'italic', paddingRight: 4, marginRight: -4 },
  // A phrase too long for one line wraps, in a size that still reads
  narrow: { width: 116, lineHeight: 16 },
  block: { position: 'absolute', width: 108, height: 48, justifyContent: 'center' },
  blockText: { fontSize: 13, lineHeight: 16, fontWeight: '700' },
  bubbleSpot: { position: 'absolute', top: 0, height: ICON_Y * 2, justifyContent: 'center' },
  bubble: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', minHeight: 32, paddingHorizontal: 11, borderRadius: 12, backgroundColor: SKILL_COLORS.speaking },
  bubbleTail: { position: 'absolute', left: -4, top: '50%', marginTop: -5, width: 10, height: 10, borderRadius: 2, backgroundColor: SKILL_COLORS.speaking, transform: [{ rotate: '45deg' }] },
  bubbleText: { fontWeight: '700', color: Colors.background },
  bubbleLong: { fontSize: 13, lineHeight: 16, maxWidth: 88 },
  caption: { position: 'absolute', left: 0, right: 0, top: ICON_Y + 23, alignItems: 'center' },
  captionText: { fontSize: 12, fontWeight: '700', color: Colors.textSecondary },
  hopRow: { flexDirection: 'row' },
});
