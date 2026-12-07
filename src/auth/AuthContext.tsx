import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  updateProfile,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import type { Fleet } from '../types';

interface AuthState {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  /** Without a fleet name the account is for a driver joining someone else's fleet. */
  signUp: (email: string, password: string, fleetName?: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

// The fleet name typed on the sign-up form. The app shell may call
// ensureFleet as soon as the account exists, before signUp gets to it,
// so both paths need to see the name the owner chose.
let pendingFleetName = '';

/** Creates the owner's fleet document the first time they sign in. */
async function ensureFleet(user: User, fleetName?: string): Promise<void> {
  const ref = doc(db, 'fleets', user.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) return;
  const chosen = (fleetName || pendingFleetName).trim();
  const fleet: Fleet = {
    name: chosen || (user.displayName ? `${user.displayName}'s Fleet` : 'My Fleet'),
    ownerUid: user.uid,
    ownerEmail: user.email ?? '',
    serviceIntervalKm: 10000,
    createdAt: new Date().toISOString(),
  };
  await setDoc(ref, fleet);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => onAuthStateChanged(auth, u => { setUser(u); setLoading(false); }), []);

  const value: AuthState = {
    user,
    loading,
    async signIn(email, password) {
      pendingFleetName = '';
      await signInWithEmailAndPassword(auth, email.trim(), password);
    },
    async signUp(email, password, fleetName) {
      pendingFleetName = fleetName ?? '';
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (!fleetName) return;
      await updateProfile(cred.user, { displayName: fleetName.trim() });
      await ensureFleet(cred.user, fleetName);
    },
    async signInWithGoogle() {
      pendingFleetName = '';
      // The app shell creates the fleet, once it knows this is not a driver's login.
      await signInWithPopup(auth, new GoogleAuthProvider());
    },
    async resetPassword(email) {
      await sendPasswordResetEmail(auth, email.trim());
    },
    async signOut() {
      await fbSignOut(auth);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

// eslint-disable-next-line react-refresh/only-export-components
export { ensureFleet };
