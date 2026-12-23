import { useRouter } from 'expo-router';
import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/controls';

export default function Welcome() {
  const router = useRouter();
  return (
    <AuthScreen
      hero
      title="Find people going your way"
      intro="Group rides and trips out of Bengaluru, with people who want to see the same places."
    >
      <Button label="Create account" onPress={() => router.push('/signup')} />
      <Button quiet label="Log in" onPress={() => router.push('/login')} />
    </AuthScreen>
  );
}
