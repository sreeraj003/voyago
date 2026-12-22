import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { describeError } from '@/lib/validate';
import { Button, FormError } from './controls';

const WAIT_SECONDS = 30;

export function ResendCode({ challengeId, onSent }: { challengeId: string; onSent: () => void }) {
  const [wait, setWait] = useState(WAIT_SECONDS);
  const waiting = wait > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setWait((seconds) => seconds - 1), 1000);
    return () => clearInterval(timer);
  }, [waiting]);

  const resend = useMutation({
    mutationFn: () => api.resendCode({ challengeId }),
    onSuccess: () => {
      setWait(WAIT_SECONDS);
      onSent();
    },
  });
  return (
    <>
      <Button
        quiet
        label={waiting ? `Send a new code in ${wait}s` : 'Send a new code'}
        disabled={waiting}
        busy={resend.isPending}
        onPress={() => resend.mutate()}
      />
      <FormError message={describeError(resend.error).form} />
    </>
  );
}
