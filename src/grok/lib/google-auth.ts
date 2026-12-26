// @ts-nocheck
/**
 * Real Google Workspace Authentication via Firebase Auth.
 * Access tokens are cached strictly in memory (never stored in localStorage/sessionStorage)
 * and cleared automatically on sign-out via onAuthStateChanged.
 */
import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  type User,
} from "firebase/auth";
import firebaseConfig from "../../../firebase-applet-config.json";
import { GOOGLE_SCOPES } from "./google";

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of GOOGLE_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: "select_account" });

let isSigningIn = false;
let cachedAccessToken: string | null = null;
let cachedUser: User | null = null;
let initialized = false;

type Listener = (state: { user: User | null; token: string | null; checking: boolean }) => void;
const listeners = new Set<Listener>();
let checkingState = true;

function emit() {
  const snapshot = { user: cachedUser, token: cachedAccessToken, checking: checkingState };
  listeners.forEach((fn) => fn(snapshot));
}

export function subscribeGoogleAuth(fn: Listener) {
  listeners.add(fn);
  fn({ user: cachedUser, token: cachedAccessToken, checking: checkingState });
  return () => {
    listeners.delete(fn);
  };
}

export function initGoogleAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void,
) {
  if (initialized) {
    if (cachedUser && cachedAccessToken) onAuthSuccess?.(cachedUser, cachedAccessToken);
    else if (!checkingState) onAuthFailure?.();
    return () => {};
  }
  initialized = true;
  return onAuthStateChanged(auth, async (user: User | null) => {
    checkingState = false;
    if (user && cachedAccessToken) {
      cachedUser = user;
      emit();
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!user) {
      cachedUser = null;
      cachedAccessToken = null;
      emit();
      onAuthFailure?.();
    } else if (!isSigningIn) {
      // User session exists from Firebase persistence but in-memory OAuth token is empty after reload
      cachedUser = user;
      cachedAccessToken = null;
      emit();
      onAuthFailure?.();
    }
  });
}

export async function googleSignIn(): Promise<{ user: User; accessToken: string }> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error("Could not retrieve Google access token. Please allow pop-ups and try again.");
    }
    cachedUser = result.user;
    cachedAccessToken = credential.accessToken;
    checkingState = false;
    emit();
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getGoogleToken(): string | null {
  return cachedAccessToken;
}

export function getGoogleUser(): User | null {
  return cachedUser;
}

export function clearGoogleToken() {
  cachedAccessToken = null;
  emit();
}

export async function googleLogout() {
  cachedAccessToken = null;
  cachedUser = null;
  await auth.signOut();
  emit();
}
