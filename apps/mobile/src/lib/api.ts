import Constants from 'expo-constants';
import { createApiClient } from './api-client';
import { sessionStore } from './session';

function resolveBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured) return configured.replace(/\/+$/, '');
  if (!__DEV__) throw new Error('EXPO_PUBLIC_API_URL must be set for release builds');
  // Expo knows the address of the computer it runs on, which is what a real phone needs too.
  const host = Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost';
  return `http://${host}:3000`;
}

export const api = createApiClient(resolveBaseUrl(), sessionStore);
