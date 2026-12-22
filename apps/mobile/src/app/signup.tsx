import { useMutation } from '@tanstack/react-query';
import { PASSWORD_MIN_LENGTH, signupEmailSchema, signupPhoneSchema } from '@voyago/shared';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import type { TextInputInstance } from 'react-native';
import { AuthScreen } from '@/components/auth-screen';
import { Button, FormError, MethodPicker, TextField, TextLink } from '@/components/controls';
import { useMethod } from '@/components/use-method';
import { api } from '@/lib/api';
import { setPendingCode } from '@/lib/pending-code';
import { describeError, type FieldErrors, validate } from '@/lib/validate';

export default function Signup() {
  const router = useRouter();
  const { method, setMethod, phoneAvailable } = useMethod();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [invalid, setInvalid] = useState<FieldErrors>({});
  const usernameRef = useRef<TextInputInstance>(null);
  const contactRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  const enterCode = (challengeId: string, destination: string) => {
    setPendingCode({ challengeId, destination, purpose: 'signup' });
    router.push('/verify');
  };
  const withEmail = useMutation({
    mutationFn: api.signupWithEmail,
    onSuccess: ({ challengeId }, input) => enterCode(challengeId, input.email),
  });
  const withPhone = useMutation({
    mutationFn: api.signupWithPhone,
    onSuccess: ({ challengeId }, input) => enterCode(challengeId, input.phone),
  });

  const submit = () => {
    if (method === 'email') {
      const { data, errors } = validate(signupEmailSchema, { fullName, username, email, password });
      setInvalid(errors ?? {});
      if (data) withEmail.mutate(data);
    } else {
      const { data, errors } = validate(signupPhoneSchema, { fullName, username, phone });
      setInvalid(errors ?? {});
      if (data) withPhone.mutate(data);
    }
  };
  const active = method === 'email' ? withEmail : withPhone;
  const failure = describeError(active.error);
  const errors = { ...failure.fields, ...invalid };

  return (
    <AuthScreen title="Create your account">
      {phoneAvailable ? <MethodPicker value={method} onChange={setMethod} /> : null}
      <TextField
        label="Full name"
        value={fullName}
        onChangeText={setFullName}
        error={errors.fullName}
        autoComplete="name"
        autoCapitalize="words"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => usernameRef.current?.focus()}
      />
      <TextField
        ref={usernameRef}
        label="Username"
        value={username}
        onChangeText={setUsername}
        error={errors.username}
        hint="Other members see this. Letters, numbers and underscores."
        autoComplete="username-new"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => contactRef.current?.focus()}
      />
      {method === 'email' ? (
        <>
          <TextField
            ref={contactRef}
            label="Email"
            value={email}
            onChangeText={setEmail}
            error={errors.email}
            hint="Kept private. We’ll send a code to check it’s yours."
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
            hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
            secureTextEntry
            autoComplete="new-password"
            autoCapitalize="none"
            returnKeyType="go"
            onSubmitEditing={submit}
          />
        </>
      ) : (
        <TextField
          ref={contactRef}
          label="Mobile number"
          value={phone}
          onChangeText={setPhone}
          error={errors.phone}
          hint="Kept private. We’ll text you a code. Outside India, start with your country code."
          autoComplete="tel"
          keyboardType="phone-pad"
          onSubmitEditing={submit}
        />
      )}
      <FormError message={failure.form} />
      <Button label="Continue" busy={active.isPending} onPress={submit} />
      <TextLink replace label="Already have an account? Log in" href="/login" />
    </AuthScreen>
  );
}
