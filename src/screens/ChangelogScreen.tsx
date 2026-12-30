import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import React, { useCallback, useMemo } from 'react';
import { Linking, StyleSheet, TouchableOpacity, View } from 'react-native';
import BackHeader from '../components/BackHeader';
import PageList from '../components/PageList';
import ScreenWrapper from '../components/ScreenWrapper';
import { Text } from '../components/Text';
import { Colors, ui } from '../constants/theme';
import { currentLastText } from '../hooks/useLiveTexts';
import { useSyncStatus } from '../services/sync/cloudSync';
import { shownAccount } from '../utils/accountStatus';
import { isOwner } from '../utils/owner';
import { planeUrl } from '../utils/planeLink';
import { appBack } from '../utils/appBack';
import { changelogRows, type ChangelogEntry, type ChangelogRow } from '../utils/changelog';
import { learnTarget } from '../utils/lastTexts';
import { settingsBackTarget } from '../utils/settingsNav';

/** One ticket's changes. The owner's shows its code and opens it in Plane */
function TicketCard({ entry, owner }: { entry: ChangelogEntry; owner: boolean }) {
  const changes = entry.changes.map((change, i) => (
    <View key={i}>
      {!!change.area && change.area !== entry.changes[i - 1]?.area && <Text style={styles.area}>{change.area}</Text>}
      <Text style={styles.text}>{change.text}</Text>
    </View>
  ));
  if (!owner) return <View style={styles.card}>{changes}</View>;
  return (
    <TouchableOpacity
      style={styles.card}
      onPress={() => void Linking.openURL(planeUrl(entry.code)).catch(() => {})}
      accessibilityRole="link"
      accessibilityLabel={`Open ${entry.code} in Plane`}
    >
      <View style={[ui.badge, styles.code]}>
        <Text style={[ui.badgeText, styles.codeText]}>{entry.code}</Text>
      </View>
      {changes}
    </TouchableOpacity>
  );
}

/** What changed in the app, newest first (LYR-644) */
export default function ChangelogScreen() {
  const navigation = useNavigation<any>();
  const from = (useRoute().params as { from?: string } | undefined)?.from;
  const owner = useSyncStatus((s) => isOwner(shownAccount(s.user, s.cachedUser, s.authReady)?.email));
  // Read once the screen is opened, not as the app starts
  const rows = useMemo(() => changelogRows(require('../data/changelog.generated.json'), Date.now(), owner), [owner]);

  const back = () => {
    const to = from === 'Settings' ? { name: from } : settingsBackTarget(from, learnTarget(null, currentLastText()));
    navigation.navigate(to.name, 'params' in to ? to.params : undefined);
  };
  useFocusEffect(
    useCallback(() => {
      const sub = appBack.addEventListener('hardwareBackPress', () => {
        back();
        return true;
      });
      return () => sub.remove();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [from]),
  );

  return (
    <ScreenWrapper>
      <BackHeader title="Changelog" onBack={back} />
      <PageList<ChangelogRow>
        style={styles.list}
        contentContainerStyle={styles.content}
        data={rows}
        keyExtractor={(row) => row.key}
        ListEmptyComponent={<Text style={styles.empty}>No changes to show.</Text>}
        renderItem={({ item }) => ('day' in item ? <Text style={styles.day}>{item.day}</Text> : <TicketCard entry={item.entry} owner={owner} />)}
      />
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { paddingBottom: 40, maxWidth: 640, width: '100%' },
  day: { ...ui.sectionLabel, marginTop: 8, marginBottom: 8 },
  card: { ...ui.card, padding: 12, marginBottom: 8, gap: 6 },
  code: { alignSelf: 'flex-start', backgroundColor: 'rgba(162, 155, 254, 0.18)' },
  codeText: { color: Colors.primaryLight },
  area: { fontSize: 14, fontWeight: '700', color: Colors.text, marginTop: 2, marginBottom: 2 },
  text: { fontSize: 13, lineHeight: 19, color: Colors.textSecondary },
  empty: { fontSize: 14, color: Colors.textSecondary, paddingVertical: 24, textAlign: 'center' },
});
