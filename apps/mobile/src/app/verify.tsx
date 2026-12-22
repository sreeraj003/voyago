import { useMutation } from '@tanstack/react-query';
import { CODE_LENGTH, verifyCodeSchema } from '@voyago/shared';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { AuthScreen } from '@/components/auth-screen';
import { CodeField } from '@/components/code-field';
import { Button, FormError, TextLink } from '@/components/controls';
import { ResendCode } from '@/components/resend-code';
import { api } from '@/lib/api';
import { type PendingCode, usePendingCode } from '@/lib/pending-code';
import { sessionStore } from '@/lib/session';
import { describeError, type FieldErrors, validate } from '@/lib/validate';

export default function Verify() {
  const { pending } = usePendingCode();
  // After a page reload there is nothing left to verify.
  return pending ? (
    <EnterCode key={pending.challengeId} pending={pending} />
  ) : (
    <Redirect href="/login" />
  );
}

function EnterCode({ pending }: { pending: PendingCode }) {
  const { challengeId, destination, purpose } = pending;
  const [code, setCode] = useState('');
  const [invalid, setInvalid] = useState<FieldErrors>({});
  const verify = useMutation({
    mutationFn: api.verifyCode,
    onSuccess: (session) => sessionStore.save(session),
  });
  const submit = (value: string) => {
    const { data, errors } = validate(verifyCodeSchema, { challengeId, code: value });
    setInvalid(errors ?? {});
    if (data && !verify.isPending) verify.mutate(data);
  };
  const failure = describeError(verify.error);

  return (
    <AuthScreen
      title="Enter your code"
      intro={
        purpose === 'signup'
          ? `We sent a message to ${destination}. The code in it works for 10 minutes.`
          : `If ${destination} has an account, a code is on its way. It works for 10 minutes.`
      }
    >
      <CodeField
        value={code}
        error={invalid.code}
        onChange={(value) => {
          setCode(value);
          if (value.length === CODE_LENGTH && value !== code) submit(value);
        }}
      />
      <FormError message={failure.form ?? failure.fields.username ?? null} />
      <Button
        label={purpose === 'signup' ? 'Create account' : 'Log in'}
        busy={verify.isPending}
        onPress={() => submit(code)}
      />
      <ResendCode
        challengeId={challengeId}
        onSent={() => {
          setCode('');
          verify.reset();
        }}
      />
      <TextLink
        label={purpose === 'signup' ? 'Change your details' : 'Use a different number'}
        href={purpose === 'signup' ? '/signup' : '/login'}
      />
    </AuthScreen>
  );
}
