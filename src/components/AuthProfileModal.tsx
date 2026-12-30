import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  LogOut,
  Mail,
  MapPin,
  Shield,
  User,
  X,
} from 'lucide-react';
import { AFRICA_COUNTRIES } from '../game/africaData';
import type { PlayerWeaponId } from '../game/types';
import { useFirebase } from '../firebase/FirebaseProvider';
import { SUPER_ADMIN_EMAIL } from '../firebase/platformService';

interface AuthProfileModalProps {
  initialTab?: 'signin' | 'register' | 'profile';
  onClose: () => void;
  onOpenAdmin?: () => void;
}

const ORIGIN_OPTIONS = [
  ...AFRICA_COUNTRIES.map((c) => c.name).sort(),
  'United States',
  'United Kingdom',
  'France',
  'Canada',
  'Germany',
  'Brazil',
  'India',
  'Japan',
  'Other',
];

export function AuthProfileModal({
  initialTab = 'signin',
  onClose,
  onOpenAdmin,
}: AuthProfileModalProps) {
  const {
    user,
    profile,
    isSuperAdmin,
    authBusy,
    authError,
    clearAuthError,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resetPassword,
    updateProfileData,
    signOutUser,
  } = useFirebase();

  const [tab, setTab] = useState<'signin' | 'register' | 'profile'>(
    user ? 'profile' : initialTab
  );
  const [notice, setNotice] = useState<string | null>(null);

  // Sign-in form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Registration & profile fields
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [fullName, setFullName] = useState(profile?.fullName ?? user?.displayName ?? '');
  const [callsign, setCallsign] = useState(profile?.callsign ?? '');
  const [countryOrigin, setCountryOrigin] = useState(profile?.countryOrigin ?? 'Nigeria');
  const [city, setCity] = useState(profile?.city ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [preferredWeapon, setPreferredWeapon] = useState<PlayerWeaponId>(
    profile?.preferredWeapon ?? 'jet'
  );

  useEffect(() => {
    if (user && tab !== 'profile') {
      setTab('profile');
    }
    if (profile) {
      setFullName(profile.fullName);
      setCallsign(profile.callsign);
      setCountryOrigin(profile.countryOrigin || 'Nigeria');
      setCity(profile.city || '');
      setBio(profile.bio || '');
      setPreferredWeapon(profile.preferredWeapon || 'jet');
    } else if (user?.displayName && !fullName) {
      setFullName(user.displayName);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, profile]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const res = await signInWithEmail(loginEmail, loginPassword);
    if (res) setNotice('Welcome back, Commander.');
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (!fullName.trim() || !callsign.trim() || !regEmail.trim() || regPassword.length < 6) {
      setNotice('Please complete name, callsign, email, and password (6+ chars).');
      return;
    }
    const res = await registerWithEmail({
      email: regEmail,
      password: regPassword,
      fullName,
      callsign,
      countryOrigin,
      city,
      bio,
      preferredWeapon,
    });
    if (res) {
      setNotice('Account created! Verification email sent. Profile saved to cloud.');
      setTab('profile');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const res = await updateProfileData({
      fullName: fullName.trim() || 'Commander',
      callsign: callsign.trim() || 'HAW-01',
      countryOrigin,
      city: city.trim(),
      bio: bio.trim(),
      preferredWeapon,
    });
    if (res) setNotice('Commander profile updated.');
  };

  const handleForgot = async () => {
    if (!loginEmail.trim()) {
      setNotice('Enter your email address first to receive a reset link.');
      return;
    }
    const ok = await resetPassword(loginEmail);
    if (ok) setNotice(`Password reset link sent to ${loginEmail.trim()}.`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Commander Authentication and Profile"
    >
      <div className="war-panel rounded-lg w-full max-w-[540px] max-h-[92vh] flex flex-col overflow-hidden border border-[#22f3ff]/35">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#22f3ff]/20 flex items-center justify-between gap-3 bg-[#040e1a]/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-md bg-[#22f3ff]/15 border border-[#22f3ff]/40 flex items-center justify-center text-[#22f3ff] shrink-0">
              {isSuperAdmin ? <Shield className="w-5 h-5 text-[#ffd166]" /> : <User className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-[#eef7ff] leading-tight truncate">
                {user ? 'Commander Profile' : 'HAW Command Account'}
              </h2>
              <p className="text-[11px] text-[#7ea1bc] truncate">
                {isSuperAdmin
                  ? 'Verified Google Super Admin Access'
                  : 'Sync campaigns, war records, and community ideas'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close account modal"
            className="p-1.5 rounded text-[#8ea9bf] hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs when signed out */}
        {!user && (
          <div className="grid grid-cols-2 border-b border-[#22f3ff]/15 bg-[#05101d]/70">
            <button
              onClick={() => {
                clearAuthError();
                setNotice(null);
                setTab('signin');
              }}
              className={`py-2.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                tab === 'signin'
                  ? 'text-[#22f3ff] border-b-2 border-[#22f3ff] bg-[#22f3ff]/10'
                  : 'text-[#8ea9bf] hover:text-[#eef7ff]'
              }`}
            >
              Sign In
            </button>
            <button
              onClick={() => {
                clearAuthError();
                setNotice(null);
                setTab('register');
              }}
              className={`py-2.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                tab === 'register'
                  ? 'text-[#22f3ff] border-b-2 border-[#22f3ff] bg-[#22f3ff]/10'
                  : 'text-[#8ea9bf] hover:text-[#eef7ff]'
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        <div className="war-scroll overflow-y-auto p-5 space-y-4">
          {authError && (
            <div className="rounded border border-[#ff3b5c]/50 bg-[#ff3b5c]/12 px-3 py-2 text-xs text-[#ffb1bf]">
              {authError}
            </div>
          )}
          {notice && (
            <div className="rounded border border-[#39ff9e]/45 bg-[#39ff9e]/10 px-3 py-2 text-xs text-[#9effce] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* SIGN IN VIEW */}
          {!user && tab === 'signin' && (
            <div className="space-y-4">
              <button
                type="button"
                disabled={authBusy}
                onClick={async () => {
                  setNotice(null);
                  const res = await signInWithGoogle();
                  if (res) {
                    setNotice(
                      res.email?.toLowerCase() === SUPER_ADMIN_EMAIL
                        ? 'Google Super Admin verified!'
                        : 'Signed in with Google.'
                    );
                  }
                }}
                className="w-full py-2.5 px-4 rounded-md bg-white text-[#121820] hover:bg-[#e8f0f8] font-bold text-sm flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/>
                  <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"/>
                  <path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"/>
                  <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/>
                </svg>
                <span>Continue with Google</span>
              </button>

              <div className="flex items-center gap-3 text-[10px] uppercase tracking-widest text-[#6f90a8]">
                <div className="h-px flex-1 bg-[#22f3ff]/15" />
                <span>or email &amp; password</span>
                <div className="h-px flex-1 bg-[#22f3ff]/15" />
              </div>

              <form onSubmit={handleLogin} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#6f90a8] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="commander@domain.com"
                      className="w-full pl-9 pr-3 py-2 rounded bg-[#030b14] border border-[#22f3ff]/25 text-sm text-[#eef7ff] focus:outline-none focus:border-[#22f3ff]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full px-3 py-2 rounded bg-[#030b14] border border-[#22f3ff]/25 text-sm text-[#eef7ff] focus:outline-none focus:border-[#22f3ff]"
                  />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={handleForgot}
                    className="text-xs text-[#7df9ff] hover:underline"
                  >
                    Forgot password?
                  </button>
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="war-btn-primary rounded px-5 py-2 text-xs font-bold uppercase tracking-wider disabled:opacity-60"
                  >
                    {authBusy ? 'Signing In...' : 'Sign In'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* REGISTER VIEW */}
          {!user && tab === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Amara Okafor"
                    className="w-full px-3 py-2 rounded bg-[#030b14] border border-[#22f3ff]/25 text-sm text-[#eef7ff] focus:outline-none focus:border-[#22f3ff]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                    Commander Callsign *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={callsign}
                    onChange={(e) => setCallsign(e.target.value)}
                    placeholder="e.g. FALCON-7"
                    className="w-full px-3 py-2 rounded bg-[#030b14] border border-[#22f3ff]/25 text-sm text-[#eef7ff] focus:outline-none focus:border-[#22f3ff]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="w-full px-3 py-2 rounded bg-[#030b14] border border-[#22f3ff]/25 text-sm text-[#eef7ff] focus:outline-none focus:border-[#22f3ff]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                    Password (6+ chars) *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Create strong password"
                    className="w-full px-3 py-2 rounded bg-[#030b14] border border-[#22f3ff]/25 text-sm text-[#eef7ff] focus:outline-none focus:border-[#22f3ff]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                    Where are you from? (Country) *
                  </label>
                  <select
                    value={countryOrigin}
                    onChange={(e) => setCountryOrigin(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-[#030b14] border border-[#22f3ff]/25 text-sm text-[#eef7ff] focus:outline-none focus:border-[#22f3ff]"
                  >
                    {ORIGIN_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                    City / Base
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Kigali, Lagos, Nairobi"
                    className="w-full px-3 py-2 rounded bg-[#030b14] border border-[#22f3ff]/25 text-sm text-[#eef7ff] focus:outline-none focus:border-[#22f3ff]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                  Preferred Combat Unit
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['jet', 'tank', 'mlrs'] as PlayerWeaponId[]).map((w) => (
                    <button
                      type="button"
                      key={w}
                      onClick={() => setPreferredWeapon(w)}
                      className={`py-1.5 rounded text-xs font-bold uppercase border ${
                        preferredWeapon === w
                          ? 'bg-[#22f3ff]/20 border-[#22f3ff] text-[#d6fbff]'
                          : 'bg-[#030b14] border-[#22f3ff]/20 text-[#8ea9bf]'
                      }`}
                    >
                      {w === 'jet' ? 'Fighter Jet' : w === 'tank' ? 'Battle Tank' : 'Rocket MLRS'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                  About You / Strategy Bio
                </label>
                <textarea
                  rows={2}
                  maxLength={320}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Share your tactical style, favorite African nation, or background..."
                  className="w-full px-3 py-2 rounded bg-[#030b14] border border-[#22f3ff]/25 text-sm text-[#eef7ff] focus:outline-none focus:border-[#22f3ff]"
                />
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="war-btn-primary w-full py-2.5 rounded text-xs font-bold uppercase tracking-wider disabled:opacity-60"
              >
                {authBusy ? 'Creating Account...' : 'Register Commander Account'}
              </button>
            </form>
          )}

          {/* AUTHENTICATED PROFILE VIEW */}
          {user && (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-[#041222] border border-[#22f3ff]/20 p-3.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-[#eef7ff] truncate">
                      {profile?.fullName || user.displayName || 'Commander'}
                    </span>
                    {isSuperAdmin ? (
                      <span className="px-2 py-0.5 rounded bg-[#ffd166]/20 border border-[#ffd166]/60 text-[10px] font-bold uppercase text-[#ffe294]">
                        Super Admin
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-[#22f3ff]/15 border border-[#22f3ff]/40 text-[10px] font-bold uppercase text-[#7df9ff]">
                        Commander
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#8ea9bf] truncate">{user.email}</div>
                  <div className="flex items-center gap-1.5 text-[11px] text-[#7ea1bc] mt-1">
                    <MapPin className="w-3 h-3 text-[#22f3ff]" />
                    <span>
                      {profile?.city ? `${profile.city}, ` : ''}
                      {profile?.countryOrigin || 'Africa'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {isSuperAdmin && onOpenAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAdmin();
                      }}
                      className="war-btn-neon-gold rounded px-3 py-1.5 text-[11px] font-bold uppercase flex items-center gap-1"
                    >
                      <Shield className="w-3.5 h-3.5" />
                      <span>Manage</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={signOutUser}
                    className="war-btn-ghost rounded px-3 py-1.5 text-[11px] font-semibold flex items-center gap-1"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-[#030b14] border border-[#22f3ff]/25 text-sm text-[#eef7ff] focus:outline-none focus:border-[#22f3ff]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                    Callsign
                  </label>
                  <input
                    type="text"
                    required
                    value={callsign}
                    onChange={(e) => setCallsign(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-[#030b14] border border-[#22f3ff]/25 text-sm text-[#eef7ff] focus:outline-none focus:border-[#22f3ff]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                    Country of Origin
                  </label>
                  <select
                    value={countryOrigin}
                    onChange={(e) => setCountryOrigin(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-[#030b14] border border-[#22f3ff]/25 text-sm text-[#eef7ff] focus:outline-none focus:border-[#22f3ff]"
                  >
                    {ORIGIN_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-[#030b14] border border-[#22f3ff]/25 text-sm text-[#eef7ff] focus:outline-none focus:border-[#22f3ff]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                  Preferred Unit
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['jet', 'tank', 'mlrs'] as PlayerWeaponId[]).map((w) => (
                    <button
                      type="button"
                      key={w}
                      onClick={() => setPreferredWeapon(w)}
                      className={`py-1.5 rounded text-xs font-bold uppercase border ${
                        preferredWeapon === w
                          ? 'bg-[#22f3ff]/20 border-[#22f3ff] text-[#d6fbff]'
                          : 'bg-[#030b14] border-[#22f3ff]/20 text-[#8ea9bf]'
                      }`}
                    >
                      {w === 'jet' ? 'Fighter Jet' : w === 'tank' ? 'Battle Tank' : 'Rocket MLRS'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                  About You / Bio
                </label>
                <textarea
                  rows={3}
                  maxLength={320}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full px-3 py-2 rounded bg-[#030b14] border border-[#22f3ff]/25 text-sm text-[#eef7ff] focus:outline-none focus:border-[#22f3ff]"
                />
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="war-btn-primary w-full py-2.5 rounded text-xs font-bold uppercase tracking-wider disabled:opacity-60"
              >
                {authBusy ? 'Saving...' : 'Save Commander Profile'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
