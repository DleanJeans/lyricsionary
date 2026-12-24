import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { TouchableOpacity } from 'react-native';
import { Colors, ui } from '../constants/theme';
import type { ExtraOriginal } from '../types';
import { originalVersionName } from '../utils/translationNames';
import SiteIcon from './SiteIcon';
import { Text } from './Text';

interface OriginalVersionsProps {
  /** The main original isn't in here: it's version 0, the first of these version 1 */
  extras: ExtraOriginal[];
  /** The page a version's lyrics are from, '' for none */
  urlOf: (version: number) => string;
  selected: number;
  onSelect: (version: number) => void;
  onRemove: (version: number) => void;
  onAdd: () => void;
}

/** The Editor's chips to pick, remove or add a version of the original lyrics, on phones and wide screens (LYR-347) */
export default function OriginalVersions({ extras, urlOf, selected, onSelect, onRemove, onAdd }: OriginalVersionsProps) {
  return (
    <>
      {[null, ...extras].map((extra, k) => {
        const on = selected === k;
        const name = k === 0 ? 'Original' : originalVersionName({ label: extra?.label, sourceUrl: urlOf(k) }, k - 1);
        return (
          <TouchableOpacity
            key={extra?.id ?? 'main'}
            style={[ui.chip, on && ui.chipOn]}
            onPress={() => onSelect(k)}
            accessibilityRole="button"
            accessibilityLabel={`Show original version ${name}`}
            accessibilityState={{ selected: on }}
          >
            <SiteIcon url={urlOf(k)} size={14} fallback="musical-notes-outline" color={on ? Colors.white : Colors.textSecondary} />
            <Text style={[ui.chipText, on && ui.chipTextOn]}>{name}</Text>
            {on && k > 0 && (
              <TouchableOpacity onPress={() => onRemove(k)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove original version ${name}`}>
                <Ionicons name="close" size={14} color={Colors.white} />
              </TouchableOpacity>
            )}
          </TouchableOpacity>
        );
      })}
      <TouchableOpacity style={ui.addChip} onPress={onAdd} accessibilityRole="button" accessibilityLabel="Add another version">
        <Ionicons name="add" size={14} color={Colors.primaryLight} />
        <Text style={ui.addText}>Add version</Text>
      </TouchableOpacity>
    </>
  );
}
