import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { EXTENSION_DOWNLOADS, EXTENSION_RELEASES_URL } from '../constants/extension';
import { Colors } from '../constants/theme';
import { Text } from './Text';

type Browser = 'chrome' | 'firefox';

export const EXTENSION_STEPS: Record<
  Browser,
  {
    text: string;
    copy?: string;
  }[]
> = {
  chrome: [
    {
      text: 'Download the zip and unzip it',
    },
    {
      text: 'Open chrome://extensions (edge://extensions in Edge)',
      copy: 'chrome://extensions',
    },
    {
      text: 'Turn on Developer mode, top right',
    },
    {
      text: 'Click Load unpacked and pick the unzipped folder',
    },
    {
      text: 'Pin it from the puzzle icon in the toolbar',
    },
  ],
  firefox: [
    {
      text: 'Download the zip (no need to unzip it)',
    },
    {
      text: 'Open about:debugging#/runtime/this-firefox',
      copy: 'about:debugging#/runtime/this-firefox',
    },
    {
      text: 'Click Load Temporary Add-on and pick the zip',
    },
    {
      text: 'Firefox removes it when it restarts: load it again then',
    },
  ],
};

/** Web only: downloads of the browser extension that sends lyrics pages here, with how to install it */
export default function BrowserExtension() {
  const [open, setOpen] = useState<Browser | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  if (Platform.OS !== 'web') return null;

  const download = (browser: Browser) => {
    void Linking.openURL(EXTENSION_DOWNLOADS[browser]);
    setOpen(browser);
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
      <Text style={styles.hint}>
        For lyrics sites that won't open in Web: send the page you're on here, translations included.
      </Text>
      <View style={styles.row}>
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
              color={Colors.text}
            />
            <Text style={styles.buttonText}>{browser === 'chrome' ? 'Chrome' : 'Firefox'}</Text>
            <Ionicons
              name="download-outline"
              size={14}
              color={Colors.textSecondary}
            />
          </TouchableOpacity>
        ))}
      </View>
      <TouchableOpacity
        onPress={() => setOpen(open ? null : 'chrome')}
        accessibilityRole="button"
        style={styles.row}
      >
        <Ionicons
          name={open ? 'chevron-down' : 'chevron-forward'}
          size={14}
          color={Colors.textSecondary}
        />
        <Text style={styles.toggle}>How to install</Text>
      </TouchableOpacity>
      {open && (
        <View style={styles.steps}>
          <View style={styles.row}>
            {(
              [
                'chrome',
                'firefox',
              ] as Browser[]
            ).map((browser) => (
              <TouchableOpacity
                key={browser}
                onPress={() => setOpen(browser)}
                style={[
                  styles.tab,
                  open === browser && styles.tabActive,
                ]}
              >
                <Text
                  style={[
                    styles.tabText,
                    open === browser && styles.tabTextActive,
                  ]}
                >
                  {browser === 'chrome' ? 'Chrome, Edge, Brave' : 'Firefox'}
                </Text>
              </TouchableOpacity>
            ))}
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
        </View>
      )}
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
  button: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceLight,
  },
  buttonText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.text,
  },
  toggle: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  steps: {
    gap: 6,
    padding: 10,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  tab: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: Colors.surfaceLight,
  },
  tabActive: {
    backgroundColor: Colors.primary,
  },
  tabText: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  tabTextActive: {
    color: Colors.text,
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
