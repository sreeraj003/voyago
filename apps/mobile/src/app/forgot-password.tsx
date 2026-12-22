import { useMutation } from '@tanstack/react-query';
import { forgotPasswordSchema, PASSWORD_MIN_LENGTH, resetPasswordSchema } from '@voyago/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { AuthScreen } from '@/components/auth-screen';
import { CodeField } from '@/components/code-field';
import { Button, FormError, TextField, TextLink } from '@/components/controls';
import { ResendCode } from '@/components/resend-code';
import { api } from '@/lib/api';
import { sessionStore } from '@/lib/session';
import { describeError, type FieldErrors, validate } from '@/lib/validate';

export default function ForgotPassword() {
  const [sent, setSent] = useState<{ challengeId: string; email: string } | null>(null);
  return sent ? (
    <ChooseNewPassword {...sent} />
  ) : (
    <AskForCode onSent={(challengeId, email) => setSent({ challengeId, email })} />
  );
}

function AskForCode({ onSent }: { onSent: (challengeId: string, email: string) => void }) {
  const [email, setEmail] = useState('');
  const [invalid, setInvalid] = useState<FieldErrors>({});
  const ask = useMutation({
    mutationFn: api.forgotPassword,
    onSuccess: ({ challengeId }, input) => onSent(challengeId, input.email),
  });
  const submit = () => {
    const { data, errors } = validate(forgotPasswordSchema, { email });
    setInvalid(errors ?? {});
    if (data) ask.mutate(data);
  };
  const failure = describeError(ask.error);
  return (
    <AuthScreen title="Reset your password" intro="We’ll email you a code to set a new one.">
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        error={invalid.email ?? failure.fields.email}
        autoComplete="email"
        autoCapitalize="none"
        keyboardType="email-address"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <FormError message={failure.form} />
      <Button label="Email me a code" busy={ask.isPending} onPress={submit} />
      <TextLink label="Back to log in" href="/login" />
    </AuthScreen>
  );
}

function ChooseNewPassword({ challengeId, email }: { challengeId: string; email: string }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [invalid, setInvalid] = useState<FieldErrors>({});
  const reset = useMutation({
    mutationFn: async (input: Parameters<typeof api.resetPassword>[0]) => {
      await api.resetPassword(input);
      return api.loginWithEmail({ email, password: input.newPassword });
    },
    onSuccess: (session) => sessionStore.save(session),
  });
  const submit = () => {
    const { data, errors } = validate(resetPasswordSchema, { challengeId, code, newPassword });
    setInvalid(errors ?? {});
    if (data) reset.mutate(data);
  };
  const failure = describeError(reset.error);
  return (
    <AuthScreen
      title="Set a new password"
      intro={`If ${email} has an account, a code is on its way. It works for 10 minutes.`}
    >
      <CodeField value={code} onChange={setCode} error={invalid.code ?? failure.fields.code} />
      <TextField
        label="New password"
        value={newPassword}
        onChangeText={setNewPassword}
        error={invalid.newPassword ?? failure.fields.newPassword}
        hint={`At least ${PASSWORD_MIN_LENGTH} characters. This logs you out on your other devices.`}
        secureTextEntry
        autoComplete="new-password"
        autoCapitalize="none"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <FormError message={failure.form} />
      <Button label="Save and log in" busy={reset.isPending} onPress={submit} />
      <ResendCode
        challengeId={challengeId}
        onSent={() => {
          setCode('');
          reset.reset();
        }}
      />
      <Button quiet label="Back to log in" onPress={() => router.replace('/login')} />
    </AuthScreen>
  );
}
