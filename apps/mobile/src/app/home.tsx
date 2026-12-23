import { useMutation, useQuery } from '@tanstack/react-query';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, FormError } from '@/components/controls';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { font, useTheme } from '@/lib/theme';
import { describeError } from '@/lib/validate';

/** Shows who is signed in. The ride and trip home screen replaces this in a later milestone. */
export default function Home() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const saved = useSession((state) => state.session?.user);
  const me = useQuery({ queryKey: ['me'], queryFn: api.me, retry: false });
  const logout = useMutation({ mutationFn: api.logout });
  const user = me.data ?? saved;
  if (!user) return null;

  const details = [
    ['Username', `@${user.username}`],
    ['Email', user.email],
    ['Phone', user.phone],
  ] as const;
  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={[styles.page, { paddingTop: insets.top + 40 }]}
    >
      <Text role="heading" aria-level={1} style={[styles.title, { color: theme.text }]}>
        Welcome, {user.fullName}
      </Text>
      <Text style={[styles.body, { color: theme.muted }]}>
        You’re logged in. Only you can see your email and phone number.
      </Text>
      <View style={[styles.details, { borderColor: theme.line }]}>
        {details.map(([label, value]) =>
          value ? (
            <View key={label} style={styles.detail}>
              <Text style={[styles.body, styles.detailLabel, { color: theme.muted }]}>{label}</Text>
              <Text style={[styles.body, styles.detailValue, { color: theme.text }]}>{value}</Text>
            </View>
          ) : null,
        )}
      </View>
      <FormError message={describeError(me.error).form} />
      <Button quiet label="Log out" busy={logout.isPending} onPress={() => logout.mutate()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 24, gap: 20 },
  title: { fontFamily: font.bold, fontSize: 32, lineHeight: 38, letterSpacing: -0.5 },
  body: { fontFamily: font.regular, fontSize: 17, lineHeight: 25 },
  details: { borderTopWidth: 1, borderBottomWidth: 1, paddingVertical: 8 },
  detail: { flexDirection: 'row', gap: 16, paddingVertical: 8 },
  detailLabel: { width: 96 },
  detailValue: { flex: 1, fontFamily: font.medium },
});
