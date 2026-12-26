import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { Colors } from '../constants/theme';
import { groupByType } from '../utils/partOfSpeech';

interface Props<T> {
  items: T[];
  /** Draws one meaning; give it a key */
  children: (item: T) => React.ReactNode;
  /** A chip's height, which its type's name is centred on */
  chipHeight: number;
}

/** Wiktionary meanings by word type (LYR-440): each type named once in a left column, its chips wrapping beside it */
export default function WordTypeGroups<T extends { partOfSpeech?: string }>({ items, children, chipHeight }: Props<T>) {
  const groups = groupByType(items);
  const types = groups.flatMap((group) => group.type ?? []);
  return (
    <View style={styles.groups}>
      {groups.map(({ type, items: meanings }) => (
        <View key={type ?? ''} style={styles.group}>
          {types.length > 0 && (
            <View>
              <View style={[styles.name, { minHeight: chipHeight }]}>
                <Text style={styles.type}>{type ?? ''}</Text>
              </View>
              {/* Every type's name, unseen, so each row's column is as wide as the longest at any font size */}
              <View style={styles.sizer} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
                {types.map((name) => (
                  <Text key={name} style={styles.type}>
                    {name}
                  </Text>
                ))}
              </View>
            </View>
          )}
          <View style={styles.chips}>{meanings.map(children)}</View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  groups: { gap: 12 },
  group: { flexDirection: 'row', gap: 12 },
  name: { justifyContent: 'center' },
  type: { fontSize: 13, color: Colors.textSecondary },
  sizer: { height: 0, overflow: 'hidden', opacity: 0 },
  chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
