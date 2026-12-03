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
  signUp: (email: string, password: string, fleetName: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

/** Creates the owner's fleet document the first time they sign in. */
async function ensureFleet(user: User, fleetName?: string): Promise<void> {
  const ref = doc(db, 'fleets', user.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) return;
  const fleet: Fleet = {
    name: fleetName?.trim() || (user.displayName ? `${user.displayName}'s Fleet` : 'My Fleet'),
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
      await signInWithEmailAndPassword(auth, email.trim(), password);
    },
    async signUp(email, password, fleetName) {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: fleetName.trim() });
      await ensureFleet(cred.user, fleetName);
    },
    async signInWithGoogle() {
      const cred = await signInWithPopup(auth, new GoogleAuthProvider());
      await ensureFleet(cred.user);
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
