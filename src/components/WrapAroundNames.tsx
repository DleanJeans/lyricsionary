import React, { useState } from 'react';
import { LayoutChangeEvent, NativeSyntheticEvent, StyleSheet, TextLayoutEventData, TextStyle, View } from 'react-native';
import { Text } from './Text';

type Line = { y: number; height: number; text: string };

/**
 * A song's name and artist, flowing around a box kept clear at the top right (the Learn header's
 * buttons): the lines beside the box are as wide as the room left of it, and the lines below it take
 * the whole width. Layout can't wrap text around a box, so both names are laid out once, hidden, at
 * the narrow width; the lines that end below the box are then drawn again at the whole width.
 */
export default function WrapAroundNames({
  songName,
  artistName,
  clear,
  titleStyle,
  artistStyle,
}: {
  songName: string;
  artistName: string;
  /** The box kept clear at the top right, with the gap before it */
  clear: { width: number; height: number };
  titleStyle: TextStyle;
  artistStyle: TextStyle;
}) {
  const [width, setWidth] = useState(0);
  const [titleLines, setTitleLines] = useState<Line[] | null>(null);
  const [artistLines, setArtistLines] = useState<Line[] | null>(null);
  const [artistTop, setArtistTop] = useState(0);
  const narrow = Math.max(0, width - clear.width);

  const linesOf = (set: (lines: Line[]) => void) => (e: NativeSyntheticEvent<TextLayoutEventData>) =>
    set(e.nativeEvent.lines.map((l) => ({ y: l.y, height: l.height, text: l.text })));
  // A line sits beside the box when it ends above the box's bottom (with a little give)
  const besideCount = (lines: Line[], top: number) => lines.filter((l) => top + l.y + l.height <= clear.height + 4).length;

  // Until the hidden layout reports its lines (or where it can't, like on web), the names stay beside the box
  let titleBeside = songName;
  let titleBelow = '';
  let artistBeside = artistName;
  let artistBelow = '';
  if (titleLines && artistLines && narrow > 0) {
    const titleKept = Math.max(1, besideCount(titleLines, 0));
    if (titleKept < titleLines.length) {
      titleBeside = titleLines.slice(0, titleKept).map((l) => l.text).join('').trimEnd();
      titleBelow = titleLines.slice(titleKept).map((l) => l.text).join('').trimStart();
      artistBeside = '';
      artistBelow = artistName;
    } else {
      // The artist's first line always stays right under the title, so the gap between them never changes
      const artistKept = Math.max(1, besideCount(artistLines, artistTop));
      if (artistKept < artistLines.length) {
        artistBeside = artistLines.slice(0, artistKept).map((l) => l.text).join('').trimEnd();
        artistBelow = artistLines.slice(artistKept).map((l) => l.text).join('').trimStart();
      }
    }
  }

  return (
    <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      {narrow > 0 && (
        <View style={[styles.measure, { width: narrow }]} pointerEvents="none" aria-hidden>
          <Text style={titleStyle} onTextLayout={linesOf(setTitleLines)}>
            {songName}
          </Text>
          <Text
            style={artistStyle}
            onLayout={(e) => setArtistTop(e.nativeEvent.layout.y)}
            onTextLayout={linesOf(setArtistLines)}
          >
            {artistName}
          </Text>
        </View>
      )}
      <View style={[styles.beside, { marginRight: clear.width, minHeight: clear.height }]}>
        <Text style={titleStyle}>{titleBeside}</Text>
        {!!artistBeside && <Text style={artistStyle}>{artistBeside}</Text>}
      </View>
      {!!titleBelow && <Text style={titleStyle}>{titleBelow}</Text>}
      {!!artistBelow && <Text style={artistStyle}>{artistBelow}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  measure: {
    position: 'absolute',
    left: 0,
    top: 0,
    opacity: 0,
  },
  beside: {
    justifyContent: 'flex-start',
  },
});
