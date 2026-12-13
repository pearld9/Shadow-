import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Ensure persistent session across browser refreshes
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Ignore if restricted by private browsing storage policy
});

export const googleAuthProvider = new GoogleAuthProvider();
// Always prompt account selection so independent users can switch accounts cleanly
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const logOut = () => signOut(auth);

export function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  switch (code) {
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Allow popups for this site and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in was cancelled before completion.';
    case 'auth/unauthorized-domain':
      return 'This domain is not listed in Firebase Console > Authentication > Settings > Authorized domains.';
    case 'auth/network-request-failed':
      return 'Network error while contacting authentication servers. Check your connection and retry.';
    case 'auth/user-token-expired':
    case 'auth/invalid-user-token':
      return 'Your session has expired. Please sign in again.';
    default:
      return error instanceof Error
        ? error.message
        : 'Authentication could not be completed. Please try again.';
  }
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in.');
  }

  const sendWithToken = async (forceRefresh: boolean) => {
    const token = await user.getIdToken(forceRefresh);
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    if (typeof init.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return fetch(input, { ...init, headers });
  };

  let res = await sendWithToken(false);
  // Retry once with a freshly minted ID token if session token expired mid-flight
  if (res.status === 401) {
    res = await sendWithToken(true);
    if (res.status === 401) {
      await signOut(auth);
    }
  }
  return res;
}
