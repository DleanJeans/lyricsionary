import React from 'react';
import { StyleSheet } from 'react-native';
import { Colors } from '../constants/theme';
import { wordSheetActions } from '../utils/wordSheetActions';
import ActionSheet, { SheetAction } from './ActionSheet';
import Mark100Icon from './Mark100Icon';
import { Text } from './Text';

interface Props {
  /** The held word; null hides the sheet */
  word: string | null;
  /** The word's color (its level), as on the row */
  color?: string;
  /** e.g. "×64 · 18 songs · 30 lines" */
  meta?: string;
  known: boolean;
  ignored: boolean;
  onClose: () => void;
  onMark100: () => void;
  onToggleIgnored: () => void;
}

/** What to do with a word held in Words › Top or Unsaved: Mark 100% or Ignore. Looks like Learn's held-line sheet */
export default function WordActionSheet({ word, color, meta, known, ignored, onClose, onMark100, onToggleIgnored }: Props) {
  const pick = (action: () => void) => () => {
    onClose();
    action();
  };
  const actions = wordSheetActions({ known, ignored });
  return (
    <ActionSheet
      visible={word !== null}
      onClose={onClose}
      head={
        <>
          <Text style={[styles.word, !!color && { color }]}>{word}</Text>
          {!!meta && <Text style={styles.meta}>{meta}</Text>}
        </>
      }
    >
      {actions.map((action) =>
        action === 'mark100' ? (
          <SheetAction key={action} icon={<Mark100Icon size={22} />} label="Mark 100%" onPress={pick(onMark100)} />
        ) : (
          <SheetAction
            key={action}
            icon={action === 'ignore' ? 'eye-off-outline' : 'eye-outline'}
            label={action === 'ignore' ? 'Ignore' : 'Unignore'}
            onPress={pick(onToggleIgnored)}
          />
        ),
      )}
    </ActionSheet>
  );
}

const styles = StyleSheet.create({
  word: { fontSize: 22, fontWeight: '500', color: Colors.text },
  meta: { fontSize: 13, color: Colors.textSecondary },
});
