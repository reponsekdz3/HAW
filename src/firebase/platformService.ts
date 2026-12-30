import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db } from './config';
import { handleFirestoreError, OperationType } from './errorHandler';
import type { CampaignSummaryDoc, CountryDamageDoc, WarRecordDoc } from './warLogService';

export const SUPER_ADMIN_EMAIL = 'reponsekdz01@gmail.com';

export interface UserProfileDoc {
  uid: string;
  email: string;
  fullName: string;
  callsign: string;
  countryOrigin: string;
  city: string;
  bio: string;
  preferredWeapon: 'jet' | 'tank' | 'mlrs';
  role: 'commander' | 'super_admin';
  authProvider: 'google.com' | 'password';
  createdAt?: { seconds: number; nanoseconds: number } | null;
  updatedAt?: { seconds: number; nanoseconds: number } | null;
}

export type FeedbackCategory = 'feature' | 'bug' | 'balance' | 'strategy' | 'praise';
export type FeedbackStatus = 'open' | 'planned' | 'shipped' | 'archived';

export interface FeedbackPostDoc {
  id: string;
  authorId: string;
  authorName: string;
  authorCallsign: string;
  authorCountry: string;
  category: FeedbackCategory;
  title: string;
  message: string;
  status: FeedbackStatus;
  adminReply: string;
  upvotes: number;
  upvotedBy: string[];
  createdAt?: { seconds: number; nanoseconds: number } | null;
  updatedAt?: { seconds: number; nanoseconds: number } | null;
}

export interface AppConfigDoc {
  bannerText: string;
  bannerTone: 'info' | 'warning' | 'alert' | 'event';
  bannerEnabled: boolean;
  economyMultiplier: number;
  resourceMultiplier: number;
  featuredNationId: string;
  maintenanceNote: string;
  updatedBy: string;
  updatedAt?: { seconds: number; nanoseconds: number } | null;
}

export const DEFAULT_APP_CONFIG: AppConfigDoc = {
  bannerText: 'Season I Live: Strategic Resources, Diplomacy & Long-Range Strikes across 51 African Nations.',
  bannerTone: 'event',
  bannerEnabled: true,
  economyMultiplier: 1.0,
  resourceMultiplier: 1.0,
  featuredNationId: 'NGA',
  maintenanceNote: '',
  updatedBy: 'HAW Command',
};

export function checkIsSuperAdminUser(user: {
  email?: string | null;
  emailVerified?: boolean;
  providerData?: Array<{ providerId?: string }>;
} | null): boolean {
  if (!user || !user.email || !user.emailVerified) return false;
  const emailMatch = user.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
  const googleProvider = (user.providerData ?? []).some((p) => p.providerId === 'google.com');
  return emailMatch && googleProvider;
}

function clamp(str: string, maxLen: number, fallback = ''): string {
  const s = (str ?? '').trim();
  return (s || fallback).slice(0, maxLen);
}

function safeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 120);
}

function ts(v?: { seconds: number; nanoseconds: number } | null): number {
  return v ? v.seconds * 1000 + Math.floor(v.nanoseconds / 1e6) : 0;
}

export async function getUserProfile(uid: string): Promise<UserProfileDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'userProfiles', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfileDoc;
  } catch (err) {
    console.warn('Profile fetch skipped:', err);
    return null;
  }
}

export async function upsertUserProfile(input: {
  uid: string;
  email: string;
  fullName: string;
  callsign: string;
  countryOrigin: string;
  city: string;
  bio: string;
  preferredWeapon: 'jet' | 'tank' | 'mlrs';
  authProvider: 'google.com' | 'password';
  isSuperAdmin: boolean;
}): Promise<UserProfileDoc> {
  const ref = doc(db, 'userProfiles', input.uid);
  const existing = await getDoc(ref);
  const role: UserProfileDoc['role'] = input.isSuperAdmin
    ? 'super_admin'
    : existing.exists() && existing.data().role === 'super_admin'
    ? 'super_admin'
    : 'commander';

  const cleanFullName = clamp(input.fullName, 80, 'Commander');
  const cleanCallsign = clamp(input.callsign, 40, 'HAW-PILOT');
  const cleanCountry = clamp(input.countryOrigin, 80, 'Africa');
  const cleanCity = clamp(input.city, 80, '');
  const cleanBio = clamp(input.bio, 320, '');

  try {
    if (existing.exists()) {
      await updateDoc(ref, {
        fullName: cleanFullName,
        callsign: cleanCallsign,
        countryOrigin: cleanCountry,
        city: cleanCity,
        bio: cleanBio,
        preferredWeapon: input.preferredWeapon,
        role,
        authProvider: input.authProvider,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: input.uid,
        email: clamp(input.email, 120, 'pilot@haw.africa'),
        fullName: cleanFullName,
        callsign: cleanCallsign,
        countryOrigin: cleanCountry,
        city: cleanCity,
        bio: cleanBio,
        preferredWeapon: input.preferredWeapon,
        role,
        authProvider: input.authProvider,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const fresh = await getDoc(ref);
    return (fresh.data() as UserProfileDoc) ?? {
      uid: input.uid,
      email: input.email,
      fullName: cleanFullName,
      callsign: cleanCallsign,
      countryOrigin: cleanCountry,
      city: cleanCity,
      bio: cleanBio,
      preferredWeapon: input.preferredWeapon,
      role,
      authProvider: input.authProvider,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `userProfiles/${input.uid}`);
  }
}

export async function listAllProfiles(): Promise<UserProfileDoc[]> {
  try {
    const snap = await getDocs(query(collection(db, 'userProfiles'), limit(100)));
    return snap.docs
      .map((d) => d.data() as UserProfileDoc)
      .sort((a, b) => ts(b.updatedAt) - ts(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'userProfiles');
  }
}

export async function listFeedbackPosts(): Promise<FeedbackPostDoc[]> {
  try {
    const snap = await getDocs(query(collection(db, 'feedbackPosts'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<FeedbackPostDoc, 'id'>) }))
      .sort((a, b) => ts(b.createdAt) - ts(a.createdAt));
  } catch (err) {
    console.warn('Feedback list unavailable:', err);
    return [];
  }
}

export async function createFeedbackPost(input: {
  authorName: string;
  authorCallsign: string;
  authorCountry: string;
  category: FeedbackCategory;
  title: string;
  message: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to share feedback or ideas.');
  const id = safeId('fb');
  try {
    await setDoc(doc(db, 'feedbackPosts', id), {
      authorId: user.uid,
      authorName: clamp(input.authorName, 80, user.displayName ?? 'Commander'),
      authorCallsign: clamp(input.authorCallsign, 40, 'HAW-PILOT'),
      authorCountry: clamp(input.authorCountry, 80, 'Africa'),
      category: input.category,
      title: clamp(input.title, 100, 'Feedback'),
      message: clamp(input.message, 800, 'No details provided.'),
      status: 'open',
      adminReply: '',
      upvotes: 0,
      upvotedBy: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `feedbackPosts/${id}`);
  }
}

export async function toggleFeedbackUpvote(post: FeedbackPostDoc): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to upvote ideas.');
  const hasVoted = post.upvotedBy.includes(user.uid);
  const nextVoted = hasVoted
    ? post.upvotedBy.filter((u) => u !== user.uid)
    : [...post.upvotedBy, user.uid].slice(0, 500);
  try {
    await updateDoc(doc(db, 'feedbackPosts', post.id), {
      upvotes: nextVoted.length,
      upvotedBy: nextVoted,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `feedbackPosts/${post.id}`);
  }
}

export async function updateFeedbackAdmin(
  postId: string,
  status: FeedbackStatus,
  adminReply: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'feedbackPosts', postId), {
      status,
      adminReply: clamp(adminReply, 400, ''),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `feedbackPosts/${postId}`);
  }
}

export async function deleteFeedbackPost(postId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'feedbackPosts', postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `feedbackPosts/${postId}`);
  }
}

export async function loadAppConfig(): Promise<AppConfigDoc> {
  try {
    const snap = await getDoc(doc(db, 'appConfig', 'live'));
    if (!snap.exists()) return DEFAULT_APP_CONFIG;
    return { ...DEFAULT_APP_CONFIG, ...(snap.data() as Partial<AppConfigDoc>) };
  } catch {
    return DEFAULT_APP_CONFIG;
  }
}

export async function saveAppConfig(input: Omit<AppConfigDoc, 'updatedAt'>): Promise<void> {
  const cleanCode = input.featuredNationId.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8);
  try {
    await setDoc(doc(db, 'appConfig', 'live'), {
      bannerText: clamp(input.bannerText, 220, ''),
      bannerTone: input.bannerTone,
      bannerEnabled: Boolean(input.bannerEnabled),
      economyMultiplier: Math.max(0.5, Math.min(3.0, Number(input.economyMultiplier) || 1)),
      resourceMultiplier: Math.max(0.5, Math.min(3.0, Number(input.resourceMultiplier) || 1)),
      featuredNationId: cleanCode.length >= 2 ? cleanCode : 'NGA',
      maintenanceNote: clamp(input.maintenanceNote, 220, ''),
      updatedBy: clamp(input.updatedBy, 120, SUPER_ADMIN_EMAIL),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appConfig/live');
  }
}

export interface AdminWarOversight {
  campaigns: CampaignSummaryDoc[];
  countryDamage: CountryDamageDoc[];
  warRecords: WarRecordDoc[];
}

export async function loadAdminWarOversight(): Promise<AdminWarOversight> {
  try {
    const [campSnap, dmgSnap, recSnap] = await Promise.all([
      getDocs(query(collection(db, 'campaignSummaries'), limit(80))),
      getDocs(query(collection(db, 'countryDamage'), limit(120))),
      getDocs(query(collection(db, 'warRecords'), limit(80))),
    ]);
    return {
      campaigns: campSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CampaignSummaryDoc, 'id'>) }))
        .sort((a, b) => ts(b.updatedAt) - ts(a.updatedAt)),
      countryDamage: dmgSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CountryDamageDoc, 'id'>) }))
        .sort((a, b) => (b.civilianCasualties || 0) - (a.civilianCasualties || 0)),
      warRecords: recSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<WarRecordDoc, 'id'>) }))
        .sort((a, b) => ts(b.createdAt) - ts(a.createdAt)),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'campaignSummaries|countryDamage|warRecords');
  }
}
