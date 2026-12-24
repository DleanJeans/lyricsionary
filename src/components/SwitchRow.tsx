import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Switch, View } from 'react-native';
import { Colors } from '../constants/theme';
import { Text } from './Text';

/** react-native-web's Switch paints its thumb with this when on; not in RN's own props */
const webThumb = { activeThumbColor: Colors.white } as object;

interface SwitchRowProps {
  label: string;
  /** Small print under the label */
  hint?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  /** Read out instead of the label, for one too long or with symbols */
  accessibilityLabel?: string;
}

/** One on/off setting: its label, small print and switch. Every switch in a settings list is this row (LYR-347) */
export default function SwitchRow({ label, hint, icon, value, onValueChange, disabled, accessibilityLabel }: SwitchRowProps) {
  return (
    <View style={styles.row}>
      {icon && <Ionicons name={icon} size={18} color={Colors.textSecondary} />}
      <View style={styles.texts}>
        <Text style={styles.label}>{label}</Text>
        {!!hint && <Text style={styles.hint}>{hint}</Text>}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ true: Colors.primary, false: Colors.border }}
        thumbColor={Colors.white}
        {...webThumb}
        accessibilityLabel={accessibilityLabel ?? label}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  texts: { flex: 1, gap: 2 },
  label: { fontSize: 15, color: Colors.text },
  hint: { fontSize: 12, lineHeight: 17, color: Colors.textSecondary },
});
