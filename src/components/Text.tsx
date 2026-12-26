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
import { injectFlagFont, withFlagFont } from '../utils/flagFont';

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

function Text(props: TextProps) {
  const flatStyle = StyleSheet.flatten(props.style) as TextStyle | undefined;

  return (
    <RNText
      {...props}
      style={[props.style, defaultFont(flatStyle)]}
    />
  );
}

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
