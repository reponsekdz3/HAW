import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from './config';
import { handleFirestoreError, OperationType } from './errorHandler';

export interface WarRecordDoc {
  id: string;
  ownerId: string;
  campaignId: string;
  attackerId: string;
  attackerName: string;
  defenderId: string;
  defenderName: string;
  operationType: 'ground' | 'naval' | 'airborne' | 'missile_strike' | 'airstrike';
  outcome: 'victory' | 'defeat' | 'strike';
  weaponUsed: 'jet' | 'tank' | 'mlrs' | 'strategic';
  timeTakenSec: number;
  civilianCasualties: number;
  militaryKills: number;
  enemyLosses: number;
  playerLosses: number;
  structuresDestroyed: number;
  cratersCreated: number;
  damagePct: number;
  activities: string[];
  createdAt?: { seconds: number; nanoseconds: number } | null;
}

export interface CountryDamageDoc {
  id: string;
  ownerId: string;
  countryId: string;
  countryName: string;
  damagePct: number;
  civilianCasualties: number;
  militaryLosses: number;
  structuresDestroyed: number;
  cratersCount: number;
  timesAttacked: number;
  timeUnderFireSec: number;
  lastActivity: string;
  updatedAt?: { seconds: number; nanoseconds: number } | null;
}

export interface WarLogDoc {
  id: string;
  ownerId: string;
  campaignId: string;
  countryId: string;
  countryName: string;
  activityType:
    | 'airstrike'
    | 'missile_strike'
    | 'emp'
    | 'bunker_ko'
    | 'radar_ko'
    | 'fuel_ko'
    | 'artillery'
    | 'capture'
    | 'battle';
  summary: string;
  civilianCasualties: number;
  damageDelta: number;
  elapsedSec: number;
  createdAt?: { seconds: number; nanoseconds: number } | null;
}

export interface CampaignSummaryDoc {
  id: string;
  ownerId: string;
  playerNationId: string;
  playerNationName: string;
  difficulty: 'standard' | 'commander' | 'brutal';
  countriesCaptured: number;
  totalCivilianCasualties: number;
  totalMilitaryKills: number;
  totalStructuresDestroyed: number;
  totalTimeTakenSec: number;
  totalDamageEvents: number;
  status: 'active' | 'victory' | 'defeat';
  createdAt?: { seconds: number; nanoseconds: number } | null;
  updatedAt?: { seconds: number; nanoseconds: number } | null;
}

export interface WarArchiveBundle {
  records: WarRecordDoc[];
  countryDamage: CountryDamageDoc[];
  logs: WarLogDoc[];
  campaigns: CampaignSummaryDoc[];
}

function safeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 120);
}

function safeCode(code: string): string {
  const cleaned = code.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8);
  return cleaned.length >= 2 ? cleaned : 'UNK';
}

function clampStr(str: string, maxLen: number): string {
  const trimmed = str.trim();
  if (!trimmed) return 'Unknown';
  return trimmed.slice(0, maxLen);
}

function clampInt(n: number, maxVal: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(maxVal, Math.round(n)));
}

function clampNum(n: number, maxVal: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(maxVal, Math.round(n * 100) / 100));
}

export async function recordCampaignStart(
  campaignId: string,
  playerNationId: string,
  playerNationName: string,
  difficulty: 'standard' | 'commander' | 'brutal'
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  const path = 'campaignSummaries';
  try {
    await setDoc(doc(db, path, campaignId), {
      ownerId: user.uid,
      playerNationId: safeCode(playerNationId),
      playerNationName: clampStr(playerNationName, 80),
      difficulty,
      countriesCaptured: 1,
      totalCivilianCasualties: 0,
      totalMilitaryKills: 0,
      totalStructuresDestroyed: 0,
      totalTimeTakenSec: 0,
      totalDamageEvents: 0,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${campaignId}`);
  }
}

export async function syncCampaignSummary(
  campaignId: string,
  stats: {
    countriesCaptured: number;
    totalCivilianCasualties: number;
    totalMilitaryKills: number;
    totalStructuresDestroyed: number;
    totalTimeTakenSec: number;
    totalDamageEvents: number;
    status: 'active' | 'victory' | 'defeat';
  }
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  const path = 'campaignSummaries';
  const ref = doc(db, path, campaignId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return false;
    const prev = snap.data();
    if (prev.status !== 'active') return false;
    await updateDoc(ref, {
      countriesCaptured: clampInt(stats.countriesCaptured, 100),
      totalCivilianCasualties: clampInt(stats.totalCivilianCasualties, 100000000),
      totalMilitaryKills: clampInt(stats.totalMilitaryKills, 10000000),
      totalStructuresDestroyed: clampInt(stats.totalStructuresDestroyed, 100000),
      totalTimeTakenSec: clampNum(stats.totalTimeTakenSec, 8640000),
      totalDamageEvents: clampInt(stats.totalDamageEvents, 1000000),
      status: stats.status,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${path}/${campaignId}`);
  }
}

export async function saveWarRecord(input: {
  campaignId: string;
  attackerId: string;
  attackerName: string;
  defenderId: string;
  defenderName: string;
  operationType: WarRecordDoc['operationType'];
  outcome: WarRecordDoc['outcome'];
  weaponUsed: WarRecordDoc['weaponUsed'];
  timeTakenSec: number;
  civilianCasualties: number;
  militaryKills: number;
  enemyLosses: number;
  playerLosses: number;
  structuresDestroyed: number;
  cratersCreated: number;
  damagePct: number;
  activities: string[];
}): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const id = safeId('rec');
  const path = 'warRecords';
  const cleanActivities = input.activities
    .map((s) => clampStr(s, 160))
    .filter(Boolean)
    .slice(0, 10);

  try {
    await setDoc(doc(db, path, id), {
      ownerId: user.uid,
      campaignId: input.campaignId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 120),
      attackerId: safeCode(input.attackerId),
      attackerName: clampStr(input.attackerName, 80),
      defenderId: safeCode(input.defenderId),
      defenderName: clampStr(input.defenderName, 80),
      operationType: input.operationType,
      outcome: input.outcome,
      weaponUsed: input.weaponUsed,
      timeTakenSec: clampNum(input.timeTakenSec, 864000),
      civilianCasualties: clampInt(input.civilianCasualties, 10000000),
      militaryKills: clampInt(input.militaryKills, 1000000),
      enemyLosses: clampInt(input.enemyLosses, 1000000),
      playerLosses: clampInt(input.playerLosses, 1000000),
      structuresDestroyed: clampInt(input.structuresDestroyed, 10000),
      cratersCreated: clampInt(input.cratersCreated, 100000),
      damagePct: clampNum(input.damagePct, 100),
      activities: cleanActivities,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${id}`);
  }
}

export async function upsertCountryDamage(input: {
  countryId: string;
  countryName: string;
  damageDelta: number;
  civilianCasualtiesDelta: number;
  militaryLossesDelta: number;
  structuresDestroyedDelta: number;
  cratersDelta: number;
  timeUnderFireDelta: number;
  lastActivity: string;
}): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  const code = safeCode(input.countryId);
  const docId = `${user.uid}_${code}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
  const path = 'countryDamage';
  const ref = doc(db, path, docId);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const prev = snap.data();
      await updateDoc(ref, {
        countryName: clampStr(input.countryName, 80),
        damagePct: clampNum((Number(prev.damagePct) || 0) + input.damageDelta, 100),
        civilianCasualties: clampInt(
          (Number(prev.civilianCasualties) || 0) + input.civilianCasualtiesDelta,
          50000000
        ),
        militaryLosses: clampInt(
          (Number(prev.militaryLosses) || 0) + input.militaryLossesDelta,
          5000000
        ),
        structuresDestroyed: clampInt(
          (Number(prev.structuresDestroyed) || 0) + input.structuresDestroyedDelta,
          50000
        ),
        cratersCount: clampInt((Number(prev.cratersCount) || 0) + input.cratersDelta, 500000),
        timesAttacked: clampInt((Number(prev.timesAttacked) || 0) + 1, 100000),
        timeUnderFireSec: clampNum(
          (Number(prev.timeUnderFireSec) || 0) + input.timeUnderFireDelta,
          8640000
        ),
        lastActivity: clampStr(input.lastActivity, 160),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: user.uid,
        countryId: code,
        countryName: clampStr(input.countryName, 80),
        damagePct: clampNum(input.damageDelta, 100),
        civilianCasualties: clampInt(input.civilianCasualtiesDelta, 50000000),
        militaryLosses: clampInt(input.militaryLossesDelta, 5000000),
        structuresDestroyed: clampInt(input.structuresDestroyedDelta, 50000),
        cratersCount: clampInt(input.cratersDelta, 500000),
        timesAttacked: 1,
        timeUnderFireSec: clampNum(input.timeUnderFireDelta, 8640000),
        lastActivity: clampStr(input.lastActivity, 160),
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${docId}`);
  }
}

export async function appendWarLog(input: {
  campaignId: string;
  countryId: string;
  countryName: string;
  activityType: WarLogDoc['activityType'];
  summary: string;
  civilianCasualties: number;
  damageDelta: number;
  elapsedSec: number;
}): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const id = safeId('log');
  const path = 'warLogs';
  try {
    await setDoc(doc(db, path, id), {
      ownerId: user.uid,
      campaignId: input.campaignId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 120),
      countryId: safeCode(input.countryId),
      countryName: clampStr(input.countryName, 80),
      activityType: input.activityType,
      summary: clampStr(input.summary, 180),
      civilianCasualties: clampInt(input.civilianCasualties, 5000000),
      damageDelta: clampNum(input.damageDelta, 100),
      elapsedSec: clampNum(input.elapsedSec, 8640000),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${id}`);
  }
}

export async function loadWarArchive(): Promise<WarArchiveBundle> {
  const user = auth.currentUser;
  if (!user) {
    return { records: [], countryDamage: [], logs: [], campaigns: [] };
  }

  const uid = user.uid;
  try {
    const [recSnap, dmgSnap, logSnap, campSnap] = await Promise.all([
      getDocs(query(collection(db, 'warRecords'), where('ownerId', '==', uid), limit(50))),
      getDocs(query(collection(db, 'countryDamage'), where('ownerId', '==', uid), limit(60))),
      getDocs(query(collection(db, 'warLogs'), where('ownerId', '==', uid), limit(60))),
      getDocs(query(collection(db, 'campaignSummaries'), where('ownerId', '==', uid), limit(25))),
    ]);

    const ts = (v?: { seconds: number; nanoseconds: number } | null) =>
      v ? v.seconds * 1000 + Math.floor(v.nanoseconds / 1e6) : 0;

    return {
      records: recSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<WarRecordDoc, 'id'>) }))
        .sort((a, b) => ts(b.createdAt) - ts(a.createdAt))
        .slice(0, 30),
      countryDamage: dmgSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CountryDamageDoc, 'id'>) }))
        .sort((a, b) => (b.civilianCasualties || 0) - (a.civilianCasualties || 0))
        .slice(0, 60),
      logs: logSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<WarLogDoc, 'id'>) }))
        .sort((a, b) => ts(b.createdAt) - ts(a.createdAt))
        .slice(0, 40),
      campaigns: campSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CampaignSummaryDoc, 'id'>) }))
        .sort((a, b) => ts(b.updatedAt) - ts(a.updatedAt))
        .slice(0, 15),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'warRecords|countryDamage|warLogs|campaignSummaries');
  }
}
