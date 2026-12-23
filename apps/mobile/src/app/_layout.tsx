import {
  AnekLatin_400Regular,
  AnekLatin_500Medium,
  AnekLatin_700Bold,
  AnekLatin_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/anek-latin';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { restoreSession, useSession } from '@/lib/session';
import { useTheme } from '@/lib/theme';

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();

export default function RootLayout() {
  const theme = useTheme();
  const { ready, session } = useSession();
  const [fontsLoaded, fontError] = useFonts({
    AnekLatin_400Regular,
    AnekLatin_500Medium,
    AnekLatin_700Bold,
    AnekLatin_800ExtraBold,
  });
  const canShow = ready && (fontsLoaded || fontError !== null);
  const signedIn = session !== null;

  useEffect(() => {
    void restoreSession();
  }, []);
  useEffect(() => {
    if (canShow) void SplashScreen.hideAsync();
  }, [canShow]);
  useEffect(() => {
    // Nothing cached for one person may show up for the next.
    if (!signedIn) queryClient.removeQueries({ queryKey: ['me'] });
  }, [signedIn]);

  if (!canShow) return null;
  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style={signedIn ? 'auto' : 'light'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="index" options={{ title: 'Voyago' }} />
          <Stack.Screen name="login" options={{ title: 'Log in · Voyago' }} />
          <Stack.Screen name="signup" options={{ title: 'Create account · Voyago' }} />
          <Stack.Screen name="verify" options={{ title: 'Enter your code · Voyago' }} />
          <Stack.Screen name="forgot-password" options={{ title: 'Reset password · Voyago' }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="home" options={{ title: 'Your account · Voyago' }} />
        </Stack.Protected>
      </Stack>
    </QueryClientProvider>
  );
}
