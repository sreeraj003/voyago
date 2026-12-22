import { useMutation } from '@tanstack/react-query';
import { loginEmailSchema, loginPhoneSchema } from '@voyago/shared';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import type { TextInputInstance } from 'react-native';
import { AuthScreen } from '@/components/auth-screen';
import { Button, FormError, MethodPicker, TextField, TextLink } from '@/components/controls';
import { useMethod } from '@/components/use-method';
import { api } from '@/lib/api';
import { setPendingCode } from '@/lib/pending-code';
import { sessionStore } from '@/lib/session';
import { describeError, type FieldErrors, validate } from '@/lib/validate';

export default function Login() {
  const router = useRouter();
  const { method, setMethod, phoneAvailable } = useMethod();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [invalid, setInvalid] = useState<FieldErrors>({});
  const passwordRef = useRef<TextInputInstance>(null);

  const withEmail = useMutation({
    mutationFn: api.loginWithEmail,
    onSuccess: (session) => sessionStore.save(session),
  });
  const withPhone = useMutation({
    mutationFn: api.loginWithPhone,
    onSuccess: ({ challengeId }, input) => {
      setPendingCode({ challengeId, destination: input.phone, purpose: 'login' });
      router.push('/verify');
    },
  });

  const submit = () => {
    if (method === 'email') {
      const { data, errors } = validate(loginEmailSchema, { email, password });
      setInvalid(errors ?? {});
      if (data) withEmail.mutate(data);
    } else {
      const { data, errors } = validate(loginPhoneSchema, { phone });
      setInvalid(errors ?? {});
      if (data) withPhone.mutate(data);
    }
  };
  const active = method === 'email' ? withEmail : withPhone;
  const failure = describeError(active.error);
  const errors = { ...failure.fields, ...invalid };

  return (
    <AuthScreen title="Log in">
      {phoneAvailable ? <MethodPicker value={method} onChange={setMethod} /> : null}
      {method === 'email' ? (
        <>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            error={errors.email}
            autoComplete="email"
            autoCapitalize="none"
            keyboardType="email-address"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <TextField
            ref={passwordRef}
            label="Password"
            value={password}
            onChangeText={setPassword}
            error={errors.password}
            secureTextEntry
            autoComplete="current-password"
            autoCapitalize="none"
            returnKeyType="go"
            onSubmitEditing={submit}
          />
        </>
      ) : (
        <TextField
          label="Mobile number"
          value={phone}
          onChangeText={setPhone}
          error={errors.phone}
          hint="We’ll text you a code. Outside India, start with your country code."
          autoComplete="tel"
          keyboardType="phone-pad"
          onSubmitEditing={submit}
        />
      )}
      <FormError message={failure.form} />
      <Button
        label={method === 'email' ? 'Log in' : 'Text me a code'}
        busy={active.isPending}
        onPress={submit}
      />
      {method === 'email' ? (
        <TextLink label="Forgot your password?" href="/forgot-password" />
      ) : null}
      <TextLink replace label="New here? Create an account" href="/signup" />
    </AuthScreen>
  );
}
