import type { Session } from '@voyago/shared';
import { create } from 'zustand';
import type { SessionStore } from './api-client';
import { storage } from './storage';

interface SessionState {
  /** False until the saved session has been read. */
  ready: boolean;
  session: Session | null;
}

export const useSession = create<SessionState>(() => ({ ready: false, session: null }));

export const sessionStore: SessionStore = {
  get: () => useSession.getState().session,
  async save(session) {
    useSession.setState({ session });
    await storage.write(JSON.stringify(session));
  },
  async clear() {
    useSession.setState({ session: null });
    await storage.remove();
  },
};

export async function restoreSession(): Promise<void> {
  let session: Session | null = null;
  try {
    const saved = await storage.read();
    session = saved ? (JSON.parse(saved) as Session) : null;
  } catch {
    // Unreadable, for example after restoring a phone from a backup. Logging in again fixes it.
  }
  useSession.setState({ ready: true, session });
}
