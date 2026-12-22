import { CODE_LENGTH } from '@voyago/shared';
import { StyleSheet } from 'react-native';
import { TextField } from './controls';

interface Props {
  value: string;
  onChange: (code: string) => void;
  error?: string;
}

/** One field instead of six boxes, so paste, autofill and screen readers all work. */
export function CodeField({ value, onChange, error }: Props) {
  return (
    <TextField
      label={`${CODE_LENGTH}-digit code`}
      value={value}
      onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, CODE_LENGTH))}
      error={error}
      autoFocus
      autoComplete="one-time-code"
      keyboardType="number-pad"
      style={styles.code}
    />
  );
}

const styles = StyleSheet.create({
  code: { fontSize: 28, letterSpacing: 10, fontVariant: ['tabular-nums'] },
});
