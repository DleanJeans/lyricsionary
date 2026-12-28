import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, Radius } from '../constants/theme';
import { canSignIn } from '../services/cloudAuth';
import { signIn, signOut, syncNow, useSyncStatus } from '../services/sync/cloudSync';
import { Text } from './Text';
import { describeSyncProgress } from '../utils/syncProgress';
import { accountStatus, shownAccount } from '../utils/accountStatus';
import { useProfileRows } from '../hooks/useProfileRows';

export function timeAgo(at: number, now: number): string {
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} days ago`;
}

/** In Settings' Account: sign in with Google to back up and sync songs and words, and how the last sync went */
export default function AccountCard() {
  const { user: confirmed, cachedUser, authReady, syncing, progress, lastSyncAt, lastResult, error } = useSyncStatus();
  const user = shownAccount(confirmed, cachedUser, authReady);
  const profiles = useProfileRows();
  const [busy, setBusy] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  // Keeps "Synced 2 min ago" current
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  if (!user) {
    const start = async () => {
      setBusy(true);
      setSignInError(null);
      try {
        await signIn();
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        if (!/popup-closed|cancelled-popup/i.test(message)) setSignInError(message);
      } finally {
        setBusy(false);
      }
    };
    return (
      <View style={styles.card}>
        <View style={styles.row}>
          <Ionicons name="cloud-offline-outline" size={20} color={Colors.textSecondary} />
          <View style={styles.flex}>
            <Text style={styles.title}>Back up and sync</Text>
            <Text style={styles.subtitle}>
              {!canSignIn
                ? 'Google sign-in comes with the next app update'
                : profiles?.open.email
                  ? `This profile is linked with ${profiles.open.email}`
                  : profiles && profiles.rows.length > 1
                    ? `The account you pick is linked with ${profiles.open.name} only`
                    : 'Keep your songs and words on every device'}
            </Text>
          </View>
        </View>
        {canSignIn && (
          <TouchableOpacity style={styles.googleButton} onPress={() => void start()} disabled={busy} accessibilityRole="button">
            {busy ? <ActivityIndicator size="small" color={Colors.background} /> : <Ionicons name="logo-google" size={16} color={Colors.background} />}
            <Text style={styles.googleText}>Sign in with Google</Text>
          </TouchableOpacity>
        )}
        {signInError && <Text style={styles.error}>{signInError}</Text>}
      </View>
    );
  }

  const shown = describeSyncProgress(progress);
  const base = accountStatus({ user: confirmed, cachedUser, authReady, syncing, error, lastSyncAt, ago: (at) => timeAgo(at, now) }).text;
  const status = syncing && confirmed
    ? shown.percent === null ? 'Syncing…' : `Syncing · ${shown.percent}%`
    : error && confirmed
      ? `${base}, tap to retry`
      : base;
  const detail =
    !syncing && !error && lastResult && (lastResult.received > 0 || lastResult.sent > 0)
      ? `${lastResult.received} received, ${lastResult.sent} sent`
      : null;

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        {user.photoURL ? (
          <Image source={{ uri: user.photoURL }} style={styles.avatar} />
        ) : (
          <Ionicons name="person-circle-outline" size={32} color={Colors.textSecondary} />
        )}
        <View style={styles.flex}>
          <Text style={styles.title} numberOfLines={1}>{user.displayName ?? 'Signed in'}</Text>
          {user.email && <Text style={styles.subtitle} numberOfLines={1}>{user.email}</Text>}
        </View>
        <TouchableOpacity onPress={() => void signOut()} hitSlop={8} accessibilityRole="button" accessibilityLabel="Sign out">
          <Ionicons name="log-out-outline" size={20} color={Colors.textSecondary} />
        </TouchableOpacity>
      </View>
      <TouchableOpacity style={styles.row} onPress={() => void syncNow()} disabled={syncing} accessibilityRole="button" accessibilityLabel="Sync now">
        {syncing ? (
          <ActivityIndicator size="small" color={Colors.primaryLight} />
        ) : (
          <Ionicons
            name={error ? 'cloud-offline-outline' : 'cloud-done-outline'}
            size={20}
            color={error ? Colors.warning : Colors.success}
          />
        )}
        <View style={styles.flex}>
          <Text style={[styles.status, error ? { color: Colors.warning } : null]}>{status}</Text>
          {syncing && (
            <>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${shown.percent ?? 0}%` }]} />
              </View>
              <Text style={styles.subtitle}>{shown.text}</Text>
            </>
          )}
          {detail && <Text style={styles.subtitle}>{detail}</Text>}
          {error && <Text style={styles.subtitle} numberOfLines={2}>{error}</Text>}
        </View>
        {!syncing && <Ionicons name="refresh" size={18} color={Colors.textSecondary} />}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  // Sits inside Settings' Account card, so no box of its own
  card: {
    gap: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  title: { fontSize: 15, fontWeight: '600', color: Colors.text },
  subtitle: { fontSize: 12, color: Colors.textSecondary },
  status: { fontSize: 13, color: Colors.text },
  progressTrack: { height: 4, borderRadius: 2, backgroundColor: Colors.surfaceLight, overflow: 'hidden', marginVertical: 4 },
  progressFill: { height: '100%', borderRadius: 2, backgroundColor: Colors.primaryLight },
  avatar: { width: 32, height: 32, borderRadius: 16 },
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.white,
    borderRadius: Radius.button,
    paddingVertical: 9,
  },
  googleText: { fontSize: 14, fontWeight: '600', color: Colors.background },
  error: { fontSize: 12, color: Colors.danger },
});
