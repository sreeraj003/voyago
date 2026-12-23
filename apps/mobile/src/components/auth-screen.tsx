import { type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { font, useTheme } from '@/lib/theme';
import { RidgeScene } from './ridge-scene';

interface Props {
  title: string;
  intro?: ReactNode;
  children: ReactNode;
  /** Gives the picture most of a phone screen. */
  hero?: boolean;
}

/** The picture sits beside the form on wide screens and above it on phones. */
export function AuthScreen({ title, intro, children, hero = false }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const wide = width >= 900;
  const sceneHeight = hero ? Math.max(260, height * 0.56) : 132 + insets.top;

  const scene = (
    <View style={wide ? styles.sceneWide : { height: sceneHeight }}>
      <RidgeScene strip={!wide && !hero} />
      <Text
        style={[
          styles.wordmark,
          wide ? styles.wordmarkWide : { top: insets.top + 16, left: 24, fontSize: 30 },
        ]}
      >
        voyago
      </Text>
    </View>
  );
  const form = (
    <View style={[styles.form, { paddingBottom: insets.bottom + 32 }, wide && styles.formWide]}>
      <Text role="heading" aria-level={1} style={[styles.title, { color: theme.text }]}>
        {title}
      </Text>
      {intro ? <Text style={[styles.intro, { color: theme.muted }]}>{intro}</Text> : null}
      <View style={styles.content}>{children}</View>
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={[styles.fill, wide && styles.row, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {wide ? scene : null}
      <ScrollView
        style={styles.fill}
        contentContainerStyle={wide ? styles.centred : undefined}
        keyboardShouldPersistTaps="handled"
      >
        {wide ? null : scene}
        {form}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row' },
  centred: { flexGrow: 1, justifyContent: 'center' },
  sceneWide: { flex: 1.1, overflow: 'hidden' },
  wordmark: {
    position: 'absolute',
    color: '#FFFFFF',
    fontFamily: font.display,
    letterSpacing: -0.5,
  },
  wordmarkWide: { top: 40, left: 48, fontSize: 40 },
  form: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingTop: 24,
  },
  formWide: { paddingTop: 48 },
  title: { fontFamily: font.bold, fontSize: 32, lineHeight: 38, letterSpacing: -0.5 },
  intro: { fontFamily: font.regular, fontSize: 17, lineHeight: 25, marginTop: 6 },
  content: { marginTop: 24, gap: 18 },
});
