import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/lib/api';
import type { Method } from './controls';

/** Offers phone only when the API has a working SMS provider. */
export function useMethod() {
  const [chosen, setMethod] = useState<Method>('email');
  const { data } = useQuery({ queryKey: ['auth-methods'], queryFn: api.methods });
  const phoneAvailable = data?.phone ?? false;
  const method: Method = phoneAvailable ? chosen : 'email';
  return { method, setMethod, phoneAvailable };
}
