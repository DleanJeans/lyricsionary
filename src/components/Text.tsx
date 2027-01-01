import React from 'react';
import {
  Text as RNText,
  TextInput as RNTextInput,
  StyleSheet,
  TextProps,
  TextInputProps,
  TextStyle,
  Platform,
} from 'react-native';
import { markTouched } from '../utils/inUse';
import { FLAG_FONT, injectFlagFont, phoneFlag, splitFlags, withFlagFont } from '../utils/flagFont';

const DEFAULT_FONT_SIZE = 14;
const BOLD_WEIGHTS = ['700', '800', '900', 'bold'];

function getFontFamily(flatStyle: TextStyle | undefined): string | undefined {
  if (flatStyle?.fontFamily) return flatStyle.fontFamily;
  const weight = String(flatStyle?.fontWeight ?? '');
  if (BOLD_WEIGHTS.includes(weight)) return 'GoogleSans-Bold';
  return 'GoogleSans';
}

function defaultFont(flatStyle: TextStyle | undefined) {
  const fontSize = flatStyle?.fontSize ?? DEFAULT_FONT_SIZE;
  let fontFamily = getFontFamily(flatStyle);
  if (Platform.OS === 'web') {
    injectFlagFont();
    fontFamily = withFlagFont(fontFamily);
  }
  return {
    fontFamily,
    fontSize,
    fontWeight: undefined,
    includeFontPadding: false,
  };
}

/**
 * For phones: the children with each flag emoji drawn by the flag font. The same children when
 * there's no flag in them, which is nearly always.
 */
function withFlags(children: React.ReactNode): React.ReactNode {
  if (typeof children === 'string') {
    const parts = splitFlags(children);
    return parts ? parts.map((part, i) => (i % 2 ? <RNText key={i} style={flagStyle.flag}>{phoneFlag(part)}</RNText> : part)) : children;
  }
  if (Array.isArray(children)) {
    const done = children.map(withFlags);
    // A list made here needs keys of its own; one with no flag is passed on untouched
    return done.some((child, i) => child !== children[i]) ? done.map((child, i) => <React.Fragment key={i}>{child}</React.Fragment>) : children;
  }
  return children;
}

function Text(props: TextProps) {
  const flatStyle = StyleSheet.flatten(props.style) as TextStyle | undefined;

  return (
    <RNText
      {...props}
      style={[props.style, defaultFont(flatStyle)]}
    >
      {/* On web the font stack already has the flag font */}
      {Platform.OS === 'web' ? props.children : withFlags(props.children)}
    </RNText>
  );
}

const flagStyle = StyleSheet.create({
  flag: { fontFamily: FLAG_FONT, fontWeight: 'normal', fontStyle: 'normal' },
});

const TextInput = React.forwardRef<RNTextInput, TextInputProps>(function TextInput(props, ref) {
  const flatStyle = StyleSheet.flatten(props.style) as TextStyle | undefined;

  const { onChangeText } = props;

  return (
    <RNTextInput
      {...props}
      // A phone's keyboard touches nothing in the app, so typing says it's in use
      onChangeText={onChangeText && ((text) => {
        markTouched();
        onChangeText(text);
      })}
      ref={ref}
      style={[props.style, defaultFont(flatStyle)]}
    />
  );
});

export { Text, TextInput };
