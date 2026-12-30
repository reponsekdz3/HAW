import {
  AFRICA_COUNTRIES,
  COUNTRIES_BY_ID,
  TOTAL_AFRICA_COUNT,
  getAllReachableNeighbors,
  isMaritimeCrossing,
} from './africaData';
import {
  areFactionsFriendly,
  getCountryResources,
  setDiplomacyStatus,
} from './resourcesAndDiplomacy';
import type {
  ActiveAssault,
  BattleLogEntry,
  CampaignState,
  DamageActivityEntry,
  DifficultyLevel,
  DestructibleStructure,
  EndRunSnapshot,
  FactionState,
  HeroInputState,
  HeroVehicle,
  InfantryRole,
  OperationMode,
  PlayerWeaponId,
  TacticalArenaState,
  TacticalStance,
  TacticalUnit,
  TacticalUnitKind,
  TerrainProp,
} from './types';
import { UPGRADE_COSTS, WEAPON_LOADOUTS } from './types';

export const ARENA_W = 1280;
export const ARENA_H = 720;

export const UNIT_COSTS: Record<TacticalUnitKind, number> = {
  infantry: 20,
  tank: 48,
  artillery: 62,
};

export const AIRSTRIKE_CP_COST = 70;
export const RALLY_CP_COST = 35;

export interface SimEvent {
  type:
    | 'capture'
    | 'assault_launch'
    | 'airstrike'
    | 'clash_start'
    | 'upgrade'
    | 'victory'
    | 'defeat'
    | 'explosion';
  countryId?: string;
  fromCountryId?: string;
  toCountryId?: string;
  factionId?: string;
  x?: number;
  y?: number;
  intensity?: number;
}

export function createInitialCampaign(
  playerFactionId: string,
  difficulty: DifficultyLevel = 'standard'
): CampaignState {
  const chosenId = COUNTRIES_BY_ID[playerFactionId] ? playerFactionId : 'NGA';
  const countries: CampaignState['countries'] = {};
  const factions: CampaignState['factions'] = {};

  const aiScale =
    difficulty === 'standard' ? 0.9 : difficulty === 'commander' ? 1.05 : 1.22;

  for (const def of AFRICA_COUNTRIES) {
    const isPlayer = def.id === chosenId;
    const mult = isPlayer ? 1.15 : aiScale;
    const troops = Math.round(def.baseTroops * mult);
    countries[def.id] = {
      id: def.id,
      ownerId: def.id,
      troops,
      maxTroops: Math.round(def.baseTroops * 2.1 + 40),
      armor: Math.round(def.baseArmor * mult),
      air: Math.round(def.baseAir * mult),
      fortLevel: 0,
      factoryLevel: 0,
      airbaseLevel: def.baseAir >= 12 ? 1 : 0,
      morale: 92,
      underAttackTimer: 0,
      captureFlash: 0,
      damagePct: 0,
      civilianCasualties: 0,
      militaryLosses: 0,
      structuresDestroyed: 0,
      cratersCount: 0,
      timesAttacked: 0,
      timeUnderFireSec: 0,
      lastActivity: 'Peacetime readiness',
    };

    factions[def.id] = {
      id: def.id,
      name: def.name,
      color: def.color,
      treasury: isPlayer ? 260 : Math.round(def.economy * 10),
      doctrine: def.doctrine,
      isPlayer,
      aiCooldown: isPlayer ? 999 : 3.5 + (hashString(def.id) % 10),
      score: isPlayer ? 100 : 0,
      territoriesLost: 0,
      territoriesCaptured: 0,
      eliminated: false,
      resources: {
        oil: isPlayer ? 85 : Math.round(getCountryResources(def.id).oil * 4 + 20),
        minerals: isPlayer ? 70 : Math.round(getCountryResources(def.id).minerals * 4 + 15),
        agriculture: isPlayer ? 95 : Math.round(getCountryResources(def.id).agriculture * 4 + 25),
      },
    };
  }

  return {
    campaignId: `camp_${chosenId}_${Date.now()}`.replace(/[^a-zA-Z0-9_\-]/g, ''),
    playerFactionId: chosenId,
    difficulty,
    elapsedSeconds: 0,
    day: 1,
    speed: 1,
    airstrikeCooldown: 0,
    rallyCooldown: 0,
    countries,
    factions,
    assaults: [],
    logs: [
      {
        id: 'init',
        text: `${COUNTRIES_BY_ID[chosenId].name} assumes continental command.`,
        tone: 'ally',
        time: 0,
      },
    ],
    damageFeed: [],
    totalCivilianCasualties: 0,
    totalMilitaryKills: 0,
    totalStructuresDestroyed: 0,
    totalDamageEvents: 0,
    battlesWon: 0,
    battlesLost: 0,
    airstrikesUsed: 0,
    diplomacy: {},
    economyMultiplier: 1,
    resourceMultiplier: 1,
    outcome: 'none',
  };
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function pushLog(
  state: CampaignState,
  text: string,
  tone: BattleLogEntry['tone']
): void {
  state.logs.unshift({
    id: `${Math.round(state.elapsedSeconds * 100)}-${state.logs.length}`,
    text,
    tone,
    time: state.elapsedSeconds,
  });
  if (state.logs.length > 24) {
    state.logs.length = 24;
  }
}

export function getOwnedCountries(
  state: CampaignState,
  factionId: string
): string[] {
  return Object.values(state.countries)
    .filter((c) => c.ownerId === factionId)
    .map((c) => c.id);
}

export function getAttackableTargets(
  state: CampaignState,
  fromCountryId: string
): string[] {
  const from = state.countries[fromCountryId];
  if (!from) return [];
  return getAllReachableNeighbors(fromCountryId).filter((neighborId) => {
    const n = state.countries[neighborId];
    return n && n.ownerId !== from.ownerId;
  });
}

export function getLongRangeTargets(
  state: CampaignState,
  fromCountryId: string
): string[] {
  const from = state.countries[fromCountryId];
  if (!from) return [];
  const bordering = new Set(getAllReachableNeighbors(fromCountryId));
  return Object.keys(state.countries).filter((id) => {
    const c = state.countries[id];
    return c && id !== fromCountryId && c.ownerId !== from.ownerId && !bordering.has(id);
  });
}

export function recordCountryDamageEvent(
  state: CampaignState,
  input: {
    countryId: string;
    activityType: DamageActivityEntry['activityType'];
    summary: string;
    civilianCasualties: number;
    militaryLosses: number;
    structuresDestroyed?: number;
    cratersDelta?: number;
    damageDelta: number;
    timeUnderFireDelta?: number;
  }
): DamageActivityEntry | null {
  const country = state.countries[input.countryId];
  if (!country) return null;
  const def = COUNTRIES_BY_ID[input.countryId];
  const civ = Math.max(0, Math.round(input.civilianCasualties));
  const mil = Math.max(0, Math.round(input.militaryLosses));
  const str = Math.max(0, Math.round(input.structuresDestroyed ?? 0));
  const craters = Math.max(0, Math.round(input.cratersDelta ?? 0));
  const dmg = Math.max(0, Math.round(input.damageDelta * 10) / 10);

  country.damagePct = Math.min(100, Math.round((country.damagePct + dmg) * 10) / 10);
  country.civilianCasualties += civ;
  country.militaryLosses += mil;
  country.structuresDestroyed += str;
  country.cratersCount += craters;
  country.timesAttacked += 1;
  country.timeUnderFireSec = Math.round((country.timeUnderFireSec + (input.timeUnderFireDelta ?? 0)) * 10) / 10;
  country.lastActivity = input.summary;

  state.totalCivilianCasualties += civ;
  state.totalMilitaryKills += mil;
  state.totalStructuresDestroyed += str;
  state.totalDamageEvents += 1;

  const entry: DamageActivityEntry = {
    id: `dmg-${Math.round(state.elapsedSeconds * 1000)}-${state.totalDamageEvents}`,
    countryId: input.countryId,
    countryName: def?.name ?? input.countryId,
    activityType: input.activityType,
    summary: input.summary,
    civilianCasualties: civ,
    damageDelta: dmg,
    elapsedSec: Math.round(state.elapsedSeconds * 10) / 10,
  };
  state.damageFeed.unshift(entry);
  if (state.damageFeed.length > 60) {
    state.damageFeed.length = 60;
  }
  return entry;
}

export function launchLongRangeOperation(
  state: CampaignState,
  fromCountryId: string,
  toCountryId: string,
  mode: 'airborne' | 'missile_strike',
  troopRatio = 0.65
): ActiveAssault | boolean | null {
  const from = state.countries[fromCountryId];
  const to = state.countries[toCountryId];
  if (!from || !to || from.ownerId === to.ownerId) return null;
  const attackerFaction = state.factions[from.ownerId];
  if (!attackerFaction) return null;
  const targetName = COUNTRIES_BY_ID[toCountryId]?.name ?? toCountryId;

  if (mode === 'missile_strike') {
    if (attackerFaction.treasury < UPGRADE_COSTS.missileStrike) return null;
    attackerFaction.treasury -= UPGRADE_COSTS.missileStrike;
    const ownedAir = getOwnedCountries(state, from.ownerId).reduce(
      (s, id) => s + state.countries[id].airbaseLevel,
      0
    );
    const dmgTroops = Math.min(to.troops - 3, 28 + ownedAir * 8);
    const dmgArmor = Math.min(to.armor, 4 + Math.floor(ownedAir * 1.5));
    to.troops = Math.max(3, to.troops - Math.max(8, dmgTroops));
    to.armor = Math.max(0, to.armor - dmgArmor);
    to.fortLevel = Math.max(0, to.fortLevel - (to.fortLevel > 0 ? 1 : 0));
    to.morale = Math.max(35, to.morale - 18);
    to.underAttackTimer = 4.2;
    to.captureFlash = 1.0;
    attackerFaction.score += 65;
    state.airstrikesUsed += 1;

    const civCas = Math.round(140 + Math.max(8, dmgTroops) * 14 + ownedAir * 35);
    recordCountryDamageEvent(state, {
      countryId: toCountryId,
      activityType: 'missile_strike',
      summary: `Long-range cruise missile strike from ${COUNTRIES_BY_ID[fromCountryId]?.shortName ?? fromCountryId} hit ${targetName} (-${Math.max(8, dmgTroops)} garrison, ${civCas} civ.)`,
      civilianCasualties: civCas,
      militaryLosses: Math.max(8, dmgTroops),
      structuresDestroyed: 1,
      cratersDelta: 4,
      damageDelta: 11.5,
      timeUnderFireDelta: 18,
    });
    pushLog(
      state,
      `Missile strike hit ${targetName} (${civCas} civ. casualties).`,
      'capture'
    );
    return true;
  }

  // Airborne invasion against ANY non-bordering country!
  if (from.troops < 14) return null;
  if (attackerFaction.treasury < UPGRADE_COSTS.airborneCost) return null;
  const dup = state.assaults.find(
    (a) => a.fromCountryId === fromCountryId && a.toCountryId === toCountryId
  );
  if (dup) return null;

  attackerFaction.treasury -= UPGRADE_COSTS.airborneCost;
  const sentTroops = Math.max(10, Math.floor(from.troops * troopRatio));
  const sentArmor = Math.floor(from.armor * Math.min(0.6, troopRatio));
  const sentAir = Math.floor(from.air * 0.75);

  from.troops -= sentTroops;
  from.armor = Math.max(0, from.armor - sentArmor);
  from.air = Math.max(0, from.air - Math.floor(sentAir * 0.25));

  const assault: ActiveAssault = {
    id: `air-${Math.round(state.elapsedSeconds * 1000)}-${fromCountryId}-${toCountryId}`,
    attackerFactionId: from.ownerId,
    fromCountryId,
    toCountryId,
    troops: sentTroops,
    maxTroops: sentTroops,
    armor: sentArmor,
    air: sentAir,
    progress: 0,
    phase: 'marching',
    clashTimer: 0,
    isNaval: false,
    isLongRange: true,
    operationType: 'airborne',
    isPlayerInvolved:
      from.ownerId === state.playerFactionId ||
      to.ownerId === state.playerFactionId,
  };
  state.assaults.push(assault);
  to.underAttackTimer = Math.max(to.underAttackTimer, 3.5);
  pushLog(
    state,
    `Airborne strike force launched on ${targetName} (${sentTroops} troops).`,
    'ally'
  );
  return assault;
}

export function getTerrainDefenseBonus(countryId: string): number {
  const biome = COUNTRIES_BY_ID[countryId]?.biome ?? 'savanna';
  if (biome === 'jungle') return 1.24;
  if (biome === 'sahara') return 1.1;
  return 1.04;
}

export function calculateCombatPower(
  troops: number,
  armor: number,
  air: number,
  morale: number,
  fortLevel: number,
  isDefender: boolean,
  targetCountryId: string
): number {
  const moraleFactor = 0.65 + (Math.max(30, Math.min(100, morale)) / 100) * 0.35;
  const base = troops + armor * 3.1 + air * 4.2;
  if (!isDefender) {
    return base * moraleFactor;
  }
  const fortMult = 1 + fortLevel * 0.24;
  const terrainMult = getTerrainDefenseBonus(targetCountryId);
  return base * moraleFactor * fortMult * terrainMult;
}

export function calculateWinOdds(
  state: CampaignState,
  fromCountryId: string,
  toCountryId: string,
  troopRatio = 0.72
): number {
  const from = state.countries[fromCountryId];
  const to = state.countries[toCountryId];
  if (!from || !to) return 0;
  const sentTroops = Math.max(1, Math.floor(from.troops * troopRatio));
  const sentArmor = Math.floor(from.armor * troopRatio);
  const sentAir = Math.floor(from.air * 0.8);
  const atk = calculateCombatPower(sentTroops, sentArmor, sentAir, from.morale, 0, false, toCountryId);
  const def = calculateCombatPower(to.troops, to.armor, to.air, to.morale, to.fortLevel, true, toCountryId);
  if (atk + def <= 0) return 0.5;
  return Math.max(0.05, Math.min(0.95, atk / (atk + def)));
}

export function launchAssault(
  state: CampaignState,
  fromCountryId: string,
  toCountryId: string,
  troopRatio = 0.72
): ActiveAssault | null {
  const from = state.countries[fromCountryId];
  const to = state.countries[toCountryId];
  if (!from || !to || from.ownerId === to.ownerId) return null;
  const reachable = getAllReachableNeighbors(fromCountryId);
  if (!reachable.includes(toCountryId)) return null;
  if (from.troops < 10) return null;

  // Prevent duplicate simultaneous assault from the exact same origin to target
  const existing = state.assaults.find(
    (a) => a.fromCountryId === fromCountryId && a.toCountryId === toCountryId
  );
  if (existing) return null;

  const sentTroops = Math.max(8, Math.floor(from.troops * troopRatio));
  const sentArmor = Math.floor(from.armor * troopRatio);
  const sentAir = Math.floor(from.air * Math.min(0.85, troopRatio + 0.1));

  from.troops -= sentTroops;
  from.armor = Math.max(0, from.armor - sentArmor);
  from.air = Math.max(0, from.air - Math.floor(sentAir * 0.35));

  const attackerFaction = state.factions[from.ownerId];
  const isPlayerInvolved =
    from.ownerId === state.playerFactionId ||
    to.ownerId === state.playerFactionId;

  const assault: ActiveAssault = {
    id: `aslt-${Math.round(state.elapsedSeconds * 1000)}-${fromCountryId}-${toCountryId}`,
    attackerFactionId: from.ownerId,
    fromCountryId,
    toCountryId,
    troops: sentTroops,
    maxTroops: sentTroops,
    armor: sentArmor,
    air: sentAir,
    progress: 0,
    phase: 'marching',
    clashTimer: 0,
    isNaval: isMaritimeCrossing(fromCountryId, toCountryId),
    operationType: isMaritimeCrossing(fromCountryId, toCountryId) ? 'naval' : 'ground',
    isPlayerInvolved,
  };

  state.assaults.push(assault);
  to.underAttackTimer = Math.max(to.underAttackTimer, 2.5);
  if (from.ownerId !== to.ownerId) {
    setDiplomacyStatus(state, from.ownerId, to.ownerId, 'war');
  }

  if (isPlayerInvolved) {
    const atkName = attackerFaction?.name ?? fromCountryId;
    const defName = COUNTRIES_BY_ID[toCountryId]?.name ?? toCountryId;
    pushLog(
      state,
      from.ownerId === state.playerFactionId
        ? `Assault launched on ${defName} (${sentTroops} troops).`
        : `${atkName} is invading ${defName}!`,
      from.ownerId === state.playerFactionId ? 'ally' : 'enemy'
    );
  }

  return assault;
}

export function purchaseUpgrade(
  state: CampaignState,
  countryId: string,
  kind: 'fort' | 'factory' | 'airbase' | 'reinforce'
): boolean {
  const country = state.countries[countryId];
  if (!country) return false;
  const faction = state.factions[country.ownerId];
  if (!faction) return false;

  if (kind === 'fort') {
    if (country.fortLevel >= UPGRADE_COSTS.fort.length) return false;
    const cost = UPGRADE_COSTS.fort[country.fortLevel];
    if (faction.treasury < cost) return false;
    faction.treasury -= cost;
    country.fortLevel += 1;
    country.morale = Math.min(100, country.morale + 5);
    if (faction.isPlayer) {
      pushLog(
        state,
        `Fortification Lv.${country.fortLevel} completed in ${COUNTRIES_BY_ID[countryId].shortName}.`,
        'ally'
      );
    }
    return true;
  }

  if (kind === 'factory') {
    if (country.factoryLevel >= UPGRADE_COSTS.factory.length) return false;
    const cost = UPGRADE_COSTS.factory[country.factoryLevel];
    if (faction.treasury < cost) return false;
    faction.treasury -= cost;
    country.factoryLevel += 1;
    country.armor += 5;
    if (faction.isPlayer) {
      pushLog(
        state,
        `Armor plant Lv.${country.factoryLevel} built in ${COUNTRIES_BY_ID[countryId].shortName}.`,
        'ally'
      );
    }
    return true;
  }

  if (kind === 'airbase') {
    if (country.airbaseLevel >= UPGRADE_COSTS.airbase.length) return false;
    const cost = UPGRADE_COSTS.airbase[country.airbaseLevel];
    if (faction.treasury < cost) return false;
    faction.treasury -= cost;
    country.airbaseLevel += 1;
    country.air += 5;
    if (faction.isPlayer) {
      pushLog(
        state,
        `Airbase Lv.${country.airbaseLevel} online in ${COUNTRIES_BY_ID[countryId].shortName}.`,
        'ally'
      );
    }
    return true;
  }

  if (kind === 'reinforce') {
    const cost = UPGRADE_COSTS.reinforce;
    if (faction.treasury < cost) return false;
    faction.treasury -= cost;
    country.troops = Math.min(country.maxTroops + 40, country.troops + 24);
    country.armor += 3;
    country.morale = Math.min(100, country.morale + 6);
    if (faction.isPlayer) {
      pushLog(
        state,
        `Reinforcements deployed to ${COUNTRIES_BY_ID[countryId].shortName}.`,
        'ally'
      );
    }
    return true;
  }

  return false;
}

export function triggerMapAirstrike(
  state: CampaignState,
  targetCountryId: string
): boolean {
  const player = state.factions[state.playerFactionId];
  const target = state.countries[targetCountryId];
  if (!player || !target || target.ownerId === state.playerFactionId) return false;
  if (state.airstrikeCooldown > 0) return false;
  if (player.treasury < UPGRADE_COSTS.airstrike) return false;

  const ownedAirbases = getOwnedCountries(state, state.playerFactionId).reduce(
    (sum, id) => sum + state.countries[id].airbaseLevel,
    0
  );
  const strikeDamage = 18 + ownedAirbases * 6;
  player.treasury -= UPGRADE_COSTS.airstrike;
  state.airstrikeCooldown = 12;
  state.airstrikesUsed += 1;

  target.troops = Math.max(4, target.troops - strikeDamage);
  target.armor = Math.max(0, target.armor - Math.max(2, Math.floor(strikeDamage * 0.22)));
  target.morale = Math.max(40, target.morale - 12);
  target.underAttackTimer = 3.0;
  target.captureFlash = 1.0;
  player.score += 35;

  const civCas = Math.round(65 + strikeDamage * 8 + ownedAirbases * 18);
  recordCountryDamageEvent(state, {
    countryId: targetCountryId,
    activityType: 'airstrike',
    summary: `Air strike hit ${COUNTRIES_BY_ID[targetCountryId].shortName} infrastructure (-${strikeDamage} troops, ${civCas} civ.)`,
    civilianCasualties: civCas,
    militaryLosses: strikeDamage,
    structuresDestroyed: 1,
    cratersDelta: 3,
    damageDelta: 7.5,
    timeUnderFireDelta: 12,
  });

  pushLog(
    state,
    `Airstrike hit ${COUNTRIES_BY_ID[targetCountryId].shortName} (-${strikeDamage} garrison, ${civCas} civ.).`,
    'capture'
  );
  return true;
}

export function chooseAIAssault(
  state: CampaignState,
  faction: FactionState
): { fromId: string; toId: string } | null {
  const owned = getOwnedCountries(state, faction.id);
  if (owned.length === 0) return null;

  let best: { fromId: string; toId: string; score: number } | null = null;

  for (const fromId of owned) {
    const from = state.countries[fromId];
    if (from.troops < 32) continue;

    const targets = getAttackableTargets(state, fromId);
    for (const toId of targets) {
      const targetOwner = state.countries[toId]?.ownerId;
      if (targetOwner && areFactionsFriendly(state, faction.id, targetOwner)) {
        continue;
      }
      const odds = calculateWinOdds(state, fromId, toId, 0.72);
      const minOdds =
        faction.doctrine === 'blitz'
          ? 0.48
          : faction.doctrine === 'opportunist'
          ? 0.56
          : faction.doctrine === 'airpower'
          ? 0.54
          : 0.64;

      if (odds < minOdds) continue;

      const targetState = state.countries[toId];
      const alreadyTargeted = state.assaults.some(
        (a) => a.fromCountryId === fromId && a.toCountryId === toId
      );
      if (alreadyTargeted) continue;

      const richnessBonus = (COUNTRIES_BY_ID[toId]?.economy ?? 10) * 0.015;
      const weaknessBonus = targetState.troops < 30 ? 0.15 : 0;
      const score = odds + richnessBonus + weaknessBonus;
      if (!best || score > best.score) {
        best = { fromId, toId, score };
      }
    }
  }

  return best ? { fromId: best.fromId, toId: best.toId } : null;
}

export function resolveCountryCapture(
  state: CampaignState,
  countryId: string,
  newOwnerId: string,
  survivingTroops: number,
  survivingArmor: number,
  survivingAir: number
): void {
  const country = state.countries[countryId];
  if (!country) return;
  const prevOwnerId = country.ownerId;
  if (prevOwnerId === newOwnerId) return;

  const prevFaction = state.factions[prevOwnerId];
  const newFaction = state.factions[newOwnerId];

  country.ownerId = newOwnerId;
  country.troops = Math.max(8, Math.round(survivingTroops));
  country.armor = Math.max(0, Math.round(survivingArmor));
  country.air = Math.max(country.airbaseLevel * 2, Math.round(survivingAir));
  country.morale = 78;
  country.fortLevel = Math.max(0, country.fortLevel - 1);
  country.captureFlash = 1.0;
  country.underAttackTimer = 0;

  if (prevFaction) {
    prevFaction.territoriesLost += 1;
    const stillOwned = getOwnedCountries(state, prevOwnerId);
    if (stillOwned.length === 0) {
      prevFaction.eliminated = true;
    }
  }
  if (newFaction) {
    newFaction.territoriesCaptured += 1;
    newFaction.treasury += 55 + (COUNTRIES_BY_ID[countryId]?.economy ?? 8) * 3;
    newFaction.score += 120;
  }

  if (newOwnerId === state.playerFactionId) {
    state.battlesWon += 1;
    recordCountryDamageEvent(state, {
      countryId,
      activityType: 'capture',
      summary: `${newFaction?.name ?? newOwnerId} captured ${COUNTRIES_BY_ID[countryId]?.name ?? countryId}`,
      civilianCasualties: Math.round(45 + survivingTroops * 1.4),
      militaryLosses: Math.round(survivingTroops * 0.45),
      structuresDestroyed: 0,
      cratersDelta: 1,
      damageDelta: 6,
      timeUnderFireDelta: 14,
    });
    pushLog(
      state,
      `Captured ${COUNTRIES_BY_ID[countryId]?.name ?? countryId}!`,
      'capture'
    );
  } else if (prevOwnerId === state.playerFactionId) {
    state.battlesLost += 1;
    pushLog(
      state,
      `Lost ${COUNTRIES_BY_ID[countryId]?.name ?? countryId} to ${newFaction?.name ?? newOwnerId}.`,
      'enemy'
    );
  } else if (Math.random() < 0.32) {
    pushLog(
      state,
      `${newFaction?.name ?? newOwnerId} seized ${COUNTRIES_BY_ID[countryId]?.shortName ?? countryId}.`,
      'neutral'
    );
  }
}

export function stepCampaign(
  state: CampaignState,
  rawDt: number
): SimEvent[] {
  const events: SimEvent[] = [];
  if (state.outcome !== 'none') return events;

  const dt = Math.min(rawDt, 0.05) * state.speed;
  state.elapsedSeconds += dt;
  state.day = 1 + Math.floor(state.elapsedSeconds / 6);
  state.airstrikeCooldown = Math.max(0, state.airstrikeCooldown - dt);
  state.rallyCooldown = Math.max(0, state.rallyCooldown - dt);

  // 1. Update countries: economy, manpower, armor, air, morale, timers
  for (const def of AFRICA_COUNTRIES) {
    const c = state.countries[def.id];
    const faction = state.factions[c.ownerId];
    if (!faction || faction.eliminated) continue;

    const econGain =
      (def.economy * 0.55 + c.factoryLevel * 3.5) * (state.economyMultiplier || 1) * dt;
    faction.treasury += econGain;

    // Strategic resources: Oil (fuel for armor/air), Minerals (upgrades/alliances), Agriculture (rations)
    const resYield = getCountryResources(def.id);
    const resMult = state.resourceMultiplier || 1;
    const oilDrain = (c.armor * 0.032 + c.air * 0.045) * dt;
    const foodDrain = c.troops * 0.014 * dt;
    const upkeep = (c.troops * 0.012 + c.armor * 0.055 + c.air * 0.08) * dt;
    faction.treasury = Math.max(0, faction.treasury - upkeep * 0.25);
    faction.resources.oil = Math.max(
      0,
      Math.min(2500, faction.resources.oil + (resYield.oil * 0.16 + c.factoryLevel * 0.55) * resMult * dt - oilDrain)
    );
    faction.resources.minerals = Math.max(
      0,
      Math.min(2500, faction.resources.minerals + (resYield.minerals * 0.14 + c.fortLevel * 0.35) * resMult * dt)
    );
    faction.resources.agriculture = Math.max(
      0,
      Math.min(2500, faction.resources.agriculture + (resYield.agriculture * 0.18 + (c.damagePct > 40 ? -0.4 : 0.35)) * resMult * dt - foodDrain)
    );

    const hasFood = faction.resources.agriculture > 1;
    const hasOil = faction.resources.oil > 1;
    const cap = def.baseTroops * 2.1 + 40 + c.fortLevel * 20;
    c.maxTroops = Math.round(cap);
    if (c.troops < cap) {
      c.troops = Math.min(
        cap,
        c.troops + (def.manpowerRate * (hasFood ? 0.42 : 0.16) + c.fortLevel * 0.18) * dt
      );
    }

    if (c.factoryLevel > 0 || def.baseArmor >= 12) {
      const armorRate = (0.06 + c.factoryLevel * 0.14) * (hasOil ? 1 : 0.35) * dt;
      c.armor = Math.min(40 + c.factoryLevel * 18, c.armor + armorRate);
    }
    if (c.airbaseLevel > 0) {
      c.air = Math.min(20 + c.airbaseLevel * 14, c.air + 0.08 * c.airbaseLevel * (hasOil ? 1 : 0.4) * dt);
    }

    c.morale = hasFood
      ? Math.min(100, c.morale + 1.2 * dt)
      : Math.max(45, c.morale - 0.8 * dt);
    c.underAttackTimer = Math.max(0, c.underAttackTimer - dt);
    c.captureFlash = Math.max(0, c.captureFlash - rawDt * 2.4);
  }

  // 2. Advance active assaults
  const finishedIndices: number[] = [];
  for (let i = 0; i < state.assaults.length; i++) {
    const a = state.assaults[i];
    const target = state.countries[a.toCountryId];
    if (!target) {
      finishedIndices.push(i);
      continue;
    }

    // If target already switched to attacker while marching, reinforce it
    if (target.ownerId === a.attackerFactionId) {
      target.troops = Math.min(target.maxTroops + 30, target.troops + a.troops);
      target.armor += a.armor;
      finishedIndices.push(i);
      continue;
    }

    if (a.phase === 'marching') {
      const speed = a.isNaval ? 0.24 : 0.34;
      a.progress = Math.min(1, a.progress + speed * dt);
      if (a.progress >= 1) {
        a.phase = 'clash';
        target.underAttackTimer = 4;
        events.push({
          type: 'clash_start',
          fromCountryId: a.fromCountryId,
          toCountryId: a.toCountryId,
          countryId: a.toCountryId,
        });
      }
    } else {
      target.underAttackTimer = Math.max(target.underAttackTimer, 1.5);
      a.clashTimer += dt;

      const atkPower = calculateCombatPower(
        a.troops,
        a.armor,
        a.air,
        90,
        0,
        false,
        a.toCountryId
      );
      const defPower = calculateCombatPower(
        target.troops,
        target.armor,
        target.air,
        target.morale,
        target.fortLevel,
        true,
        a.toCountryId
      );

      const total = Math.max(1, atkPower + defPower);
      const intensity = 11.5 * dt;
      const defLoss = intensity * (atkPower / total) * 1.15;
      const atkLoss = intensity * (defPower / total) * 1.05;

      target.troops = Math.max(0, target.troops - defLoss);
      a.troops = Math.max(0, a.troops - atkLoss);

      if (Math.random() < dt * 2.2) {
        events.push({
          type: 'explosion',
          countryId: a.toCountryId,
          intensity: 0.7,
        });
      }

      // Attacker wins!
      if (target.troops <= 1) {
        resolveCountryCapture(
          state,
          a.toCountryId,
          a.attackerFactionId,
          Math.max(10, a.troops * 0.85),
          a.armor * 0.8,
          a.air * 0.7
        );
        events.push({
          type: 'capture',
          countryId: a.toCountryId,
          factionId: a.attackerFactionId,
          intensity: 1,
        });
        finishedIndices.push(i);
      } else if (a.troops <= 1) {
        // Defender holds!
        if (a.attackerFactionId === state.playerFactionId) {
          state.battlesLost += 1;
          pushLog(
            state,
            `Assault on ${COUNTRIES_BY_ID[a.toCountryId]?.shortName ?? a.toCountryId} repelled.`,
            'enemy'
          );
        } else if (target.ownerId === state.playerFactionId) {
          state.battlesWon += 1;
          state.factions[state.playerFactionId].score += 75;
          pushLog(
            state,
            `Defended ${COUNTRIES_BY_ID[a.toCountryId]?.shortName ?? a.toCountryId}!`,
            'capture'
          );
        }
        finishedIndices.push(i);
      }
    }
  }

  for (let i = finishedIndices.length - 1; i >= 0; i--) {
    state.assaults.splice(finishedIndices[i], 1);
  }

  // 3. AI decision loop
  const maxActiveAIAssaults =
    state.difficulty === 'standard' ? 7 : state.difficulty === 'commander' ? 10 : 13;

  const activeAIAssaults = state.assaults.filter(
    (a) => a.attackerFactionId !== state.playerFactionId
  ).length;

  for (const faction of Object.values(state.factions)) {
    if (faction.isPlayer || faction.eliminated) continue;
    faction.aiCooldown -= dt;
    if (faction.aiCooldown > 0) continue;

    faction.aiCooldown =
      (state.difficulty === 'brutal' ? 4.5 : state.difficulty === 'commander' ? 6.0 : 7.8) +
      Math.random() * 5.0;

    // Occasionally upgrade home nation
    const owned = getOwnedCountries(state, faction.id);
    if (owned.length === 0) {
      faction.eliminated = true;
      continue;
    }

    if (faction.treasury > 150 && Math.random() < 0.45) {
      const targetId = owned[Math.floor(Math.random() * owned.length)];
      const choice = Math.random() < 0.5 ? 'fort' : 'factory';
      purchaseUpgrade(state, targetId, choice);
    }

    if (activeAIAssaults < maxActiveAIAssaults) {
      const pick = chooseAIAssault(state, faction);
      if (pick) {
        const res = launchAssault(state, pick.fromId, pick.toId, 0.7);
        if (res) {
          events.push({
            type: 'assault_launch',
            fromCountryId: pick.fromId,
            toCountryId: pick.toId,
            factionId: faction.id,
          });
        }
      }
    }
  }

  // 4. Victory / Defeat evaluation
  const playerCountries = getOwnedCountries(state, state.playerFactionId);
  const victoryOutcome = checkCampaignOutcome(playerCountries.length);
  if (victoryOutcome !== 'none') {
    state.outcome = victoryOutcome;
    const playerFaction = state.factions[state.playerFactionId];
    const finalScore = Math.round(
      playerFaction.score +
        playerCountries.length * 100 +
        state.battlesWon * 40 -
        state.battlesLost * 20
    );
    playerFaction.score = Math.max(0, finalScore);
    events.push({ type: victoryOutcome });
  }

  return events;
}

export function checkCampaignOutcome(
  playerTerritories: number
): 'none' | 'victory' | 'defeat' {
  if (playerTerritories <= 0) return 'defeat';
  if (playerTerritories >= TOTAL_AFRICA_COUNT) return 'victory';
  return 'none';
}

export function buildEndRunSnapshot(
  state: CampaignState,
  bestScore: number
): EndRunSnapshot {
  const playerFaction = state.factions[state.playerFactionId];
  const held = getOwnedCountries(state, state.playerFactionId).length;
  const score = Math.max(0, Math.round(playerFaction?.score ?? 0));
  const outcome = state.outcome === 'victory' ? 'victory' : 'defeat';
  const rank =
    outcome === 'victory'
      ? state.day <= 90
        ? 'Supreme Marshal'
        : 'Continental Victor'
      : held >= 15
      ? 'Iron General'
      : held >= 5
      ? 'Field Commander'
      : 'Frontline Officer';

  return {
    outcome,
    playerNationName: COUNTRIES_BY_ID[state.playerFactionId]?.name ?? state.playerFactionId,
    playerNationId: state.playerFactionId,
    territoriesHeld: held,
    totalTerritories: TOTAL_AFRICA_COUNT,
    battlesWon: state.battlesWon,
    battlesLost: state.battlesLost,
    daysElapsed: state.day,
    score,
    bestScore: Math.max(bestScore, score),
    rank,
  };
}

/* =========================================================================
 *  TACTICAL BATTLEFIELD ARENA (PURE SIMULATION)
 * ========================================================================= */

export function createHeroVehicle(weapon: PlayerWeaponId = 'jet'): HeroVehicle {
  const def = WEAPON_LOADOUTS.find((w) => w.id === weapon) ?? WEAPON_LOADOUTS[0];
  const maxHp = weapon === 'tank' ? 540 : weapon === 'mlrs' ? 340 : 290;
  return {
    weapon,
    x: 245,
    y: ARENA_H / 2,
    vx: 0,
    vy: 0,
    heading: 0,
    turretAngle: 0,
    hp: maxHp,
    maxHp,
    fireCooldown: 0,
    specialCooldown: 0,
    specialMaxCooldown: def.specialCooldown,
    recoil: 0,
    bank: 0,
    hitFlash: 0,
    respawnTimer: 0,
    overdriveTimer: 0,
    muzzleFlash: 0,
    trackAccum: 0,
    invulnTimer: 1.5,
    mgCooldown: 0,
    smokeCooldown: 0,
    smokeMaxCooldown: weapon === 'jet' ? 7.5 : 10.0,
    boostTimer: 0,
    activeFireMode: 'primary',
    lockedTargetId: null,
    lockedTargetKind: null,
    antennaSwing: 0,
    shieldTimer: 0,
    shieldCooldown: 0,
    shieldMaxCooldown: 7.5,
    flareTimer: 0,
    killStreak: 0,
    lastKillTime: -10,
  };
}

export function setTacticalStance(
  arena: TacticalArenaState,
  stance: TacticalStance
): void {
  arena.stance = stance;
}

export function switchHeroWeapon(
  arena: TacticalArenaState,
  weapon: PlayerWeaponId
): void {
  if (arena.hero.weapon === weapon) return;
  const def = WEAPON_LOADOUTS.find((w) => w.id === weapon) ?? WEAPON_LOADOUTS[0];
  const hpPct = arena.hero.maxHp > 0 ? arena.hero.hp / arena.hero.maxHp : 1;
  const nextMaxHp = weapon === 'tank' ? 540 : weapon === 'mlrs' ? 340 : 290;
  arena.hero.weapon = weapon;
  arena.hero.maxHp = nextMaxHp;
  arena.hero.hp = Math.max(40, Math.round(nextMaxHp * Math.max(0.5, hpPct)));
  arena.hero.specialMaxCooldown = def.specialCooldown;
  arena.hero.specialCooldown = Math.min(arena.hero.specialCooldown, 1.5);
  arena.hero.smokeMaxCooldown = weapon === 'jet' ? 7.5 : 10.0;
  arena.hero.fireCooldown = 0.1;
  arena.hero.mgCooldown = 0;
  arena.hero.bank = 0;
  arena.hero.invulnTimer = 0.8;
}

export function createTacticalArena(
  campaign: CampaignState,
  assault: ActiveAssault,
  weapon: PlayerWeaponId = 'jet'
): TacticalArenaState {
  const targetDef = COUNTRIES_BY_ID[assault.toCountryId];
  const targetCountry = campaign.countries[assault.toCountryId];
  const fromCountry = campaign.countries[assault.fromCountryId];
  const playerIsAttacker = assault.attackerFactionId === campaign.playerFactionId;

  const playerTroops = playerIsAttacker
    ? Math.max(18, Math.round(assault.troops))
    : Math.max(18, Math.round(targetCountry.troops));
  const enemyTroops = playerIsAttacker
    ? Math.max(16, Math.round(targetCountry.troops))
    : Math.max(16, Math.round(assault.troops));

  const playerArmor = playerIsAttacker ? assault.armor : targetCountry.armor;
  const enemyArmor = playerIsAttacker ? targetCountry.armor : assault.armor;
  const playerAir = playerIsAttacker ? assault.air : targetCountry.air;
  const enemyAir = playerIsAttacker ? targetCountry.air : assault.air;

  const arena: TacticalArenaState = {
    assaultId: assault.id,
    attackerFactionId: assault.attackerFactionId,
    defenderFactionId: targetCountry.ownerId,
    fromCountryId: assault.fromCountryId,
    toCountryId: assault.toCountryId,
    biome: targetDef?.biome ?? 'savanna',
    playerRole: playerIsAttacker ? 'attacker' : 'defender',
    playerBaseHp: 640 + (playerIsAttacker ? fromCountry.fortLevel * 80 : targetCountry.fortLevel * 180),
    playerBaseMaxHp: 640 + (playerIsAttacker ? fromCountry.fortLevel * 80 : targetCountry.fortLevel * 180),
    enemyBaseHp: 620 + (!playerIsAttacker ? fromCountry.fortLevel * 60 : targetCountry.fortLevel * 150),
    enemyBaseMaxHp: 620 + (!playerIsAttacker ? fromCountry.fortLevel * 60 : targetCountry.fortLevel * 150),
    playerFortLevel: playerIsAttacker ? 0 : targetCountry.fortLevel,
    enemyFortLevel: playerIsAttacker ? targetCountry.fortLevel : 0,
    commandPoints: 95,
    maxCommandPoints: 180,
    cpRegenRate: 14.5 + Math.min(6, playerArmor * 0.2),
    airstrikeCooldown: playerAir > 0 ? 3.5 : 8,
    empCooldown: 0,
    rallyCooldown: 0,
    rallyTimer: 0,
    enemyReinforceTimer: 2.0,
    enemyJetTimer: 9.5,
    playerReserveTroops: playerTroops,
    enemyReserveTroops: enemyTroops,
    enemyArmorCount: enemyArmor,
    enemyAirCount: enemyAir,
    playerArmorCount: playerArmor,
    playerAirCount: playerAir,
    rallyPointX: 640,
    stance: 'push',
    hero: createHeroVehicle(weapon),
    units: [],
    structures: [],
    smokeClouds: [],
    props: [],
    projectiles: [],
    jets: [],
    craters: [],
    tracks: [],
    pendingScars: [],
    empBeams: [],
    callouts: [],
    incomingAlertTimer: 0,
    nextId: 1,
    elapsed: 0,
    hitstop: 0,
    shake: 0,
    flash: 0,
    playerKills: 0,
    enemyKills: 0,
    operationType: (assault.operationType as OperationMode | undefined) ?? (assault.isNaval ? 'naval' : 'ground'),
    structuresDestroyedCount: 0,
    empStrikesUsed: 0,
    airstrikesUsed: 0,
    civilianCasualties: 0,
    damageActivities: [],
    status: 'active',
    finishTimer: 0,
  };

  // Seed destructible forward military structures (bunkers, radar towers, fuel depots)
  const mkStruct = (
    side: 'player' | 'enemy',
    kind: DestructibleStructure['kind'],
    x: number,
    y: number
  ): DestructibleStructure => ({
    id: arena.nextId++,
    side,
    kind,
    x,
    y,
    radius: kind === 'bunker' ? 28 : kind === 'fuel' ? 24 : 22,
    hp: kind === 'bunker' ? 240 : kind === 'radar' ? 155 : 110,
    maxHp: kind === 'bunker' ? 240 : kind === 'radar' ? 155 : 110,
    destroyed: false,
    hitFlash: 0,
    fireTimer: 0,
  });

  arena.structures.push(
    mkStruct('player', 'bunker', 255, 225),
    mkStruct('player', 'radar', 180, 520),
    mkStruct('player', 'fuel', 225, 455),
    mkStruct('enemy', 'bunker', ARENA_W - 265, 235),
    mkStruct('enemy', 'bunker', ARENA_W - 275, 485),
    mkStruct('enemy', 'radar', ARENA_W - 190, 200),
    mkStruct('enemy', 'fuel', ARENA_W - 220, 360)
  );

  // Seed destructible terrain props (trees & boulders) matching biome
  const treeCount = arena.biome === 'jungle' ? 18 : arena.biome === 'savanna' ? 11 : 4;
  const rockCount = arena.biome === 'sahara' ? 14 : 8;
  const seed = hashString(assault.toCountryId);
  const rand = (n: number) => {
    const x = Math.sin(seed + n * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };
  const addProp = (kind: TerrainProp['kind'], idx: number) => {
    const px = 310 + rand(idx * 3.1) * (ARENA_W - 620);
    const py = 120 + rand(idx * 5.7) * (ARENA_H - 255);
    arena.props.push({
      id: arena.nextId++,
      kind,
      x: px,
      y: py,
      radius: kind === 'tree' ? 18 + rand(idx * 2.3) * 10 : 14 + rand(idx * 4.1) * 10,
      angle: rand(idx * 7.9) * Math.PI * 2,
      hp: kind === 'tree' ? 35 : 85,
      destroyed: false,
    });
  };
  for (let i = 0; i < treeCount; i++) addProp('tree', i + 1);
  for (let i = 0; i < rockCount; i++) addProp('rock', i + 101);

  // Seed opening combined-arms vanguard on both sides so battlefield is immediately alive!
  spawnTacticalUnit(arena, 'player', 'infantry', 220, 220, 'at');
  spawnTacticalUnit(arena, 'player', 'infantry', 235, 500, 'mg');
  spawnTacticalUnit(arena, 'player', 'infantry', 270, 355, 'rifle');
  if (playerArmor >= 3) spawnTacticalUnit(arena, 'player', 'tank', 195, 290);

  spawnTacticalUnit(arena, 'enemy', 'infantry', 990, 210, 'at');
  spawnTacticalUnit(arena, 'enemy', 'infantry', 1005, 500, 'mg');
  spawnTacticalUnit(arena, 'enemy', 'infantry', 955, 355, 'rifle');
  spawnTacticalUnit(arena, 'enemy', 'tank', 1045, 340);
  if (enemyArmor >= 8) spawnTacticalUnit(arena, 'enemy', 'tank', 1080, 425);
  if (enemyTroops >= 35) spawnTacticalUnit(arena, 'enemy', 'artillery', 1105, 260);

  return arena;
}

export function spawnTacticalUnit(
  arena: TacticalArenaState,
  side: 'player' | 'enemy',
  kind: TacticalUnitKind,
  customX?: number,
  customY?: number,
  customRole?: InfantryRole
): TacticalUnit {
  const laneY = customY ?? 170 + ((arena.nextId * 97) % 380);
  const spawnX =
    customX ?? (side === 'player' ? 145 + (arena.nextId % 3) * 18 : ARENA_W - 145 - (arena.nextId % 3) * 18);

  const roles: InfantryRole[] = ['rifle', 'at', 'mg'];
  const role: InfantryRole | undefined =
    kind === 'infantry' ? (customRole ?? roles[arena.nextId % 3]) : undefined;

  const stats: Record<
    TacticalUnitKind,
    { hp: number; atk: number; range: number; speed: number; fireRate: number; radius: number; armorBonus: number }
  > = {
    infantry:
      role === 'at'
        ? { hp: 82, atk: 24, range: 265, speed: 66, fireRate: 1.45, radius: 14, armorBonus: 2.2 }
        : role === 'mg'
        ? { hp: 92, atk: 10, range: 255, speed: 60, fireRate: 0.34, radius: 14, armorBonus: 0.9 }
        : { hp: 85, atk: 13, range: 225, speed: 74, fireRate: 0.56, radius: 14, armorBonus: 1.0 },
    tank: { hp: 250, atk: 36, range: 295, speed: 46, fireRate: 1.32, radius: 24, armorBonus: 1.45 },
    artillery: { hp: 125, atk: 48, range: 540, speed: 24, fireRate: 2.6, radius: 20, armorBonus: 1.65 },
  };
  const s = stats[kind];
  const bonusHp = side === 'player' ? 1 + arena.playerFortLevel * 0.08 : 1 + arena.enemyFortLevel * 0.1;

  const unit: TacticalUnit = {
    id: arena.nextId++,
    side,
    kind,
    x: spawnX,
    y: Math.max(125, Math.min(ARENA_H - 125, laneY)),
    vx: 0,
    vy: 0,
    hp: Math.round(s.hp * bonusHp),
    maxHp: Math.round(s.hp * bonusHp),
    attack: s.atk,
    range: s.range,
    speed: s.speed,
    fireCooldown: 0.25 + (arena.nextId % 5) * 0.1,
    fireRate: s.fireRate,
    radius: s.radius,
    hitFlash: 0,
    koTimer: 0,
    recoil: 0,
    heading: side === 'player' ? 0 : Math.PI,
    armorBonus: s.armorBonus,
    role,
    suppression: 0,
    stridePhase: (arena.nextId * 1.3) % (Math.PI * 2),
    crouched: false,
    flankLane: arena.nextId % 2 === 0 ? -1 : 1,
  };
  arena.units.push(unit);
  return unit;
}

export function deployPlayerTacticalUnit(
  arena: TacticalArenaState,
  kind: TacticalUnitKind,
  laneY?: number
): boolean {
  if (arena.status !== 'active') return false;
  const cost = UNIT_COSTS[kind];
  if (arena.commandPoints < cost) return false;
  arena.commandPoints -= cost;
  if (kind === 'infantry') {
    spawnTacticalUnit(arena, 'player', 'infantry', undefined, (laneY ?? 360) - 24);
    spawnTacticalUnit(arena, 'player', 'infantry', undefined, (laneY ?? 360) + 24);
  } else {
    spawnTacticalUnit(arena, 'player', kind, undefined, laneY);
  }
  return true;
}

export function callTacticalAirstrike(
  arena: TacticalArenaState,
  targetX?: number,
  targetY?: number
): boolean {
  if (arena.status !== 'active') return false;
  if (arena.airstrikeCooldown > 0 || arena.commandPoints < AIRSTRIKE_CP_COST) return false;

  // Default target onto densest enemy cluster or enemy base
  let tx = targetX ?? ARENA_W - 260;
  let ty = targetY ?? ARENA_H / 2;
  if (targetX === undefined) {
    const enemies = arena.units.filter((u) => u.side === 'enemy' && u.koTimer === 0);
    if (enemies.length > 0) {
      tx = enemies.reduce((s, u) => s + u.x, 0) / enemies.length;
      ty = enemies.reduce((s, u) => s + u.y, 0) / enemies.length;
    }
  }

  arena.commandPoints -= AIRSTRIKE_CP_COST;
  arena.airstrikeCooldown = 10;
  arena.airstrikesUsed += 1;
  arena.civilianCasualties += 28;
  if (arena.damageActivities.length < 10) {
    arena.damageActivities.push(`Tactical airstrike dropped ordnance (28 civ. est.)`);
  }
  arena.jets.push({
    id: arena.nextId++,
    side: 'player',
    x: -120,
    y: ty,
    targetX: tx,
    targetY: ty,
    vx: 820,
    dropped: false,
  });
  return true;
}

export function triggerTacticalRally(arena: TacticalArenaState): boolean {
  if (arena.status !== 'active') return false;
  if (arena.rallyCooldown > 0 || arena.commandPoints < RALLY_CP_COST) return false;
  arena.commandPoints -= RALLY_CP_COST;
  arena.rallyCooldown = 14;
  arena.rallyTimer = 6;
  for (const u of arena.units) {
    if (u.side === 'player' && u.koTimer === 0) {
      u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.25);
    }
  }
  return true;
}

export const EMP_CP_COST = 50;

function pushCallout(
  arena: TacticalArenaState,
  text: string,
  x: number,
  y: number,
  color: string
): void {
  arena.callouts.push({
    id: arena.nextId++,
    text,
    x,
    y,
    color,
    life: 0,
    maxLife: 1.05,
  });
  if (arena.callouts.length > 18) arena.callouts.shift();
}

export function callOrbitalEmpStrike(
  arena: TacticalArenaState,
  targetX?: number,
  targetY?: number
): boolean {
  if (arena.status !== 'active') return false;
  if (arena.empCooldown > 0 || arena.commandPoints < EMP_CP_COST) return false;

  const tx = Math.max(120, Math.min(ARENA_W - 80, targetX ?? ARENA_W - 300));
  const ty = Math.max(100, Math.min(ARENA_H - 100, targetY ?? ARENA_H / 2));
  const radius = 148;

  arena.commandPoints -= EMP_CP_COST;
  arena.empCooldown = 12;
  arena.empStrikesUsed += 1;
  arena.civilianCasualties += 12;
  if (arena.damageActivities.length < 10) {
    arena.damageActivities.push('Orbital EMP Beam disabled sector power & radar');
  }
  arena.shake = Math.min(1, arena.shake + 0.72);
  arena.flash = Math.max(arena.flash, 0.52);
  arena.hitstop = Math.max(arena.hitstop, 0.045);

  const chainTargets: Array<{ x: number; y: number }> = [];

  for (const u of arena.units) {
    if (u.side !== 'enemy' || u.koTimer > 0) continue;
    if (Math.hypot(u.x - tx, u.y - ty) <= radius + u.radius) {
      u.hp -= u.kind === 'tank' ? 115 : 85;
      u.empTimer = 3.8;
      u.suppression = 1;
      u.hitFlash = 1;
      chainTargets.push({ x: u.x, y: u.y });
      pushCallout(arena, 'EMP STUN', u.x, u.y - 26, '#4ef8ff');
      if (u.hp <= 0) {
        u.hp = 0;
        u.koTimer = 0.45;
        arena.playerKills += 1;
      }
    }
  }

  for (const s of arena.structures) {
    if (s.side !== 'enemy' || s.destroyed) continue;
    if (Math.hypot(s.x - tx, s.y - ty) <= radius + s.radius) {
      s.hp -= s.kind === 'radar' ? 160 : 95;
      s.hitFlash = 1;
      chainTargets.push({ x: s.x, y: s.y });
      if (s.hp <= 0) {
        s.hp = 0;
        s.destroyed = true;
        arena.structuresDestroyedCount += 1;
        arena.civilianCasualties += s.kind === 'fuel' ? 54 : s.kind === 'radar' ? 18 : 26;
        if (arena.damageActivities.length < 10) {
          arena.damageActivities.push(
            s.kind === 'radar'
              ? 'Radar tower fried by Orbital EMP'
              : s.kind === 'fuel'
                ? 'Fuel depot overloaded by EMP'
                : 'Fortified bunker collapsed'
          );
        }
        arena.commandPoints = Math.min(arena.maxCommandPoints, arena.commandPoints + 24);
        arena.playerKills += 1;
        pushCallout(arena, s.kind === 'radar' ? 'RADAR FRIED' : 'OVERLOAD', s.x, s.y - 28, '#4ef8ff');
      }
    }
  }

  arena.empBeams.push({
    id: arena.nextId++,
    x: tx,
    y: ty,
    radius,
    life: 0,
    maxLife: 0.95,
    chainTargets,
  });
  arena.pendingScars.push({
    x: tx,
    y: ty,
    radius: radius * 0.65,
    kind: 'plasma',
  });
  pushCallout(arena, 'ORBITAL EMP', tx, ty - 44, '#7df9ff');
  return true;
}

export interface ArenaEvent {
  type:
    | 'gunfire'
    | 'mg'
    | 'cannon'
    | 'autocannon'
    | 'rocket'
    | 'missile'
    | 'smoke'
    | 'emp'
    | 'shield'
    | 'flare'
    | 'deflect'
    | 'radar_lock'
    | 'incoming'
    | 'explosion'
    | 'jet'
    | 'ko'
    | 'structure_ko'
    | 'victory'
    | 'defeat'
    | 'muzzle'
    | 'dust'
    | 'brass';
  x: number;
  y: number;
  angle?: number;
  radius?: number;
  heavy?: boolean;
  mega?: boolean;
}

function normalizeAngleDiff(target: number, current: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function stepTacticalArena(
  arena: TacticalArenaState,
  rawDt: number,
  heroInput?: HeroInputState
): ArenaEvent[] {
  const events: ArenaEvent[] = [];
  const dt = Math.min(rawDt, 0.05);

  arena.shake = Math.max(0, arena.shake - dt * 2.5);
  arena.flash = Math.max(0, arena.flash - dt * 3.8);

  // Cool glowing craters & fade tank tracks
  for (const c of arena.craters) {
    c.heat = Math.max(0, c.heat - dt * 0.28);
  }
  for (let i = arena.tracks.length - 1; i >= 0; i--) {
    arena.tracks[i].alpha -= dt * 0.065;
    if (arena.tracks[i].alpha <= 0.02) arena.tracks.splice(i, 1);
  }

  if (arena.status !== 'active') {
    arena.finishTimer += dt;
    return events;
  }

  if (arena.hitstop > 0) {
    arena.hitstop = Math.max(0, arena.hitstop - dt);
    return events;
  }

  arena.elapsed += dt;
  arena.commandPoints = Math.min(
    arena.maxCommandPoints,
    arena.commandPoints + arena.cpRegenRate * dt
  );
  arena.airstrikeCooldown = Math.max(0, arena.airstrikeCooldown - dt);
  arena.empCooldown = Math.max(0, arena.empCooldown - dt);
  arena.rallyCooldown = Math.max(0, arena.rallyCooldown - dt);
  arena.rallyTimer = Math.max(0, arena.rallyTimer - dt);
  arena.incomingAlertTimer = Math.max(0, arena.incomingAlertTimer - dt);

  for (let i = arena.empBeams.length - 1; i >= 0; i--) {
    arena.empBeams[i].life += dt;
    if (arena.empBeams[i].life >= arena.empBeams[i].maxLife) {
      arena.empBeams.splice(i, 1);
    }
  }
  for (let i = arena.callouts.length - 1; i >= 0; i--) {
    arena.callouts[i].life += dt;
    arena.callouts[i].y -= dt * 28;
    if (arena.callouts[i].life >= arena.callouts[i].maxLife) {
      arena.callouts.splice(i, 1);
    }
  }

  // Update smoke clouds
  for (let i = arena.smokeClouds.length - 1; i >= 0; i--) {
    arena.smokeClouds[i].life += dt;
    if (arena.smokeClouds[i].life >= arena.smokeClouds[i].maxLife) {
      arena.smokeClouds.splice(i, 1);
    }
  }
  // Update structure damage flashes & burning smoke ticks
  for (const s of arena.structures) {
    s.hitFlash = Math.max(0, s.hitFlash - dt * 6);
    if (s.destroyed) {
      s.fireTimer += dt;
    }
  }

  // ------------------------------------------------------------------
  // 0. PLAYER HERO VEHICLE (DRIVABLE TANK, FLYABLE JET, MLRS ARTILLERY)
  // ------------------------------------------------------------------
  const hero = arena.hero;
  hero.hitFlash = Math.max(0, hero.hitFlash - dt * 6);
  hero.recoil = Math.max(0, hero.recoil - dt * 4.8);
  hero.muzzleFlash = Math.max(0, hero.muzzleFlash - dt * 9);
  hero.fireCooldown = Math.max(0, hero.fireCooldown - dt);
  hero.mgCooldown = Math.max(0, hero.mgCooldown - dt);
  hero.specialCooldown = Math.max(0, hero.specialCooldown - dt);
  hero.smokeCooldown = Math.max(0, hero.smokeCooldown - dt);
  hero.shieldTimer = Math.max(0, hero.shieldTimer - dt);
  hero.shieldCooldown = Math.max(0, hero.shieldCooldown - dt);
  hero.flareTimer = Math.max(0, hero.flareTimer - dt);
  hero.boostTimer = Math.max(0, hero.boostTimer - dt);
  hero.overdriveTimer = Math.max(0, hero.overdriveTimer - dt);
  hero.invulnTimer = Math.max(0, hero.invulnTimer - dt);

  if (hero.respawnTimer > 0) {
    hero.respawnTimer -= dt;
    if (hero.respawnTimer <= 0) {
      hero.hp = hero.maxHp;
      hero.x = 220;
      hero.y = ARENA_H / 2;
      hero.vx = 0;
      hero.vy = 0;
      hero.invulnTimer = 2.0;
    }
  } else {
    const moveX = heroInput
      ? (heroInput.right ? 1 : 0) - (heroInput.left ? 1 : 0)
      : 0;
    const moveY = heroInput
      ? (heroInput.down ? 1 : 0) - (heroInput.up ? 1 : 0)
      : 0;
    const inputLen = Math.hypot(moveX, moveY);
    const nx = inputLen > 0 ? moveX / inputLen : 0;
    const ny = inputLen > 0 ? moveY / inputLen : 0;

    const aimX = heroInput ? heroInput.aimX : ARENA_W - 220;
    const aimY = heroInput ? heroInput.aimY : hero.y;
    const targetTurret = Math.atan2(aimY - hero.y, aimX - hero.x);
    hero.turretAngle += normalizeAngleDiff(targetTurret, hero.turretAngle) * Math.min(1, dt * 16);

    // Missile target lock-on near mouse cursor (enemy armor, units, structures, base)
    let lockId: number | null = null;
    let lockKind: 'unit' | 'structure' | 'base' | null = null;
    let bestLockDist = 110;
    for (const u of arena.units) {
      if (u.side !== 'enemy' || u.koTimer > 0) continue;
      const d = Math.hypot(u.x - aimX, u.y - aimY);
      if (d < bestLockDist) {
        bestLockDist = d;
        lockId = u.id;
        lockKind = 'unit';
      }
    }
    for (const s of arena.structures) {
      if (s.side !== 'enemy' || s.destroyed) continue;
      const d = Math.hypot(s.x - aimX, s.y - aimY);
      if (d < bestLockDist) {
        bestLockDist = d;
        lockId = s.id;
        lockKind = 'structure';
      }
    }
    if (lockId === null && Math.hypot(ARENA_W - 92 - aimX, ARENA_H / 2 - aimY) < 95) {
      lockId = -1;
      lockKind = 'base';
    }
    if (lockId !== null && lockId !== hero.lockedTargetId) {
      events.push({ type: 'radar_lock', x: aimX, y: aimY });
    }
    hero.lockedTargetId = lockId;
    hero.lockedTargetKind = lockKind;

    // [V] Active Defense: Trophy Neon Energy Shield (Tank/MLRS) or IR Countermeasure Flares (Jet)
    if (heroInput?.countermeasure && hero.shieldCooldown <= 0) {
      hero.shieldCooldown = hero.shieldMaxCooldown;
      if (hero.weapon === 'jet') {
        hero.flareTimer = 2.0;
        events.push({ type: 'flare', x: hero.x, y: hero.y });
        pushCallout(arena, 'FLARES POPPED', hero.x, hero.y - 36, '#ffe08a');
      } else {
        hero.shieldTimer = 2.6;
        events.push({ type: 'shield', x: hero.x, y: hero.y });
        pushCallout(arena, 'SHIELD ACTIVE', hero.x, hero.y - 44, '#3cf7ff');
      }
    }

    // [Shift] Tactical Afterburner Boost (Jet) or Smoke Screen Countermeasure (Tank / MLRS)
    if (heroInput?.smokeOrBoost && hero.smokeCooldown <= 0) {
      hero.smokeCooldown = hero.smokeMaxCooldown;
      if (hero.weapon === 'jet') {
        hero.boostTimer = 2.6;
        hero.invulnTimer = Math.max(hero.invulnTimer, 0.8);
        events.push({ type: 'jet', x: hero.x, y: hero.y });
        pushCallout(arena, 'AFTERBURNER', hero.x, hero.y - 34, '#7df9ff');
      } else {
        arena.smokeClouds.push({
          id: arena.nextId++,
          x: hero.x + Math.cos(hero.heading) * 12,
          y: hero.y + Math.sin(hero.heading) * 12,
          radius: 95,
          life: 0,
          maxLife: 7.5,
        });
        hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * 0.14);
        events.push({ type: 'smoke', x: hero.x, y: hero.y });
      }
    }

    if (hero.weapon === 'jet') {
      const topSpeed = hero.boostTimer > 0 ? 545 : 370;
      const desiredVx = inputLen > 0 ? nx * topSpeed : Math.cos(hero.heading) * (hero.boostTimer > 0 ? 290 : 145);
      const desiredVy = inputLen > 0 ? ny * topSpeed : Math.sin(hero.heading) * (hero.boostTimer > 0 ? 290 : 145);
      hero.vx += (desiredVx - hero.vx) * Math.min(1, dt * 5.2);
      hero.vy += (desiredVy - hero.vy) * Math.min(1, dt * 5.2);

      const speed = Math.hypot(hero.vx, hero.vy);
      if (speed > 18) {
        const velAngle = Math.atan2(hero.vy, hero.vx);
        const turnDelta = normalizeAngleDiff(velAngle, hero.heading);
        hero.heading += turnDelta * Math.min(1, dt * 8.5);
        hero.bank += (Math.max(-1, Math.min(1, turnDelta * 2.2)) - hero.bank) * Math.min(1, dt * 8);
      }

      hero.x += hero.vx * dt;
      hero.y += hero.vy * dt;
      // Keep jet gently looping inside battlefield airspace
      if (hero.x < 70) { hero.x = 70; hero.vx = Math.abs(hero.vx) * 0.6 + 80; }
      if (hero.x > ARENA_W - 70) { hero.x = ARENA_W - 70; hero.vx = -Math.abs(hero.vx) * 0.6 - 80; }
      if (hero.y < 85) { hero.y = 85; hero.vy = Math.abs(hero.vy) * 0.6 + 60; }
      if (hero.y > ARENA_H - 95) { hero.y = ARENA_H - 95; hero.vy = -Math.abs(hero.vy) * 0.6 - 60; }
      hero.turretAngle = hero.heading;
    } else {
      // Ground vehicles: Tank & MLRS
      const maxSpd = hero.weapon === 'tank' ? 198 : 158;
      const accel = hero.weapon === 'tank' ? 7.8 : 6.2;
      hero.vx += (nx * maxSpd - hero.vx) * Math.min(1, dt * accel);
      hero.vy += (ny * maxSpd - hero.vy) * Math.min(1, dt * accel);
      hero.x = Math.max(105, Math.min(ARENA_W - 150, hero.x + hero.vx * dt));
      hero.y = Math.max(110, Math.min(ARENA_H - 115, hero.y + hero.vy * dt));

      const spd = Math.hypot(hero.vx, hero.vy);
      hero.antennaSwing += (spd / 120 - hero.antennaSwing) * Math.min(1, dt * 6);
      if (spd > 15) {
        const moveAng = Math.atan2(hero.vy, hero.vx);
        hero.heading += normalizeAngleDiff(moveAng, hero.heading) * Math.min(1, dt * 10);
        hero.trackAccum += spd * dt;
        if (hero.trackAccum >= 12) {
          hero.trackAccum = 0;
          arena.pendingScars.push({
            x: hero.x,
            y: hero.y,
            radius: 0,
            kind: 'track',
            angle: hero.heading,
            alpha: 0.34,
            width: hero.weapon === 'tank' ? 30 : 22,
          });
          arena.tracks.push({
            x: hero.x,
            y: hero.y,
            angle: hero.heading,
            alpha: 0.44,
            width: hero.weapon === 'tank' ? 30 : 22,
          });
          if (arena.tracks.length > 90) arena.tracks.shift();
          events.push({ type: 'dust', x: hero.x, y: hero.y, angle: hero.heading });
        }
      }
    }

    // SECONDARY COAX .50 CAL HEAVY MACHINE GUN [Right-Click / F] (Suppresses & shreds infantry!)
    const wantMg =
      Boolean(heroInput?.fireMg) ||
      (hero.activeFireMode === 'mg' && Boolean(heroInput?.fire));
    if (wantMg && hero.mgCooldown <= 0) {
      hero.mgCooldown = hero.overdriveTimer > 0 ? 0.065 : 0.095;
      const mgAng = hero.weapon === 'jet' ? hero.heading : hero.turretAngle;
      const spread = (Math.random() - 0.5) * 0.09;
      const finalAng = mgAng + spread;
      const mgDist = Math.min(480, Math.max(220, Math.hypot(aimX - hero.x, aimY - hero.y)));
      const tipX = hero.x + Math.cos(mgAng) * 26 + (-Math.sin(mgAng) * 6);
      const tipY = hero.y + Math.sin(mgAng) * 26 + (Math.cos(mgAng) * 6);
      arena.projectiles.push({
        id: arena.nextId++,
        side: 'player',
        kind: 'bullet',
        x: tipX,
        y: tipY,
        startX: tipX,
        startY: tipY,
        targetX: tipX + Math.cos(finalAng) * mgDist,
        targetY: tipY + Math.sin(finalAng) * mgDist,
        progress: 0,
        duration: mgDist / 1450,
        damage: 16,
        splash: 24,
        arcHeight: 0,
        angle: finalAng,
      });
      events.push({ type: 'mg', x: tipX, y: tipY, angle: mgAng });
      events.push({ type: 'brass', x: hero.x, y: hero.y, angle: mgAng + Math.PI / 2 });
    }

    // HERO PRIMARY WEAPON FIRE
    if (heroInput?.fire && hero.activeFireMode !== 'mg' && hero.fireCooldown <= 0) {
      const rateMult = hero.overdriveTimer > 0 ? 2.4 : 1;
      if (hero.weapon === 'jet') {
        hero.fireCooldown = 0.14 / rateMult;
        hero.muzzleFlash = 1;
        hero.recoil = 0.5;
        const aimDir = hero.heading;
        const fireDist = 380;
        const tx = hero.x + Math.cos(aimDir) * fireDist;
        const ty = hero.y + Math.sin(aimDir) * fireDist;
        // Twin wing Vulcan autocannon tracers
        for (const offset of [-14, 14]) {
          const perpX = -Math.sin(aimDir) * offset;
          const perpY = Math.cos(aimDir) * offset;
          arena.projectiles.push({
            id: arena.nextId++,
            side: 'player',
            kind: 'bullet',
            x: hero.x + perpX,
            y: hero.y + perpY,
            startX: hero.x + perpX,
            startY: hero.y + perpY,
            targetX: tx + perpX + (Math.random() - 0.5) * 18,
            targetY: ty + perpY + (Math.random() - 0.5) * 18,
            progress: 0,
            duration: 0.24,
            damage: 25,
            splash: 20,
            arcHeight: 0,
            angle: aimDir,
          });
        }
        // Launch guided homing Hellfire missile every ~3rd volley
        if (arena.nextId % 3 === 0) {
          const lockUnit =
            hero.lockedTargetKind === 'unit'
              ? arena.units.find((u) => u.id === hero.lockedTargetId && u.koTimer === 0)
              : undefined;
          const lockStruct =
            hero.lockedTargetKind === 'structure'
              ? arena.structures.find((s) => s.id === hero.lockedTargetId && !s.destroyed)
              : undefined;
          const targetUnit =
            lockUnit ??
            arena.units
              .filter((u) => u.side === 'enemy' && u.koTimer === 0)
              .sort((a, b) => Math.hypot(a.x - aimX, a.y - aimY) - Math.hypot(b.x - aimX, b.y - aimY))[0];
          const mx = lockStruct ? lockStruct.x : targetUnit ? targetUnit.x : aimX;
          const my = lockStruct ? lockStruct.y : targetUnit ? targetUnit.y : aimY;
          arena.projectiles.push({
            id: arena.nextId++,
            side: 'player',
            kind: 'missile',
            x: hero.x,
            y: hero.y,
            startX: hero.x,
            startY: hero.y,
            targetX: mx,
            targetY: my,
            progress: 0,
            duration: 0.5,
            damage: 78,
            splash: 66,
            arcHeight: 22,
            angle: aimDir,
            homing: true,
            targetUnitId: lockStruct ? undefined : targetUnit?.id,
            targetStructureId: lockStruct?.id,
          });
          events.push({ type: 'missile', x: hero.x, y: hero.y });
        } else {
          events.push({ type: 'autocannon', x: hero.x, y: hero.y });
        }
      } else if (hero.weapon === 'tank') {
        hero.fireCooldown = 0.68 / rateMult;
        hero.recoil = 1;
        hero.muzzleFlash = 1;
        const tipX = hero.x + Math.cos(hero.turretAngle) * 34;
        const tipY = hero.y + Math.sin(hero.turretAngle) * 34;
        const shellDist = Math.min(540, Math.hypot(aimX - hero.x, aimY - hero.y));
        const tx = hero.x + Math.cos(hero.turretAngle) * Math.max(120, shellDist);
        const ty = hero.y + Math.sin(hero.turretAngle) * Math.max(120, shellDist);
        arena.projectiles.push({
          id: arena.nextId++,
          side: 'player',
          kind: 'shell',
          x: tipX,
          y: tipY,
          startX: tipX,
          startY: tipY,
          targetX: tx,
          targetY: ty,
          progress: 0,
          duration: Math.max(0.18, shellDist / 1280),
          damage: hero.overdriveTimer > 0 ? 115 : 88,
          splash: hero.overdriveTimer > 0 ? 78 : 58,
          arcHeight: 10,
          angle: hero.turretAngle,
        });
        arena.shake = Math.min(1, arena.shake + 0.16);
        events.push({ type: 'cannon', x: tipX, y: tipY, angle: hero.turretAngle, heavy: true });
        events.push({ type: 'muzzle', x: tipX, y: tipY, angle: hero.turretAngle, heavy: true });
      } else {
        // MLRS Storm 6-Rocket Incendiary Salvo
        hero.fireCooldown = 1.65 / rateMult;
        hero.recoil = 1;
        hero.muzzleFlash = 1;
        events.push({ type: 'rocket', x: hero.x, y: hero.y, heavy: true });
        for (let r = 0; r < 6; r++) {
          const scatterAng = (Math.random() * Math.PI * 2);
          const scatterDist = 16 + Math.random() * 68;
          const rtx = Math.max(140, Math.min(ARENA_W - 60, aimX + Math.cos(scatterAng) * scatterDist));
          const rty = Math.max(95, Math.min(ARENA_H - 95, aimY + Math.sin(scatterAng) * scatterDist));
          arena.projectiles.push({
            id: arena.nextId++,
            side: 'player',
            kind: 'rocket',
            x: hero.x,
            y: hero.y,
            startX: hero.x + Math.cos(hero.turretAngle) * 14,
            startY: hero.y + Math.sin(hero.turretAngle) * 14,
            targetX: rtx,
            targetY: rty,
            progress: 0,
            duration: 0.62 + r * 0.08,
            damage: 54,
            splash: 66,
            arcHeight: 92 + (r % 3) * 26,
            trailSeed: r,
          });
        }
        arena.shake = Math.min(1, arena.shake + 0.22);
      }
    }

    // HERO SPECIAL ABILITY [E]
    if (heroInput?.special && hero.specialCooldown <= 0) {
      hero.specialCooldown = hero.specialMaxCooldown;
      if (hero.weapon === 'jet') {
        // Carpet Bomb Run directly under jet path!
        events.push({ type: 'jet', x: hero.x, y: hero.y, heavy: true });
        arena.shake = Math.min(1, arena.shake + 0.3);
        for (let b = -2; b <= 2; b++) {
          const bx = hero.x + Math.cos(hero.heading) * (b * 52 + 80);
          const by = hero.y + Math.sin(hero.heading) * (b * 52 + 80);
          arena.projectiles.push({
            id: arena.nextId++,
            side: 'player',
            kind: 'bomb',
            x: bx - 30,
            y: by - 80,
            startX: bx - 30,
            startY: by - 80,
            targetX: Math.max(90, Math.min(ARENA_W - 60, bx)),
            targetY: Math.max(90, Math.min(ARENA_H - 90, by)),
            progress: 0,
            duration: 0.34 + (b + 2) * 0.06,
            damage: 120,
            splash: 105,
            arcHeight: 16,
          });
        }
      } else if (hero.weapon === 'tank') {
        // Overdrive Cannon Barrage + Reactive Shield
        hero.overdriveTimer = 4.5;
        hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * 0.25);
        hero.fireCooldown = 0;
        arena.shake = Math.min(1, arena.shake + 0.2);
        events.push({ type: 'muzzle', x: hero.x, y: hero.y, heavy: true });
      } else {
        // MLRS Cruise Missile Mega Strike!
        events.push({ type: 'rocket', x: hero.x, y: hero.y, heavy: true });
        arena.projectiles.push({
          id: arena.nextId++,
          side: 'player',
          kind: 'cruise',
          x: -80,
          y: aimY,
          startX: -80,
          startY: aimY - 90,
          targetX: Math.max(150, Math.min(ARENA_W - 60, aimX)),
          targetY: Math.max(90, Math.min(ARENA_H - 90, aimY)),
          progress: 0,
          duration: 0.78,
          damage: 260,
          splash: 155,
          arcHeight: 45,
        });
      }
    }
  }

  // Enemy AI Fighter Jet bombing runs
  arena.enemyJetTimer -= dt;
  if (arena.enemyJetTimer <= 0 && arena.enemyAirCount > 0) {
    arena.enemyJetTimer = 12 + Math.random() * 6;
    const playerTargets = arena.units.filter((u) => u.side === 'player' && u.koTimer === 0);
    const ty =
      playerTargets.length > 0
        ? playerTargets[Math.floor(Math.random() * playerTargets.length)].y
        : ARENA_H / 2;
    const tx =
      playerTargets.length > 0
        ? playerTargets[Math.floor(Math.random() * playerTargets.length)].x
        : 340;
    arena.jets.push({
      id: arena.nextId++,
      side: 'enemy',
      x: ARENA_W + 140,
      y: ty,
      targetX: tx,
      targetY: ty,
      vx: -720,
      dropped: false,
    });
    arena.incomingAlertTimer = 3.2;
    events.push({ type: 'incoming', x: tx, y: ty });
  }

  // Enemy wave reinforcement AI
  arena.enemyReinforceTimer -= dt;
  const activeEnemies = arena.units.filter((u) => u.side === 'enemy' && u.koTimer === 0).length;
  if (arena.enemyReinforceTimer <= 0 && activeEnemies < 15) {
    const roll = ((arena.nextId * 37) % 100) / 100;
    const speedFactor = arena.enemyReserveTroops > 45 ? 0.85 : 1.15;
    arena.enemyReinforceTimer = (3.2 + roll * 1.7) * speedFactor;

    if (roll < 0.22 && arena.enemyArmorCount > 0) {
      spawnTacticalUnit(arena, 'enemy', 'artillery');
    } else if (roll < 0.54 && arena.enemyArmorCount > 0) {
      spawnTacticalUnit(arena, 'enemy', 'tank');
      arena.enemyArmorCount = Math.max(0, arena.enemyArmorCount - 1);
    } else {
      spawnTacticalUnit(arena, 'enemy', 'infantry');
      if (roll > 0.72) spawnTacticalUnit(arena, 'enemy', 'infantry');
    }
    arena.enemyReserveTroops = Math.max(0, arena.enemyReserveTroops - 2);
  }

  // Player & Enemy AI jets
  for (let i = arena.jets.length - 1; i >= 0; i--) {
    const jet = arena.jets[i];
    jet.x += jet.vx * dt;
    if (!jet.dropped && Math.abs(jet.x - jet.targetX) < 60) {
      jet.dropped = true;
      events.push({ type: 'jet', x: jet.x, y: jet.y, heavy: true });
      for (let b = -1; b <= 1; b++) {
        arena.projectiles.push({
          id: arena.nextId++,
          side: jet.side,
          kind: 'bomb',
          x: jet.targetX + b * 74,
          y: jet.targetY + (b === 0 ? 0 : b * 24),
          startX: jet.targetX + b * 74 - (jet.vx > 0 ? 45 : -45),
          startY: jet.targetY - 95,
          targetX: jet.targetX + b * 74,
          targetY: jet.targetY + (b === 0 ? 0 : b * 20),
          progress: 0,
          duration: 0.36 + Math.abs(b) * 0.08,
          damage: jet.side === 'player' ? 115 : 52,
          splash: jet.side === 'player' ? 105 : 68,
          arcHeight: 15,
        });
      }
    }
    if (jet.x > ARENA_W + 240 || jet.x < -240) {
      arena.jets.splice(i, 1);
    }
  }

  // Units movement, tactical stances, infantry roles, smoke concealment & combat
  const aliveUnits = arena.units.filter((u) => u.koTimer === 0);
  const enemyRadarAlive = arena.structures.some(
    (s) => s.side === 'enemy' && s.kind === 'radar' && !s.destroyed
  );
  const isInsideSmoke = (px: number, py: number) =>
    arena.smokeClouds.some((sm) => Math.hypot(px - sm.x, py - sm.y) < sm.radius * 0.92);

  for (let i = arena.units.length - 1; i >= 0; i--) {
    const u = arena.units[i];
    u.hitFlash = Math.max(0, u.hitFlash - dt * 6);
    u.recoil = Math.max(0, u.recoil - dt * 5);
    u.muzzleFlash = Math.max(0, (u.muzzleFlash ?? 0) - dt * 8);
    u.suppression = Math.max(0, (u.suppression ?? 0) - dt * 0.28);
    u.empTimer = Math.max(0, (u.empTimer ?? 0) - dt);

    if (u.koTimer > 0) {
      u.koTimer -= dt;
      if (u.koTimer <= 0) {
        arena.units.splice(i, 1);
      }
      continue;
    }

    if ((u.empTimer ?? 0) > 0) {
      u.vx *= 0.65;
      u.vy *= 0.65;
      continue;
    }

    const supPenalty = 1 - (u.suppression ?? 0) * 0.55;
    const enemies = aliveUnits.filter((other) => other.side !== u.side);
    let target: TacticalUnit | null = null;
    let bestDist = Infinity;

    for (const e of enemies) {
      // Enemy units have harder time spotting players hidden in smoke screen
      if (u.side === 'enemy' && isInsideSmoke(e.x, e.y)) continue;
      const d = Math.hypot(e.x - u.x, e.y - u.y);
      // AT troopers prioritize tanks!
      const priorityBias =
        u.kind === 'infantry' && u.role === 'at' && e.kind === 'tank' ? 0.6 : 1;
      if (d * priorityBias < bestDist) {
        bestDist = d * priorityBias;
        target = e;
      }
    }
    const actualTargetDist = target ? Math.hypot(target.x - u.x, target.y - u.y) : Infinity;

    // Also target enemy destructible forward bunkers/radar/fuel depots!
    let targetStruct = null;
    let bestStructDist = Infinity;
    for (const s of arena.structures) {
      if (s.side === u.side || s.destroyed) continue;
      const d = Math.hypot(s.x - u.x, s.y - u.y);
      if (d < bestStructDist) {
        bestStructDist = d;
        targetStruct = s;
      }
    }

    // Enemy ground units also engage the player's ground vehicle if close & not smoked
    const heroIsGroundTarget =
      u.side === 'enemy' &&
      hero.respawnTimer <= 0 &&
      hero.weapon !== 'jet' &&
      !isInsideSmoke(hero.x, hero.y);
    const distToHero = heroIsGroundTarget
      ? Math.hypot(hero.x - u.x, hero.y - u.y)
      : Infinity;
    const attackHero = heroIsGroundTarget && distToHero < Math.min(actualTargetDist, u.range + 24);

    const enemyBaseX = u.side === 'player' ? ARENA_W - 92 : 92;
    const enemyBaseY = ARENA_H / 2;
    const distToBase = Math.hypot(enemyBaseX - u.x, enemyBaseY - u.y);
    const baseInRange = distToBase <= u.range + 30;
    const structInRange = targetStruct && bestStructDist <= u.range + targetStruct.radius;
    const targetUnitInRange = target && actualTargetDist <= u.range;

    const scatterScale = u.side === 'enemy' && !enemyRadarAlive ? 2.4 : 1;
    const pKind =
      u.kind === 'infantry'
        ? u.role === 'at'
          ? 'rocket'
          : 'bullet'
        : u.kind === 'tank'
        ? 'shell'
        : 'artillery';

    u.fireCooldown -= dt * supPenalty;
    u.crouched = (u.suppression ?? 0) > 0.25 || (u.side === 'player' && arena.stance === 'hold');

    if (attackHero) {
      u.heading = Math.atan2(hero.y - u.y, hero.x - u.x);
      u.vx *= 0.8;
      u.vy *= 0.8;
      u.crouched = u.kind === 'infantry';
      if (u.fireCooldown <= 0) {
        u.fireCooldown = u.fireRate;
        u.recoil = 1;
        u.muzzleFlash = 1;
        arena.projectiles.push({
          id: arena.nextId++,
          side: 'enemy',
          kind: pKind,
          x: u.x,
          y: u.y,
          startX: u.x,
          startY: u.y,
          targetX: hero.x + (Math.random() - 0.5) * 20 * scatterScale,
          targetY: hero.y + (Math.random() - 0.5) * 20 * scatterScale,
          progress: 0,
          duration: u.kind === 'infantry' ? (pKind === 'rocket' ? 0.52 : 0.24) : u.kind === 'tank' ? 0.34 : 0.72,
          damage: u.attack * 0.72,
          splash: u.kind === 'artillery' ? 62 : pKind === 'rocket' ? 38 : 24,
          arcHeight: u.kind === 'artillery' ? 118 : pKind === 'rocket' ? 18 : 10,
        });
        events.push({
          type: u.kind === 'infantry' ? (pKind === 'rocket' ? 'rocket' : 'gunfire') : 'cannon',
          x: u.x,
          y: u.y,
          angle: u.heading,
          heavy: u.kind !== 'infantry',
        });
      }
    } else if (targetUnitInRange && target) {
      u.heading = Math.atan2(target.y - u.y, target.x - u.x);
      u.vx *= 0.8;
      u.vy *= 0.8;
      u.crouched = u.kind === 'infantry';

      if (u.fireCooldown <= 0) {
        const rallyBoost = u.side === 'player' && arena.rallyTimer > 0 ? 1.3 : 1;
        u.fireCooldown = u.fireRate / rallyBoost;
        u.recoil = 1;
        u.muzzleFlash = 1;
        arena.projectiles.push({
          id: arena.nextId++,
          side: u.side,
          kind: pKind,
          x: u.x,
          y: u.y,
          startX: u.x,
          startY: u.y,
          targetX: target.x + (Math.random() - 0.5) * (u.kind === 'artillery' ? 28 : 8) * scatterScale,
          targetY: target.y + (Math.random() - 0.5) * (u.kind === 'artillery' ? 28 : 8) * scatterScale,
          progress: 0,
          duration: u.kind === 'infantry' ? (pKind === 'rocket' ? 0.5 : 0.22) : u.kind === 'tank' ? 0.34 : 0.72,
          damage: u.attack * (target.kind === 'tank' ? u.armorBonus : 1),
          splash: u.kind === 'artillery' ? 72 : pKind === 'rocket' ? 38 : u.kind === 'tank' ? 32 : 12,
          arcHeight: u.kind === 'artillery' ? 120 : pKind === 'rocket' ? 16 : u.kind === 'tank' ? 14 : 4,
          angle: u.heading,
          homing: pKind === 'rocket',
          targetUnitId: pKind === 'rocket' ? target.id : undefined,
        });
        events.push({
          type: u.kind === 'infantry' ? (pKind === 'rocket' ? 'rocket' : 'gunfire') : 'cannon',
          x: u.x,
          y: u.y,
          angle: u.heading,
          heavy: u.kind === 'artillery' || pKind === 'rocket',
        });
      }
    } else if (structInRange && targetStruct) {
      u.heading = Math.atan2(targetStruct.y - u.y, targetStruct.x - u.x);
      u.vx *= 0.8;
      u.vy *= 0.8;
      u.crouched = u.kind === 'infantry';
      if (u.fireCooldown <= 0) {
        const rallyBoost = u.side === 'player' && arena.rallyTimer > 0 ? 1.3 : 1;
        u.fireCooldown = u.fireRate / rallyBoost;
        u.recoil = 1;
        u.muzzleFlash = 1;
        arena.projectiles.push({
          id: arena.nextId++,
          side: u.side,
          kind: pKind,
          x: u.x,
          y: u.y,
          startX: u.x,
          startY: u.y,
          targetX: targetStruct.x + (Math.random() - 0.5) * 14,
          targetY: targetStruct.y + (Math.random() - 0.5) * 14,
          progress: 0,
          duration: u.kind === 'infantry' ? (pKind === 'rocket' ? 0.5 : 0.24) : u.kind === 'tank' ? 0.36 : 0.72,
          damage: u.attack * (u.role === 'at' ? 1.45 : 1),
          splash: u.kind === 'artillery' ? 74 : pKind === 'rocket' ? 40 : 26,
          arcHeight: u.kind === 'artillery' ? 120 : 12,
          angle: u.heading,
        });
        events.push({
          type: u.kind === 'infantry' ? (pKind === 'rocket' ? 'rocket' : 'gunfire') : 'cannon',
          x: u.x,
          y: u.y,
          angle: u.heading,
          heavy: u.kind !== 'infantry' || pKind === 'rocket',
        });
      }
    } else if (baseInRange) {
      u.heading = Math.atan2(enemyBaseY - u.y, enemyBaseX - u.x);
      u.vx *= 0.8;
      u.vy *= 0.8;
      if (u.fireCooldown <= 0) {
        const rallyBoost = u.side === 'player' && arena.rallyTimer > 0 ? 1.3 : 1;
        u.fireCooldown = u.fireRate / rallyBoost;
        u.recoil = 1;
        u.muzzleFlash = 1;
        arena.projectiles.push({
          id: arena.nextId++,
          side: u.side,
          kind: pKind,
          x: u.x,
          y: u.y,
          startX: u.x,
          startY: u.y,
          targetX: enemyBaseX + (Math.random() - 0.5) * 20,
          targetY: enemyBaseY + (Math.random() - 0.5) * 44,
          progress: 0,
          duration: u.kind === 'infantry' ? 0.24 : u.kind === 'tank' ? 0.36 : 0.72,
          damage: u.attack * (u.kind === 'artillery' ? 1.35 : 1),
          splash: u.kind === 'artillery' ? 74 : 26,
          arcHeight: u.kind === 'artillery' ? 125 : 10,
          angle: u.heading,
        });
        events.push({
          type: u.kind === 'infantry' ? 'gunfire' : 'cannon',
          x: u.x,
          y: u.y,
          angle: u.heading,
          heavy: u.kind === 'artillery',
        });
      }
    } else {
      // Tactical Stance movement goals
      let goalX = target ? target.x : enemyBaseX;
      let goalY = target ? target.y : enemyBaseY;
      if (u.side === 'player') {
        if (arena.stance === 'hold') {
          const holdLineX = u.kind === 'artillery' ? 250 : 470;
          if (u.x > holdLineX + 25) {
            goalX = holdLineX;
            goalY = u.y;
          } else {
            goalX = u.x;
            goalY = u.y;
            u.crouched = true;
          }
        } else if (arena.stance === 'flank' && u.x < ARENA_W - 320) {
          const edgeY = (u.flankLane ?? 1) < 0 ? 155 : ARENA_H - 165;
          goalX = targetStruct ? targetStruct.x : enemyBaseX;
          goalY = Math.abs(u.y - edgeY) > 65 ? edgeY : target ? target.y : enemyBaseY;
        }
      }
      const dx = goalX - u.x;
      const dy = goalY - u.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      if (d > 8) {
        const rallySpeed = (u.side === 'player' && arena.rallyTimer > 0 ? 1.25 : 1) * supPenalty;
        u.vx = (dx / d) * u.speed * rallySpeed;
        u.vy = (dy / d) * u.speed * rallySpeed;
        u.heading = Math.atan2(dy, dx);
        u.stridePhase = (u.stridePhase ?? 0) + dt * (u.speed * rallySpeed) * 0.2;
      } else {
        u.vx *= 0.7;
        u.vy *= 0.7;
      }

      if (u.kind !== 'infantry' && d > 8) {
        u.trackAccum = (u.trackAccum ?? 0) + u.speed * dt;
        if (u.trackAccum >= 18) {
          u.trackAccum = 0;
          arena.pendingScars.push({
            x: u.x,
            y: u.y,
            radius: 0,
            kind: 'track',
            angle: u.heading,
            alpha: 0.22,
            width: u.kind === 'tank' ? 22 : 18,
          });
          arena.tracks.push({
            x: u.x,
            y: u.y,
            angle: u.heading,
            alpha: 0.32,
            width: u.kind === 'tank' ? 22 : 18,
          });
          if (arena.tracks.length > 90) arena.tracks.shift();
        }
      }
    }

    // Soft separation between units
    let sepX = 0;
    let sepY = 0;
    for (const other of aliveUnits) {
      if (other.id === u.id) continue;
      const dx = u.x - other.x;
      const dy = u.y - other.y;
      const d = Math.hypot(dx, dy);
      const minSep = u.radius + other.radius + 6;
      if (d > 0.1 && d < minSep) {
        const push = (minSep - d) * 2.2;
        sepX += (dx / d) * push;
        sepY += (dy / d) * push;
      }
    }

    u.x = Math.max(105, Math.min(ARENA_W - 105, u.x + (u.vx + sepX) * dt));
    u.y = Math.max(115, Math.min(ARENA_H - 115, u.y + (u.vy + sepY) * dt));
  }

  // Projectiles, guided missile homing & real land/structure destruction
  for (let i = arena.projectiles.length - 1; i >= 0; i--) {
    const p = arena.projectiles[i];
    if (p.homing) {
      if (p.targetUnitId !== undefined) {
        const lockedU = arena.units.find((u) => u.id === p.targetUnitId && u.koTimer === 0);
        if (lockedU) {
          p.targetX += (lockedU.x - p.targetX) * Math.min(1, dt * 8);
          p.targetY += (lockedU.y - p.targetY) * Math.min(1, dt * 8);
        }
      } else if (p.targetStructureId !== undefined) {
        const lockedS = arena.structures.find((s) => s.id === p.targetStructureId && !s.destroyed);
        if (lockedS) {
          p.targetX = lockedS.x;
          p.targetY = lockedS.y;
        }
      }
    }

    p.progress += dt / p.duration;
    const t = Math.min(1, p.progress);
    const prevX = p.x;
    const prevY = p.y;
    p.x = p.startX + (p.targetX - p.startX) * t;
    p.y =
      p.startY +
      (p.targetY - p.startY) * t -
      Math.sin(t * Math.PI) * p.arcHeight;
    p.angle = Math.atan2(p.y - prevY, p.x - prevX);

    // Active Defense Interception: Hero Trophy Shield (Tank/MLRS) or IR Flares (Jet)
    if (p.side === 'enemy' && hero.respawnTimer <= 0) {
      const distHero = Math.hypot(p.x - hero.x, p.y - hero.y);
      const interceptByShield = hero.shieldTimer > 0 && distHero < 72;
      const interceptByFlare =
        hero.flareTimer > 0 && (p.kind === 'missile' || p.kind === 'rocket' || p.kind === 'bomb') && distHero < 140;
      if (interceptByShield || interceptByFlare) {
        events.push({ type: 'deflect', x: p.x, y: p.y });
        pushCallout(arena, interceptByFlare ? 'FLARE DECOY' : 'DEFLECTED', p.x, p.y - 16, '#7df9ff');
        arena.projectiles.splice(i, 1);
        continue;
      }
    }

    if (p.progress >= 1) {
      const impactX = p.targetX;
      const impactY = p.targetY;
      const mega = p.kind === 'cruise';
      const heavy =
        mega ||
        p.kind === 'artillery' ||
        p.kind === 'bomb' ||
        p.kind === 'rocket' ||
        p.kind === 'missile' ||
        p.kind === 'shell';

      if (p.kind !== 'bullet') {
        const craterRadius = mega
          ? 64
          : p.kind === 'bomb'
          ? 40
          : p.kind === 'rocket' || p.kind === 'artillery' || p.kind === 'missile'
          ? 28
          : 18;
        arena.craters.push({
          x: impactX,
          y: impactY,
          radius: craterRadius,
          alpha: mega ? 0.94 : 0.78,
          heat: mega ? 1 : p.kind === 'bomb' ? 0.92 : 0.58,
        });
        if (arena.craters.length > 48) arena.craters.shift();

        // Permanent ground destruction scar burned into offscreen terrain canvas!
        arena.pendingScars.push({
          x: impactX,
          y: impactY,
          radius: craterRadius,
          kind: mega || p.kind === 'bomb' ? 'crater' : 'scorch',
        });
        arena.pendingScars.push({
          x: impactX,
          y: impactY,
          radius: craterRadius * 1.1,
          kind: 'rubble',
        });

        arena.shake = Math.min(
          1,
          arena.shake + (mega ? 0.95 : p.kind === 'bomb' ? 0.52 : p.kind === 'rocket' || p.kind === 'missile' ? 0.3 : 0.17)
        );
      }

      if (mega) {
        arena.hitstop = 0.068;
        arena.flash = 0.88;
      } else if (p.kind === 'bomb') {
        arena.flash = Math.max(arena.flash, 0.32);
      }

      events.push({
        type: 'explosion',
        x: impactX,
        y: impactY,
        radius: p.splash,
        heavy,
        mega,
      });

      // Destroy nearby trees & rocks into charred stumps & rubble!
      if (heavy) {
        for (const pr of arena.props) {
          if (pr.destroyed) continue;
          if (Math.hypot(pr.x - impactX, pr.y - impactY) <= p.splash + pr.radius) {
            pr.hp -= p.damage;
            if (pr.hp <= 0) {
              pr.destroyed = true;
              arena.pendingScars.push({
                x: pr.x,
                y: pr.y,
                radius: pr.radius,
                kind: pr.kind === 'tree' ? 'stump' : 'rubble',
              });
            }
          }
        }
      }

      // Damage opposing destructible structures (bunkers, radar towers, fuel depots!)
      for (const s of arena.structures) {
        if (s.side === p.side || s.destroyed) continue;
        const d = Math.hypot(s.x - impactX, s.y - impactY);
        if (d <= p.splash + s.radius) {
          s.hp -= p.damage * (p.kind === 'missile' || p.kind === 'cruise' ? 1.25 : 1);
          s.hitFlash = 1;
          if (s.hp <= 0) {
            s.hp = 0;
            s.destroyed = true;
            arena.structuresDestroyedCount += 1;
            arena.civilianCasualties += s.kind === 'fuel' ? 58 : s.kind === 'bunker' ? 24 : 16;
            if (arena.damageActivities.length < 10) {
              arena.damageActivities.push(
                s.kind === 'fuel'
                  ? 'Fuel depot detonated (mega chain blast)'
                  : s.kind === 'radar'
                    ? 'Military radar installation destroyed'
                    : 'Concrete bunker breached & leveled'
              );
            }
            arena.pendingScars.push({
              x: s.x,
              y: s.y,
              radius: s.radius * 1.9,
              kind: 'crater',
            });
            if (s.side === 'enemy') {
              arena.commandPoints = Math.min(arena.maxCommandPoints, arena.commandPoints + 24);
              arena.playerKills += 1;
            }
            const isFuel = s.kind === 'fuel';
            events.push({
              type: 'structure_ko',
              x: s.x,
              y: s.y,
              radius: isFuel ? 145 : 88,
              heavy: true,
              mega: isFuel,
            });
            if (isFuel) {
              // Massive secondary fuel depot explosion damages nearby units!
              arena.shake = 1.0;
              arena.flash = 0.72;
              arena.hitstop = 0.055;
              for (const u of arena.units) {
                if (u.koTimer > 0) continue;
                const ud = Math.hypot(u.x - s.x, u.y - s.y);
                if (ud < 145) {
                  u.hp -= 135 * (1 - ud / 165);
                  u.hitFlash = 1;
                  if (u.hp <= 0) {
                    u.hp = 0;
                    u.koTimer = 0.45;
                    if (u.side === 'enemy') arena.playerKills += 1;
                    else arena.enemyKills += 1;
                  }
                }
              }
            }
          }
        }
      }

      // Damage opposing units within splash radius (+ suppression on bullet/MG hits!)
      for (const u of arena.units) {
        if (u.side === p.side || u.koTimer > 0) continue;
        const d = Math.hypot(u.x - impactX, u.y - impactY);
        if (d <= p.splash + u.radius) {
          const falloff = p.splash > 20 ? Math.max(0.45, 1 - d / (p.splash + u.radius + 10)) : 1;
          const holdArmor = u.side === 'player' && arena.stance === 'hold' ? 0.72 : 1;
          u.hp -= p.damage * falloff * holdArmor;
          u.hitFlash = 1;
          if (p.kind === 'bullet') {
            u.suppression = Math.min(1, (u.suppression ?? 0) + 0.34);
          }
          if (u.hp <= 0) {
            u.hp = 0;
            u.koTimer = 0.45;
            if (u.side === 'enemy') {
              arena.playerKills += 1;
              arena.commandPoints = Math.min(arena.maxCommandPoints, arena.commandPoints + 7);
              if (arena.elapsed - hero.lastKillTime < 4.2) {
                hero.killStreak += 1;
              } else {
                hero.killStreak = 1;
              }
              hero.lastKillTime = arena.elapsed;
              if (hero.killStreak >= 3) {
                pushCallout(arena, `${hero.killStreak}X STREAK`, u.x, u.y - 34, '#ffe08a');
              } else if (u.kind !== 'infantry') {
                pushCallout(arena, u.kind === 'tank' ? 'ARMOR KO' : 'ARTY KO', u.x, u.y - 26, '#ff9d3b');
              }
            } else {
              arena.enemyKills += 1;
            }
            if (u.kind !== 'infantry') {
              arena.hitstop = Math.max(arena.hitstop, 0.035);
              arena.shake = Math.min(1, arena.shake + 0.32);
            }
            events.push({ type: 'ko', x: u.x, y: u.y, heavy: u.kind !== 'infantry' });
          }
        }
      }

      // Check damage to Hero ground vehicle
      if (
        p.side === 'enemy' &&
        hero.respawnTimer <= 0 &&
        hero.weapon !== 'jet' &&
        hero.invulnTimer <= 0
      ) {
        const hd = Math.hypot(hero.x - impactX, hero.y - impactY);
        if (hd <= p.splash + 26) {
          const shield = hero.overdriveTimer > 0 ? 0.35 : 1;
          hero.hp -= p.damage * shield * 0.55;
          hero.hitFlash = 1;
          if (hero.hp <= 0) {
            hero.hp = 0;
            hero.respawnTimer = 4.0;
            arena.shake = 0.65;
            events.push({ type: 'explosion', x: hero.x, y: hero.y, radius: 64, heavy: true });
          }
        }
      }

      // Check base hit
      const targetBaseX = p.side === 'player' ? ARENA_W - 92 : 92;
      const targetBaseY = ARENA_H / 2;
      if (Math.hypot(impactX - targetBaseX, impactY - targetBaseY) <= p.splash + 54) {
        if (p.side === 'player') {
          arena.enemyBaseHp = Math.max(0, arena.enemyBaseHp - p.damage);
        } else {
          arena.playerBaseHp = Math.max(0, arena.playerBaseHp - p.damage);
        }
      }

      arena.projectiles.splice(i, 1);
    }
  }

  // Victory / defeat check
  if (arena.enemyBaseHp <= 0) {
    arena.status = 'victory';
    arena.shake = 1.0;
    arena.flash = 0.9;
    events.push({ type: 'victory', x: ARENA_W - 92, y: ARENA_H / 2, heavy: true, mega: true });
  } else if (arena.playerBaseHp <= 0) {
    arena.status = 'defeat';
    arena.shake = 1.0;
    events.push({ type: 'defeat', x: 92, y: ARENA_H / 2, heavy: true });
  }

  return events;
}

export function applyTacticalBattleOutcome(
  campaign: CampaignState,
  arena: TacticalArenaState
): void {
  const assaultIndex = campaign.assaults.findIndex((a) => a.id === arena.assaultId);
  const assault = assaultIndex >= 0 ? campaign.assaults[assaultIndex] : null;
  const targetCountry = campaign.countries[arena.toCountryId];
  const playerFaction = campaign.factions[campaign.playerFactionId];

  if (arena.status === 'victory') {
    if (arena.playerRole === 'attacker') {
      const survivors = Math.max(18, Math.round(20 + arena.playerKills * 2.2));
      resolveCountryCapture(
        campaign,
        arena.toCountryId,
        campaign.playerFactionId,
        survivors,
        Math.max(2, arena.playerArmorCount),
        Math.max(1, arena.playerAirCount)
      );
    } else {
      // Successfully defended own country!
      targetCountry.troops = Math.max(20, targetCountry.troops + Math.round(arena.playerKills * 1.4));
      targetCountry.morale = 100;
      campaign.battlesWon += 1;
      playerFaction.score += 180;
      pushLog(
        campaign,
        `Command victory defending ${COUNTRIES_BY_ID[arena.toCountryId]?.name}!`,
        'capture'
      );
    }
  } else if (arena.status === 'defeat') {
    if (arena.playerRole === 'attacker') {
      campaign.battlesLost += 1;
      pushLog(
        campaign,
        `Offensive against ${COUNTRIES_BY_ID[arena.toCountryId]?.name} defeated in the field.`,
        'enemy'
      );
    } else {
      resolveCountryCapture(
        campaign,
        arena.toCountryId,
        arena.attackerFactionId,
        Math.max(14, (assault?.troops ?? 25) * 0.75),
        Math.max(1, assault?.armor ?? 2),
        Math.max(0, assault?.air ?? 1)
      );
    }
  }

  const countryName = COUNTRIES_BY_ID[arena.toCountryId]?.name ?? arena.toCountryId;
  const battleCivs = Math.max(
    arena.civilianCasualties,
    Math.round(arena.craters.length * 6 + arena.structuresDestroyedCount * 24 + arena.playerKills * 3)
  );
  arena.civilianCasualties = battleCivs;
  const dmgDelta = Math.min(
    35,
    Math.round((arena.craters.length * 0.9 + arena.structuresDestroyedCount * 4.5 + 3.5) * 10) / 10
  );
  recordCountryDamageEvent(campaign, {
    countryId: arena.toCountryId,
    activityType: 'battle',
    summary: `Battle in ${countryName} (${arena.status.toUpperCase()} in ${Math.round(arena.elapsed)}s · ${arena.structuresDestroyedCount} structures hit · ${battleCivs} civ.)`,
    civilianCasualties: battleCivs,
    militaryLosses: arena.playerKills + arena.enemyKills,
    structuresDestroyed: arena.structuresDestroyedCount,
    cratersDelta: arena.craters.length,
    damageDelta: dmgDelta,
    timeUnderFireDelta: arena.elapsed,
  });

  if (assaultIndex >= 0) {
    campaign.assaults.splice(assaultIndex, 1);
  }
}
