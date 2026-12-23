const KEY = 'voyago.session';

/**
 * Browsers have no secure store. sessionStorage forgets the session when the tab closes, and keeps
 * two tabs from spending the same one-time refresh token.
 */
export const storage = {
  read: async () => sessionStorage.getItem(KEY),
  write: async (value: string) => sessionStorage.setItem(KEY, value),
  remove: async () => sessionStorage.removeItem(KEY),
};
