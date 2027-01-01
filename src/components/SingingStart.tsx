import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SINGING_START_MAX, formatSongTime } from '../utils/timeScroll';
import SliderTrack from './SliderTrack';
import SpotifyButton from './SpotifyButton';
import { Text } from './Text';
import { Colors } from '../constants/theme';

/**
 * Where the singing starts, for lyrics that scroll by the song's time (LYR-662): slid to, nudged by a
 * second, or taken from where the player is as the singing comes in.
 */
export default function SingingStart({ value, onChange, positionAt }: { value: number; onChange: (seconds: number) => void; positionAt: (at: number) => number | null }) {
  // Saved once the finger lifts, not at every step of a drag
  const [dragged, setDragged] = useState<number | null>(null);
  const shown = dragged ?? value;
  const max = Math.max(SINGING_START_MAX, value);
  // The button counts along with the song
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  const position = positionAt(now);
  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Text style={styles.label}>Singing starts at</Text>
        <Text style={styles.label}>{formatSongTime(shown)}</Text>
      </View>
      <View style={styles.row}>
        <View style={styles.step}>
          <SpotifyButton outline label="-1s" accessibilityLabel="One second earlier" onPress={() => onChange(Math.max(0, value - 1))} />
        </View>
        <SliderTrack
          style={styles.slider}
          position={Math.min(1, shown / max)}
          onSlide={(at) => setDragged(Math.round(at * max))}
          onRelease={() => {
            setDragged((seconds) => {
              if (seconds !== null) onChange(seconds);
              return null;
            });
          }}
          label="Singing starts at, in seconds"
          min={0}
          max={max}
          value={shown}
        />
        <View style={styles.step}>
          <SpotifyButton outline label="+1s" accessibilityLabel="One second later" onPress={() => onChange(value + 1)} />
        </View>
      </View>
      {position !== null && (
        <View style={styles.row}>
          <SpotifyButton
            outline
            icon="checkmark-circle-outline"
            label={`Singing starts now (${formatSongTime(position / 1000)})`}
            // The moment of the press, not of the last count
            onPress={() => onChange((positionAt(Date.now()) ?? position) / 1000)}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8, borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 10 },
  head: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { fontSize: 14, fontWeight: '800', color: Colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  step: { flexDirection: 'row', width: 46 },
  slider: { flex: 1 },
});
