import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import LibraryBody from '../components/LibraryBody';
import LibraryHeader from '../components/LibraryHeader';
import { useHidingRows } from '../hooks/useHidingRows';
import ScreenWrapper from '../components/ScreenWrapper';
import SnippetsTab from '../components/SnippetsTab';
import type { SnippetDialogRequest } from '../components/SnippetDialog';
import { useBackToQuit } from '../hooks/useBackToQuit';
import { useLibrary } from '../store/useLibrary';
import { useLibrarySeeThrough } from '../navigation/librarySlide';

/** The Library's Snippets (LYR-494) */
export default function SnippetsScreen() {
  useBackToQuit();
  const hiding = useHidingRows('Snippets');
  const seeThrough = useLibrarySeeThrough('Snippets');
  const width = useLibrary((s) => s.width);
  const setWidth = useLibrary((s) => s.setWidth);
  const [request, setRequest] = useState<SnippetDialogRequest | null>(null);
  const [showSearch, setShowSearch] = useState(false);
  const [query, setQuery] = useState('');
  const toggleSearch = () => {
    setQuery('');
    setShowSearch((v) => !v);
  };
  return (
    <ScreenWrapper seeThrough={seeThrough}>
      <LibraryHeader filter="snippets" hiding={hiding} search={{ open: showSearch, query, placeholder: 'Search text or who wrote it', onChange: setQuery, onToggle: toggleSearch }} />
      <LibraryBody filter="snippets" hiding={hiding}>
        <View style={styles.body} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          <SnippetsTab width={width} query={query} request={request} setRequest={setRequest} hiding={hiding} />
        </View>
      </LibraryBody>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1 },
});
