import { type Href, Link } from 'expo-router';
import { type Ref, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  View,
} from 'react-native';
import { font, useTheme } from '@/lib/theme';

interface TextFieldProps extends TextInputProps {
  label: string;
  hint?: string;
  error?: string;
  ref?: Ref<TextInputInstance>;
}

export function TextField({
  label,
  hint,
  error,
  secureTextEntry,
  style,
  ...input
}: TextFieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const note = error ?? hint;
  return (
    <View style={styles.fieldGroup}>
      <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
      <View
        style={[
          styles.field,
          { backgroundColor: theme.field, borderColor: theme.line },
          focused && { borderColor: theme.link, boxShadow: `0 0 0 1px ${theme.link}` },
          error !== undefined && { borderColor: theme.danger },
        ]}
      >
        <TextInput
          {...input}
          aria-label={label}
          accessibilityHint={note}
          secureTextEntry={secureTextEntry && !revealed}
          placeholderTextColor={theme.muted}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.input, { color: theme.text }, style]}
        />
        {secureTextEntry ? (
          <Pressable
            role="button"
            aria-label={revealed ? 'Hide password' : 'Show password'}
            onPress={() => setRevealed(!revealed)}
            style={styles.reveal}
          >
            <Text style={[styles.revealText, { color: theme.link }]}>
              {revealed ? 'Hide' : 'Show'}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {note ? (
        <Text
          aria-live="polite"
          style={[styles.note, { color: error ? theme.danger : theme.muted }]}
        >
          {note}
        </Text>
      ) : null}
    </View>
  );
}

interface ButtonProps {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  quiet?: boolean;
}

export function Button({ label, onPress, busy = false, disabled = false, quiet }: ButtonProps) {
  const theme = useTheme();
  const off = busy || disabled;
  const color = quiet ? theme.text : theme.onAction;
  return (
    <Pressable
      role="button"
      aria-label={label}
      aria-busy={busy}
      aria-disabled={off}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        quiet ? { borderWidth: 1.5, borderColor: theme.line } : { backgroundColor: theme.action },
        (pressed || disabled) && styles.dimmed,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={color} />
      ) : (
        <Text style={[styles.buttonText, { color }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function TextLink({
  label,
  href,
  replace,
}: {
  label: string;
  href: Href;
  replace?: boolean;
}) {
  const theme = useTheme();
  return (
    <Link href={href} replace={replace} style={[styles.link, { color: theme.link }]}>
      {label}
    </Link>
  );
}

export function FormError({ message }: { message: string | null }) {
  const theme = useTheme();
  if (!message) return null;
  return (
    <Text role="alert" style={[styles.formError, { color: theme.danger }]}>
      {message}
    </Text>
  );
}

export type Method = 'email' | 'phone';

/** Email or phone. Render it only when both can be used. */
export function MethodPicker({
  value,
  onChange,
}: {
  value: Method;
  onChange: (m: Method) => void;
}) {
  const theme = useTheme();
  return (
    <View role="tablist" style={[styles.picker, { backgroundColor: theme.track }]}>
      {(['email', 'phone'] as const).map((method) => {
        const selected = method === value;
        return (
          <Pressable
            key={method}
            role="tab"
            aria-selected={selected}
            onPress={() => onChange(method)}
            style={[styles.option, selected && { backgroundColor: theme.selected }]}
          >
            <Text style={[styles.optionText, { color: selected ? theme.text : theme.muted }]}>
              {method === 'email' ? 'Email' : 'Phone'}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  fieldGroup: { gap: 6 },
  label: { fontFamily: font.medium, fontSize: 16 },
  field: { flexDirection: 'row', borderWidth: 1.5, borderRadius: 10 },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 50,
    paddingHorizontal: 14,
    fontFamily: font.regular,
    fontSize: 17,
    // The field around it shows the focus instead of the browser.
    ...Platform.select({ web: { outlineStyle: 'none' as 'solid' } }),
  },
  reveal: { minWidth: 64, alignItems: 'center', justifyContent: 'center' },
  revealText: { fontFamily: font.medium, fontSize: 15 },
  note: { fontFamily: font.regular, fontSize: 15, lineHeight: 20 },
  button: {
    minHeight: 52,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  buttonText: { fontFamily: font.bold, fontSize: 18 },
  dimmed: { opacity: 0.7 },
  link: { fontFamily: font.medium, fontSize: 16, paddingVertical: 10, alignSelf: 'flex-start' },
  formError: { fontFamily: font.medium, fontSize: 16, lineHeight: 22 },
  picker: { flexDirection: 'row', padding: 4, borderRadius: 12 },
  option: {
    flex: 1,
    minHeight: 44,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: { fontFamily: font.medium, fontSize: 16 },
});
