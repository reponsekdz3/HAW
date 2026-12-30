import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from './config';
import { testFirestoreConnection } from './errorHandler';
import {
  checkIsSuperAdminUser,
  DEFAULT_APP_CONFIG,
  getUserProfile,
  loadAppConfig,
  upsertUserProfile,
  type AppConfigDoc,
  type UserProfileDoc,
} from './platformService';

export interface EmailRegisterPayload {
  email: string;
  password: string;
  fullName: string;
  callsign: string;
  countryOrigin: string;
  city: string;
  bio: string;
  preferredWeapon: 'jet' | 'tank' | 'mlrs';
}

export interface ProfileUpdatePayload {
  fullName: string;
  callsign: string;
  countryOrigin: string;
  city: string;
  bio: string;
  preferredWeapon: 'jet' | 'tank' | 'mlrs';
}

interface FirebaseContextValue {
  user: User | null;
  profile: UserProfileDoc | null;
  appConfig: AppConfigDoc;
  isSuperAdmin: boolean;
  authReady: boolean;
  dbConnected: boolean;
  authBusy: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<User | null>;
  signInWithEmail: (email: string, password: string) => Promise<User | null>;
  registerWithEmail: (payload: EmailRegisterPayload) => Promise<User | null>;
  resetPassword: (email: string) => Promise<boolean>;
  updateProfileData: (payload: ProfileUpdatePayload) => Promise<UserProfileDoc | null>;
  refreshProfile: () => Promise<void>;
  refreshAppConfig: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue>({
  user: null,
  profile: null,
  appConfig: DEFAULT_APP_CONFIG,
  isSuperAdmin: false,
  authReady: false,
  dbConnected: false,
  authBusy: false,
  authError: null,
  clearAuthError: () => {},
  signInWithGoogle: async () => null,
  signInWithEmail: async () => null,
  registerWithEmail: async () => null,
  resetPassword: async () => false,
  updateProfileData: async () => null,
  refreshProfile: async () => {},
  refreshAppConfig: async () => {},
  signOutUser: async () => {},
});

function formatAuthErr(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Authentication error.';
  return raw
    .replace('Firebase: ', '')
    .replace(/\(auth\/([^)]+)\)\.?/, (_, code: string) => {
      if (code === 'email-already-in-use') return '(Email already registered — try Sign In)';
      if (code === 'invalid-credential' || code === 'wrong-password')
        return '(Invalid email or password)';
      if (code === 'weak-password') return '(Password must be at least 6 characters)';
      if (code === 'popup-closed-by-user') return '(Google sign-in popup closed)';
      return `(${code})`;
    });
}

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileDoc | null>(null);
  const [appConfig, setAppConfig] = useState<AppConfigDoc>(DEFAULT_APP_CONFIG);
  const [authReady, setAuthReady] = useState(false);
  const [dbConnected, setDbConnected] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const isSuperAdmin = checkIsSuperAdminUser(user);

  const refreshAppConfig = useCallback(async () => {
    const cfg = await loadAppConfig();
    setAppConfig(cfg);
  }, []);

  const hydrateUserProfile = useCallback(async (nextUser: User) => {
    const existing = await getUserProfile(nextUser.uid);
    const superFlag = checkIsSuperAdminUser(nextUser);
    if (existing) {
      if (superFlag && existing.role !== 'super_admin') {
        try {
          const promoted = await upsertUserProfile({
            uid: nextUser.uid,
            email: nextUser.email ?? existing.email,
            fullName: existing.fullName,
            callsign: existing.callsign,
            countryOrigin: existing.countryOrigin,
            city: existing.city,
            bio: existing.bio,
            preferredWeapon: existing.preferredWeapon,
            authProvider: 'google.com',
            isSuperAdmin: true,
          });
          setProfile(promoted);
          return;
        } catch {
          setProfile({ ...existing, role: 'super_admin' });
          return;
        }
      }
      setProfile(existing);
      return;
    }

    const isGoogle = (nextUser.providerData ?? []).some((p) => p.providerId === 'google.com');
    if (isGoogle) {
      try {
        const created = await upsertUserProfile({
          uid: nextUser.uid,
          email: nextUser.email ?? 'commander@haw.africa',
          fullName: nextUser.displayName ?? 'Commander',
          callsign: (nextUser.displayName ?? 'HAW').split(' ')[0].toUpperCase().slice(0, 14),
          countryOrigin: 'Africa',
          city: '',
          bio: superFlag ? 'HAW Supreme Platform Administrator' : '',
          preferredWeapon: 'jet',
          authProvider: 'google.com',
          isSuperAdmin: superFlag,
        });
        setProfile(created);
      } catch (err) {
        console.warn('Auto profile creation skipped:', err);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    testFirestoreConnection().then((ok) => {
      if (active) setDbConnected(ok);
    });
    loadAppConfig().then((cfg) => {
      if (active) setAppConfig(cfg);
    });

    const unsub = onAuthStateChanged(auth, (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void hydrateUserProfile(nextUser);
      } else {
        setProfile(null);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [hydrateUserProfile]);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await hydrateUserProfile(cred.user);
      return cred.user;
    } catch (err) {
      setAuthError(formatAuthErr(err));
      return null;
    } finally {
      setAuthBusy(false);
    }
  }, [hydrateUserProfile]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<User | null> => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        await hydrateUserProfile(cred.user);
        return cred.user;
      } catch (err) {
        setAuthError(formatAuthErr(err));
        return null;
      } finally {
        setAuthBusy(false);
      }
    },
    [hydrateUserProfile]
  );

  const registerWithEmail = useCallback(
    async (payload: EmailRegisterPayload): Promise<User | null> => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        const cred = await createUserWithEmailAndPassword(
          auth,
          payload.email.trim(),
          payload.password
        );
        await updateProfile(cred.user, { displayName: payload.fullName.trim() });
        void sendEmailVerification(cred.user).catch(() => {});
        const saved = await upsertUserProfile({
          uid: cred.user.uid,
          email: cred.user.email ?? payload.email.trim(),
          fullName: payload.fullName,
          callsign: payload.callsign,
          countryOrigin: payload.countryOrigin,
          city: payload.city,
          bio: payload.bio,
          preferredWeapon: payload.preferredWeapon,
          authProvider: 'password',
          isSuperAdmin: false,
        });
        setProfile(saved);
        return cred.user;
      } catch (err) {
        setAuthError(formatAuthErr(err));
        return null;
      } finally {
        setAuthBusy(false);
      }
    },
    []
  );

  const resetPassword = useCallback(async (email: string): Promise<boolean> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return true;
    } catch (err) {
      setAuthError(formatAuthErr(err));
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const updateProfileData = useCallback(
    async (payload: ProfileUpdatePayload): Promise<UserProfileDoc | null> => {
      if (!user) return null;
      setAuthBusy(true);
      setAuthError(null);
      try {
        await updateProfile(user, { displayName: payload.fullName.trim() });
        const isGoogle = (user.providerData ?? []).some((p) => p.providerId === 'google.com');
        const saved = await upsertUserProfile({
          uid: user.uid,
          email: user.email ?? 'commander@haw.africa',
          fullName: payload.fullName,
          callsign: payload.callsign,
          countryOrigin: payload.countryOrigin,
          city: payload.city,
          bio: payload.bio,
          preferredWeapon: payload.preferredWeapon,
          authProvider: isGoogle ? 'google.com' : 'password',
          isSuperAdmin: checkIsSuperAdminUser(user),
        });
        setProfile(saved);
        return saved;
      } catch (err) {
        setAuthError(formatAuthErr(err));
        return null;
      } finally {
        setAuthBusy(false);
      }
    },
    [user]
  );

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    await hydrateUserProfile(user);
  }, [user, hydrateUserProfile]);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOut(auth);
      setProfile(null);
    } catch (err) {
      setAuthError(formatAuthErr(err));
    } finally {
      setAuthBusy(false);
    }
  }, []);

  return (
    <FirebaseContext.Provider
      value={{
        user,
        profile,
        appConfig,
        isSuperAdmin,
        authReady,
        dbConnected,
        authBusy,
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        resetPassword,
        updateProfileData,
        refreshProfile,
        refreshAppConfig,
        signOutUser,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase() {
  return useContext(FirebaseContext);
}
