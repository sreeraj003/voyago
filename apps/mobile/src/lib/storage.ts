import * as SecureStore from 'expo-secure-store';

const KEY = 'voyago.session';

/** Keychain on iOS and Keystore on Android. storage.web.ts replaces this file in a browser. */
export const storage = {
  read: () => SecureStore.getItemAsync(KEY),
  write: (value: string) =>
    SecureStore.setItemAsync(KEY, value, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    }),
  remove: () => SecureStore.deleteItemAsync(KEY),
};
