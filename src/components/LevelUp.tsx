import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { cefrColor } from '../utils/cefr';
import { leadRow, levelUpText, type LevelUp } from '../utils/levelUps';
import { mixColors } from '../utils/mixColors';
import { Burst, Confetti, measure, Piece, type Box, type Moves } from './Celebration';
import { Text } from './Text';

/**
 * What a new CEFR level looks like (LYR-580): its badge, its confetti, and the celebration over Review done's graph.
 * LevelUpHost has the banner and the staircase. All of it moves as Celebration's pieces do: only transforms and opacity.
 */

/** Confetti in the level's color, six as Confetti takes them */
export const levelConfetti = (level: string): string[] => {
  const color = cefrColor(level);
  return [color, mixColors(color, Colors.white, 0.45), Colors.white, Colors.primaryLight, color, mixColors(color, Colors.white, 0.45)];
};

/** The level on a square of its color */
export function LevelBadge({ level, size }: { level: string; size: number }) {
  const color = cefrColor(level);
  return (
    <View style={[styles.badge, { width: size, height: size, borderRadius: size * 0.26, borderColor: color, backgroundColor: mixColors(Colors.background, color, 0.28) }]}>
      <Text style={[styles.badgeText, { fontSize: size * 0.43, lineHeight: size * 0.56, color }]}>{level}</Text>
    </View>
  );
}

/** A frame that grows and fades from around a middle point */
export function Wave({ total, at, x, y, size, radius, color, to = 1.8 }: { total: number; at: number; x: number; y: number; size: number; radius: number; color: string; to?: number }) {
  return (
    <Piece total={total} style={[styles.wave, { left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: radius, borderColor: color }] as any} moves={[[at, { s: 1, o: 0 }], [at + 20, { s: 1, o: 0.9 }], [at + 560, { s: to, o: 0 }]]} />
  );
}

/** Over a review's graph: the badge comes off the level's line, stands over the graph and lands in the pill */
export const GRAPH_UP = { hit: 640, leaves: 2140, lands: 2570, total: 3300 };
const BADGE = 72;

/** The graph fades back while the badge is over it */
export const GRAPH_DIM: Moves = [[260, { o: 1 }], [520, { o: 0.2 }], [GRAPH_UP.leaves + 60, { o: 0.2 }], [GRAPH_UP.leaves + 380, { o: 1 }]];

export function GraphLevelUp({ up, graph, line, pill }: { up: LevelUp; /** Where these are on screen, measured as it starts; the line's name is missing when it's out of the graph */ graph: React.RefObject<View | null>; line: React.RefObject<View | null>; pill: React.RefObject<View | null> }) {
  const root = React.useRef<View>(null);
  const [place, setPlace] = useState<{ root: Box; graph: Box; line: Box; pill: Box } | null>(null);
  useEffect(() => {
    let off = false;
    void Promise.all([root, graph, line, pill].map((r) => measure(r.current))).then(([box, g, l, p]) => {
      if (off || !box || !g || !p) return;
      const at = (b: Box): Box => ({ ...b, x: b.x - box.x, y: b.y - box.y });
      const inGraph = at(g);
      setPlace({ root: box, graph: inGraph, line: l ? at(l) : { x: inGraph.x + 40, y: inGraph.y + 8, width: 16, height: 16 }, pill: at(p) });
    });
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <View ref={root} collapsable={false} style={styles.over} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {place ? <GraphPieces up={up} {...place} /> : null}
    </View>
  );
}

function GraphPieces({ up, root, graph, line, pill }: { up: LevelUp; root: Box; graph: Box; line: Box; pill: Box }) {
  const { level } = leadRow(up);
  const color = cefrColor(level);
  const { hit, leaves, lands, total } = GRAPH_UP;
  const x = graph.x + graph.width / 2;
  const y = graph.y + 50;
  const from = { x: line.x + line.width / 2 - x, y: line.y + line.height / 2 - y };
  const to = { x: pill.x + pill.width / 2 - x, y: pill.y + pill.height / 2 - y };
  return (
    <>
      <Piece total={total} style={[styles.frame, { width: root.width, height: root.height, borderColor: color }] as any} moves={[[hit - 20, { s: 1, o: 0 }], [hit + 40, { s: 1, o: 1 }], [hit + 700, { s: 1.05, o: 0 }]]} />
      <Confetti x={x} y={y} width={root.width} at={hit} total={total} up={0.75} colors={levelConfetti(level)} />
      <Burst total={total} at={hit} x={x} y={y} r={72} color={color} dots={9} />
      <Wave total={total} at={hit} x={x} y={y} size={BADGE} radius={18} color={color} />
      <Piece
        total={total}
        style={{ position: 'absolute', left: x - BADGE / 2, top: y - BADGE / 2 }}
        moves={[
          [200, { ...from, s: 0.3, o: 0 }],
          [230, { ...from, s: 0.3, o: 1 }, 'ease-in-out'],
          [400, { x: from.x * 0.75, y: from.y - 14, s: 0.55, r: -10, o: 1 }],
          [hit, { x: 0, y: 0, s: 1.18, r: 4, o: 1 }, 'ease-in-out'],
          [hit + 160, { x: 0, y: 0, s: 1, r: 0, o: 1 }],
          [leaves, { x: 0, y: 0, s: 1, r: 0, o: 1 }, 'ease-in'],
          [lands, { ...to, s: 0.3, r: 0, o: 1 }],
          [lands + 60, { ...to, s: 0.28, r: 0, o: 0 }],
        ]}
      >
        <LevelBadge level={level} size={BADGE} />
      </Piece>
      <Piece total={total} style={{ position: 'absolute', left: graph.x, width: graph.width, top: y + BADGE / 2 + 8, alignItems: 'center' }} moves={[[hit + 60, { y: 8, o: 0 }], [hit + 300, { y: 0, o: 1 }], [leaves, { y: 0, o: 1 }], [leaves + 140, { y: 0, o: 0 }]]}>
        <Text style={styles.caption}>{levelUpText(up).title}</Text>
      </Piece>
      <Burst total={total} at={lands} x={pill.x + pill.width / 2} y={pill.y + pill.height / 2} r={24} color={color} />
    </>
  );
}

const styles = StyleSheet.create({
  over: { ...StyleSheet.absoluteFillObject, zIndex: 5 },
  badge: { borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontWeight: '700', textAlign: 'center' },
  wave: { position: 'absolute', borderWidth: 3 },
  frame: { position: 'absolute', left: 0, top: 0, borderRadius: 12, borderWidth: 2 },
  caption: { fontSize: 16, lineHeight: 20, fontWeight: '700', color: Colors.text, textAlign: 'center' },
});
