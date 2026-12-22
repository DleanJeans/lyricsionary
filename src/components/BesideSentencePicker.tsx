import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import type { BesideLookup } from '../store/useBesideSentences';
import { pickedText, refsOfText, togglePicked, type BesideRef } from '../utils/books/besideSentence';

/**
 * Picks the sentence of the version beside a book that says a context's sentence (LYR-237), when the reader's
 * match is wrong or missing: the version's paragraphs around the paired one, a tap picks a sentence and a tap
 * on the next one adds it too.
 */

interface Props {
  lookup: BesideLookup | null;
  /** The translation the context has now, ticked when it is sentences of the version */
  current?: string;
  word?: string;
  onUse: (text: string) => void;
  /** Translates the sentence in DeepL instead */
  onDeepL?: () => void;
  onClose: () => void;
}

export default function BesideSentencePicker({ lookup, current, word, onUse, onDeepL, onClose }: Props) {
  const [picked, setPicked] = useState<BesideRef[]>([]);
  useEffect(() => {
    if (!lookup) return;
    const fromText = refsOfText(current, lookup.choices);
    setPicked(fromText.length ? fromText : lookup.matched);
  }, [lookup, current]);
  if (!lookup) return null;
  const isPicked = (p: number, s: number) => picked.some((r) => r.p === p && r.s === s);
  const title = `Pick the sentence from ${lookup.versionFlag ? `${lookup.versionFlag} ` : ''}${lookup.versionTitle}`;
  // The tapped word stands out in the book's sentence, as in the context card
  const at = word ? lookup.sentence.toLowerCase().indexOf(word.toLowerCase()) : -1;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.quote}>
            {at >= 0 && word ? (
              <>
                {lookup.sentence.slice(0, at)}
                <Text style={styles.quoteWord}>{lookup.sentence.slice(at, at + word.length)}</Text>
                {lookup.sentence.slice(at + word.length)}
              </>
            ) : (
              lookup.sentence
            )}
          </Text>
          <Text style={styles.hint}>Tap a sentence to use it. Tap the one next to it to add it too.</Text>
          <ScrollView style={styles.list}>
            {lookup.choices.map((c) => (
              <View key={c.paragraph}>
                <Text style={styles.paragraph}>{`Paragraph ${c.paragraph + 1}`}</Text>
                {c.sentences.map((sentence, s) => {
                  const on = isPicked(c.paragraph, s);
                  return (
                    <TouchableOpacity
                      key={s}
                      style={[styles.sentence, on && styles.sentenceOn]}
                      onPress={() => setPicked((prev) => togglePicked(prev, { p: c.paragraph, s }, lookup.choices))}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={sentence}
                    >
                      <View style={[styles.check, on && styles.checkOn]}>{on && <Ionicons name="checkmark" size={12} color={Colors.white} />}</View>
                      <Text style={[styles.sentenceText, on && styles.sentenceTextOn]}>{sentence}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))}
          </ScrollView>
          <View style={styles.buttons}>
            <TouchableOpacity style={styles.button} onPress={onClose} accessibilityRole="button">
              <Text style={styles.buttonText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, styles.buttonMain, !picked.length && styles.buttonOff]}
              disabled={!picked.length}
              onPress={() => onUse(pickedText(picked, lookup.choices))}
              accessibilityRole="button"
            >
              <Text style={[styles.buttonText, styles.buttonMainText]}>{picked.length > 1 ? `Use ${picked.length} sentences` : 'Use'}</Text>
            </TouchableOpacity>
          </View>
          {onDeepL ? (
            <TouchableOpacity style={styles.deepl} onPress={onDeepL} accessibilityRole="button">
              <Text style={styles.deeplText}>
                Not in this version? <Text style={styles.deeplLink}>Translate in DeepL</Text>
              </Text>
            </TouchableOpacity>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 16 },
  sheet: { maxHeight: '85%', width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: Colors.surface, borderRadius: 16, padding: 16, gap: 8 },
  title: { fontSize: 17, fontWeight: '700', color: Colors.text },
  quote: { fontSize: 14, lineHeight: 20, color: Colors.text, backgroundColor: Colors.surfaceLight, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10 },
  quoteWord: { color: Colors.masterySeen, fontWeight: '700' },
  hint: { fontSize: 12, color: Colors.textMuted },
  list: { flexGrow: 0 },
  paragraph: { fontSize: 11, color: Colors.textMuted, marginTop: 8, marginBottom: 4, marginHorizontal: 2 },
  sentence: { flexDirection: 'row', gap: 8, paddingVertical: 8, paddingHorizontal: 10, marginBottom: 4, borderRadius: 10, borderLeftWidth: 3, borderLeftColor: 'transparent' },
  sentenceOn: { backgroundColor: Colors.surfaceLight, borderLeftColor: Colors.primaryLight },
  check: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: Colors.textMuted, marginTop: 1, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  sentenceText: { flex: 1, fontSize: 14, lineHeight: 20, color: Colors.textSecondary },
  sentenceTextOn: { color: Colors.text },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 4 },
  button: { flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  buttonMain: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  buttonOff: { opacity: 0.45 },
  buttonText: { fontSize: 14, fontWeight: '600', color: Colors.textSecondary },
  buttonMainText: { color: Colors.white },
  deepl: { alignItems: 'center', paddingVertical: 4 },
  deeplText: { fontSize: 12, color: Colors.textMuted },
  deeplLink: { color: Colors.primaryLight },
});
