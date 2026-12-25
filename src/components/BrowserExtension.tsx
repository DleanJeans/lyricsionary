import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { EXTENSION_DOWNLOADS, EXTENSION_RELEASES_URL, EXTENSION_STEPS, type Browser } from '../constants/extension';
import { Colors, ui } from '../constants/theme';
import Dialog from './Dialog';
import { withTooltip } from './SpotifyConnect';
import { TabSwitch } from './TabSwitch';
import { Text } from './Text';

export { EXTENSION_STEPS };

/** Web only: downloads of the browser extension that sends lyrics pages here, with how to install it */
export default function BrowserExtension() {
  const [open, setOpen] = useState<Browser>('chrome');
  const [dialog, setDialog] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  if (Platform.OS !== 'web') return null;

  const download = (browser: Browser) => {
    void Linking.openURL(EXTENSION_DOWNLOADS[browser]);
  };
  // Browsers don't let a page open their own settings pages, so the address is copied to paste in
  const copy = async (text: string) => {
    await Clipboard.setStringAsync(text);
    setCopied(text);
    setTimeout(() => setCopied((c) => (c === text ? null : c)), 1500);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Browser extension</Text>
      <View style={[styles.row, styles.wrap]}>
        {(
          [
            'chrome',
            'firefox',
          ] as Browser[]
        ).map((browser) => (
          <TouchableOpacity
            key={browser}
            style={styles.button}
            onPress={() => download(browser)}
            accessibilityRole="button"
            accessibilityLabel={`Download for ${browser === 'chrome' ? 'Chrome' : 'Firefox'}`}
          >
            <Ionicons
              name={browser === 'chrome' ? 'logo-chrome' : 'logo-firefox'}
              size={16}
              color={Colors.primaryLight}
            />
            <Text style={styles.buttonText}>{browser === 'chrome' ? 'Chrome' : 'Firefox'}</Text>
            <Ionicons
              name="download-outline"
              size={14}
              color={Colors.primaryLight}
            />
          </TouchableOpacity>
        ))}
      </View>
      <View style={[styles.row, styles.wrap, { gap: 14 }]}>
      {withTooltip(
          true,
          "For lyrics sites that won't open in Web: send the page you're on here, translations included.",
          <View style={styles.row}>
            <Ionicons
              name="help-circle-outline"
              size={14}
              color={Colors.textSecondary}
            />
            <Text style={styles.toggle}>Why?</Text>
          </View>,
        )}
      <TouchableOpacity
        onPress={() => setDialog(true)}
        accessibilityRole="button"
        style={styles.row}
      >
        <Ionicons
          name="list-outline"
          size={14}
          color={Colors.textSecondary}
        />
        <Text style={styles.toggle}>How to install</Text>
      </TouchableOpacity>
      </View>
      <Dialog visible={dialog} title="Install the browser extension" onClose={() => setDialog(false)} closeButton scroll>
        <View style={styles.row}>
          <TabSwitch
            selected={open}
            onSelect={setOpen}
            options={[
              { key: 'chrome', label: 'Chrome, Edge, Brave' },
              { key: 'firefox', label: 'Firefox' },
            ]}
          />
        </View>
        {EXTENSION_STEPS[open].map((step, i) => (
          <View
            key={step.text}
            style={styles.step}
          >
            <Text style={styles.stepNumber}>{i + 1}</Text>
            <Text style={styles.stepText}>{step.text}</Text>
            {step.copy && (
              <TouchableOpacity
                onPress={() => copy(step.copy!)}
                accessibilityLabel={`Copy ${step.copy}`}
              >
                <Ionicons
                  name={copied === step.copy ? 'checkmark' : 'copy-outline'}
                  size={14}
                  color={copied === step.copy ? Colors.success : Colors.primaryLight}
                />
              </TouchableOpacity>
            )}
          </View>
        ))}
        <Text style={styles.hint}>Then on a lyrics page, click the Lyricsionary button and Send.</Text>
        <TouchableOpacity onPress={() => Linking.openURL(EXTENSION_RELEASES_URL)}>
          <Text style={styles.subtleLink}>All versions on GitHub</Text>
        </TouchableOpacity>
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  hint: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  // Side by side where there's room, else one under the other
  button: { ...ui.outlineButtonCompact, flexGrow: 1 },
  wrap: { flexWrap: 'wrap' },
  buttonText: ui.outlineCompactText,
  toggle: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  stepNumber: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryLight,
    width: 12,
  },
  stepText: {
    flex: 1,
    fontSize: 12,
    color: Colors.text,
  },
  subtleLink: {
    fontSize: 12,
    color: Colors.textMuted,
    textDecorationLine: 'underline',
  },
});
