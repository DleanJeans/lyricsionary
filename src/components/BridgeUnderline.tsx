import { View } from 'react-native';
import { Text } from './Text';

export interface PhraseBridgeProps {
  line: number;
  /** The tokens of the two words the underline joins */
  from: number;
  to: number;
  color: string;
  fontSize: number;
  lineHeight: number;
}

// Non-breaking spaces underlined by the system, so the line sits and weighs the same as under the words
const SPACES = '\u00a0'.repeat(80);

export default function BridgeUnderline({ width, color, fontSize, lineHeight }: Omit<PhraseBridgeProps, 'line' | 'from' | 'to'> & { width: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: '100%', bottom: 0, width, height: lineHeight, overflow: 'hidden' }}>
      <Text style={{ width: 2000, color, fontSize, lineHeight, textDecorationLine: 'underline', textDecorationStyle: 'solid', textDecorationColor: color }}>
        {SPACES}
      </Text>
    </View>
  );
}
