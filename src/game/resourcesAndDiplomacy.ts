import { COUNTRIES_BY_ID } from './africaData';
import type { CampaignState, DiplomacyStatus, ResourceKind } from './types';

export interface CountryResources {
  oil: number;         // oil/gas yield per tick cycle
  minerals: number;    // gold, diamonds, cobalt, iron, copper
  agriculture: number; // grain, cocoa, coffee, livestock, Nile/fertile valley food
}

export interface CountryReliefInfo {
  elevationM: number;
  peakName: string;
  terrainLabel: string;
  climateZone: string;
  reliefPalette: [string, string, string]; // low, mid, high
  seed: number;
}

/**
 * Real-world inspired resource endowments across Africa.
 */
const RESOURCE_OVERRIDES: Record<string, CountryResources> = {
  NGA: { oil: 18, minerals: 7, agriculture: 13 },
  DZA: { oil: 17, minerals: 8, agriculture: 7 },
  LBY: { oil: 19, minerals: 5, agriculture: 3 },
  AGO: { oil: 16, minerals: 12, agriculture: 7 },
  EGY: { oil: 11, minerals: 6, agriculture: 14 },
  ZAF: { oil: 4, minerals: 20, agriculture: 12 },
  COD: { oil: 5, minerals: 21, agriculture: 11 },
  GHA: { oil: 8, minerals: 14, agriculture: 13 },
  ETH: { oil: 2, minerals: 6, agriculture: 17 },
  KEN: { oil: 3, minerals: 6, agriculture: 15 },
  MAR: { oil: 2, minerals: 13, agriculture: 13 },
  TZA: { oil: 4, minerals: 12, agriculture: 14 },
  ZMB: { oil: 1, minerals: 17, agriculture: 9 },
  BWA: { oil: 1, minerals: 18, agriculture: 6 },
  NAM: { oil: 2, minerals: 15, agriculture: 6 },
  ZWE: { oil: 1, minerals: 15, agriculture: 10 },
  SDN: { oil: 10, minerals: 9, agriculture: 12 },
  SSD: { oil: 13, minerals: 4, agriculture: 8 },
  CIV: { oil: 5, minerals: 7, agriculture: 16 },
  CMR: { oil: 9, minerals: 8, agriculture: 12 },
  GAB: { oil: 14, minerals: 10, agriculture: 6 },
  GNQ: { oil: 15, minerals: 4, agriculture: 5 },
  COG: { oil: 13, minerals: 7, agriculture: 7 },
  MOZ: { oil: 9, minerals: 10, agriculture: 11 },
  MDG: { oil: 2, minerals: 9, agriculture: 14 },
  TUN: { oil: 6, minerals: 7, agriculture: 11 },
  SEN: { oil: 5, minerals: 8, agriculture: 11 },
  UGA: { oil: 6, minerals: 6, agriculture: 15 },
  MLI: { oil: 1, minerals: 14, agriculture: 8 },
  NER: { oil: 5, minerals: 12, agriculture: 6 },
  TCD: { oil: 11, minerals: 6, agriculture: 7 },
  MRT: { oil: 4, minerals: 13, agriculture: 5 },
  GIN: { oil: 1, minerals: 16, agriculture: 10 },
  BFA: { oil: 1, minerals: 12, agriculture: 9 },
  SLE: { oil: 1, minerals: 13, agriculture: 9 },
  LBR: { oil: 1, minerals: 11, agriculture: 10 },
  RWA: { oil: 1, minerals: 8, agriculture: 13 },
  BDI: { oil: 1, minerals: 6, agriculture: 12 },
  MWI: { oil: 1, minerals: 5, agriculture: 13 },
  SOM: { oil: 2, minerals: 4, agriculture: 9 },
  SOL: { oil: 3, minerals: 5, agriculture: 7 },
  ERI: { oil: 2, minerals: 10, agriculture: 7 },
  DJI: { oil: 2, minerals: 4, agriculture: 4 },
  TGO: { oil: 1, minerals: 9, agriculture: 10 },
  BEN: { oil: 2, minerals: 5, agriculture: 11 },
  GMB: { oil: 1, minerals: 3, agriculture: 9 },
  GNB: { oil: 1, minerals: 4, agriculture: 10 },
  CAF: { oil: 2, minerals: 12, agriculture: 8 },
  LSO: { oil: 1, minerals: 7, agriculture: 8 },
  SWZ: { oil: 1, minerals: 6, agriculture: 10 },
  ESH: { oil: 2, minerals: 11, agriculture: 3 },
};

const RELIEF_OVERRIDES: Record<string, Partial<CountryReliefInfo>> = {
  TZA: { elevationM: 5895, peakName: 'Mt. Kilimanjaro', terrainLabel: 'Volcanic Highlands & Rift Valley' },
  KEN: { elevationM: 5199, peakName: 'Mt. Kenya', terrainLabel: 'Great Rift Escarpment & Savanna' },
  UGA: { elevationM: 5109, peakName: 'Mt. Stanley (Rwenzori)', terrainLabel: 'Highland Lakes & Forest' },
  COD: { elevationM: 5109, peakName: 'Mt. Stanley', terrainLabel: 'Congo Basin Canopy & Rift Peaks' },
  ETH: { elevationM: 4550, peakName: 'Ras Dashen', terrainLabel: 'Ethiopian Highlands Plateau' },
  RWA: { elevationM: 4507, peakName: 'Mt. Karisimbi', terrainLabel: 'Thousand Hills Volcanic Range' },
  MAR: { elevationM: 4167, peakName: 'Jbel Toubkal', terrainLabel: 'High Atlas Alpine Ridge' },
  CMR: { elevationM: 4040, peakName: 'Mt. Cameroon', terrainLabel: 'Volcanic Coast & Rainforest' },
  LSO: { elevationM: 3482, peakName: 'Thabana Ntlenyana', terrainLabel: 'Drakensberg Alpine Kingdom' },
  ZAF: { elevationM: 3450, peakName: 'Mafadi', terrainLabel: 'Drakensberg Escarpment & Highveld' },
  TCD: { elevationM: 3415, peakName: 'Emi Koussi', terrainLabel: 'Tibesti Volcanic Massif' },
  SSD: { elevationM: 3187, peakName: 'Kinyeti', terrainLabel: 'Imatong Mountains & Sudd Basin' },
  ERI: { elevationM: 3018, peakName: 'Emba Soira', terrainLabel: 'Red Sea Highland Escarpment' },
  SDN: { elevationM: 3042, peakName: 'Deriba Caldera', terrainLabel: 'Jebel Marra & Nile Valley' },
  DZA: { elevationM: 2908, peakName: 'Mt. Tahat', terrainLabel: 'Ahaggar Massif & Grand Erg' },
  EGY: { elevationM: 2629, peakName: 'Mt. Catherine', terrainLabel: 'Sinai Peaks & Nile Delta' },
  MDG: { elevationM: 2876, peakName: 'Maromokotro', terrainLabel: 'Central Granite Highlands' },
  AGO: { elevationM: 2620, peakName: 'Morro de Moco', terrainLabel: 'Bie Plateau & Atlantic Escarpment' },
  NAM: { elevationM: 2573, peakName: 'Königstein', terrainLabel: 'Namib Dunes & Brandberg Massif' },
  NGA: { elevationM: 2419, peakName: 'Chappal Waddi', terrainLabel: 'Jos Plateau & Niger Delta' },
  LBY: { elevationM: 2267, peakName: 'Bikku Bitti', terrainLabel: 'Saharan Basin & Akakus Plateau' },
  MOZ: { elevationM: 2436, peakName: 'Monte Binga', terrainLabel: 'Coastal Plain & Chimanimani' },
  ZWE: { elevationM: 2592, peakName: 'Mt. Nyangani', terrainLabel: 'Eastern Highlands & Matobo Hills' },
  ZMB: { elevationM: 2329, peakName: 'Mafinga Central', terrainLabel: 'Copperbelt Plateau & Zambezi' },
  TUN: { elevationM: 1544, peakName: 'Jebel ech Chambi', terrainLabel: 'Dorsal Atlas & Saharan Chotts' },
  GHA: { elevationM: 885, peakName: 'Mt. Afadja', terrainLabel: 'Ashanti Uplands & Coastal Basin' },
};

function hashCode(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getCountryResources(countryId: string): CountryResources {
  const ov = RESOURCE_OVERRIDES[countryId];
  if (ov) return ov;
  const def = COUNTRIES_BY_ID[countryId];
  if (!def) return { oil: 3, minerals: 5, agriculture: 6 };
  return {
    oil: def.biome === 'sahara' ? 6 : 2,
    minerals: def.biome === 'jungle' ? 8 : 6,
    agriculture: def.biome === 'sahara' ? 4 : def.biome === 'jungle' ? 10 : 9,
  };
}

export function getCountryRelief(countryId: string): CountryReliefInfo {
  const def = COUNTRIES_BY_ID[countryId];
  const ov = RELIEF_OVERRIDES[countryId];
  const biome = def?.biome ?? 'savanna';
  const palette: [string, string, string] =
    biome === 'sahara'
      ? ['#6f5232', '#b38953', '#ead4a4']
      : biome === 'jungle'
      ? ['#143426', '#286441', '#5da36b']
      : ['#3c4b2c', '#768248', '#c6ba76'];
  const defaultElev = biome === 'sahara' ? 1420 : biome === 'jungle' ? 1180 : 1650;
  return {
    elevationM: ov?.elevationM ?? defaultElev,
    peakName: ov?.peakName ?? `${def?.shortName ?? countryId} Ridge`,
    terrainLabel:
      ov?.terrainLabel ??
      (biome === 'sahara'
        ? 'Arid Erg Dunes & Rocky Plateau'
        : biome === 'jungle'
        ? 'Equatorial Canopy & River Basin'
        : 'Savanna Plateau & Escarpment'),
    climateZone:
      biome === 'sahara'
        ? 'Arid / Desert'
        : biome === 'jungle'
        ? 'Tropical Rainforest'
        : 'Savanna / Highland',
    reliefPalette: palette,
    seed: hashCode(countryId),
  };
}

export const RESOURCE_TRADE_VALUE: Record<ResourceKind, number> = {
  oil: 3.4,        // budget $ per oil unit sold
  minerals: 4.0,   // budget $ per mineral unit sold
  agriculture: 2.2 // budget $ per grain unit sold
};

export const RESOURCE_BUY_COST: Record<ResourceKind, number> = {
  oil: 4.4,
  minerals: 5.2,
  agriculture: 3.0,
};

export const DIPLOMACY_COSTS = {
  pact: 80,      // Non-Aggression Pact
  alliance: 190, // Full Military Alliance
  aid: 110,      // Request Allied Air/Troop Aid
};

export function getDiplomacyStatus(
  state: CampaignState,
  factionA: string,
  factionB: string
): DiplomacyStatus {
  if (factionA === factionB) return 'allied';
  const relA = state.diplomacy[factionA]?.[factionB];
  if (relA) return relA;
  const relB = state.diplomacy[factionB]?.[factionA];
  if (relB) return relB;
  return 'neutral';
}

export function setDiplomacyStatus(
  state: CampaignState,
  factionA: string,
  factionB: string,
  status: DiplomacyStatus
): void {
  if (factionA === factionB) return;
  if (!state.diplomacy[factionA]) state.diplomacy[factionA] = {};
  if (!state.diplomacy[factionB]) state.diplomacy[factionB] = {};
  state.diplomacy[factionA][factionB] = status;
  state.diplomacy[factionB][factionA] = status;
}

export function areFactionsFriendly(
  state: CampaignState,
  factionA: string,
  factionB: string
): boolean {
  const rel = getDiplomacyStatus(state, factionA, factionB);
  return rel === 'pact' || rel === 'allied';
}

export function tradeResourceForBudget(
  state: CampaignState,
  factionId: string,
  kind: ResourceKind,
  amount = 20
): boolean {
  const fac = state.factions[factionId];
  if (!fac) return false;
  if (fac.resources[kind] < amount) return false;
  fac.resources[kind] -= amount;
  fac.treasury += Math.round(amount * RESOURCE_TRADE_VALUE[kind]);
  return true;
}

export function buyResourceWithBudget(
  state: CampaignState,
  factionId: string,
  kind: ResourceKind,
  amount = 20
): boolean {
  const fac = state.factions[factionId];
  if (!fac) return false;
  const cost = Math.round(amount * RESOURCE_BUY_COST[kind]);
  if (fac.treasury < cost) return false;
  fac.treasury -= cost;
  fac.resources[kind] += amount;
  return true;
}

export function computeFactionNetRates(
  state: CampaignState,
  factionId: string,
  economyMult = 1,
  resourceMult = 1
): { budget: number; oil: number; minerals: number; agriculture: number; upkeep: number } {
  const owned = Object.values(state.countries).filter((c) => c.ownerId === factionId);
  let budget = 0;
  let oil = 0;
  let minerals = 0;
  let agriculture = 0;
  let upkeep = 0;

  for (const c of owned) {
    const def = COUNTRIES_BY_ID[c.id];
    const base = getCountryResources(c.id);
    if (def) budget += (def.economy * 0.55 + c.factoryLevel * 3.5) * economyMult;
    oil += (base.oil * 0.16 + c.factoryLevel * 0.55) * resourceMult;
    minerals += (base.minerals * 0.14 + c.fortLevel * 0.35) * resourceMult;
    agriculture += (base.agriculture * 0.18 + (c.damagePct > 40 ? -0.4 : 0.35)) * resourceMult;
    upkeep += c.troops * 0.012 + c.armor * 0.055 + c.air * 0.08;
  }

  // Allied trade bonus: +1.5 oil/minerals/agri per allied faction
  const allies = Object.keys(state.factions).filter(
    (otherId) => otherId !== factionId && getDiplomacyStatus(state, factionId, otherId) === 'allied'
  );
  if (allies.length > 0) {
    budget += allies.length * 4.5;
    oil += allies.length * 0.6;
    minerals += allies.length * 0.5;
    agriculture += allies.length * 0.7;
  }

  const oilDrain = owned.reduce((s, c) => s + c.armor * 0.032 + c.air * 0.045, 0);
  const foodDrain = owned.reduce((s, c) => s + c.troops * 0.014, 0);

  return {
    budget: Math.round((budget - upkeep) * 10) / 10,
    oil: Math.round((oil - oilDrain) * 10) / 10,
    minerals: Math.round(minerals * 10) / 10,
    agriculture: Math.round((agriculture - foodDrain) * 10) / 10,
    upkeep: Math.round(upkeep * 10) / 10,
  };
}

export function proposeDiplomacyAction(
  state: CampaignState,
  targetFactionId: string,
  action: 'pact' | 'alliance' | 'war' | 'aid'
): { ok: boolean; message: string } {
  const playerId = state.playerFactionId;
  const playerFac = state.factions[playerId];
  const targetFac = state.factions[targetFactionId];
  if (!playerFac || !targetFac || targetFactionId === playerId || targetFac.eliminated) {
    return { ok: false, message: 'Invalid faction target.' };
  }
  const current = getDiplomacyStatus(state, playerId, targetFactionId);
  const tName = targetFac.name;

  if (action === 'war') {
    setDiplomacyStatus(state, playerId, targetFactionId, 'war');
    return { ok: true, message: `Declared war on ${tName}! Treaties dissolved.` };
  }

  if (action === 'pact') {
    if (current === 'pact' || current === 'allied') {
      return { ok: false, message: `Already on friendly terms with ${tName}.` };
    }
    if (playerFac.treasury < DIPLOMACY_COSTS.pact) {
      return { ok: false, message: `Need $${DIPLOMACY_COSTS.pact} budget for Non-Aggression Pact.` };
    }
    playerFac.treasury -= DIPLOMACY_COSTS.pact;
    setDiplomacyStatus(state, playerId, targetFactionId, 'pact');
    playerFac.score += 35;
    return { ok: true, message: `Non-Aggression Pact signed with ${tName}.` };
  }

  if (action === 'alliance') {
    if (current === 'allied') {
      return { ok: false, message: `Already allied with ${tName}.` };
    }
    if (playerFac.treasury < DIPLOMACY_COSTS.alliance || playerFac.resources.minerals < 15) {
      return { ok: false, message: `Need $${DIPLOMACY_COSTS.alliance} & 15 Minerals for Alliance.` };
    }
    playerFac.treasury -= DIPLOMACY_COSTS.alliance;
    playerFac.resources.minerals -= 15;
    setDiplomacyStatus(state, playerId, targetFactionId, 'allied');
    playerFac.score += 90;
    return { ok: true, message: `Military Alliance forged with ${tName}! Shared logistics active.` };
  }

  // Request Allied Air/Troop Aid
  if (current !== 'allied') {
    return { ok: false, message: 'Only allied nations send military aid.' };
  }
  if (playerFac.treasury < DIPLOMACY_COSTS.aid) {
    return { ok: false, message: `Need $${DIPLOMACY_COSTS.aid} logistics fee for Allied Aid.` };
  }
  const home =
    state.countries[playerId]?.ownerId === playerId
      ? state.countries[playerId]
      : Object.values(state.countries).find((c) => c.ownerId === playerId);
  if (!home) return { ok: false, message: 'No friendly base available for aid drop.' };
  playerFac.treasury -= DIPLOMACY_COSTS.aid;
  home.troops = Math.min(home.maxTroops + 40, home.troops + 18);
  home.armor += 4;
  home.air += 2;
  playerFac.resources.oil += 25;
  return { ok: true, message: `${tName} delivered +18 troops, +4 armor, +2 jets & +25 Oil!` };
}
