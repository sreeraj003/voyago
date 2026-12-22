import { create } from 'zustand';

export interface PendingCode {
  challengeId: string;
  destination: string;
  purpose: 'signup' | 'login';
}

/** Kept in memory instead of the URL, so contact details stay out of the browser history. */
export const usePendingCode = create<{ pending: PendingCode | null }>(() => ({ pending: null }));
export const setPendingCode = (pending: PendingCode | null) => usePendingCode.setState({ pending });
