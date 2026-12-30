export type GameScreen =
  | 'title'
  | 'selecting'
  | 'playing'
  | 'battle'
  | 'paused'
  | 'gameover';

export type BiomeType = 'sahara' | 'savanna' | 'jungle';

export type SubRegion =
  | 'North Africa'
  | 'West Africa'
  | 'Central Africa'
  | 'East Africa'
  | 'Southern Africa';

export type AIDoctrine =
  | 'blitz'
  | 'fortress'
  | 'opportunist'
  | 'airpower';

export type DifficultyLevel = 'standard' | 'commander' | 'brutal';

export type ResourceKind = 'oil' | 'minerals' | 'agriculture';

export interface ResourceStockpile {
  oil: number;
  minerals: number;
  agriculture: number;
}

export type DiplomacyStatus = 'neutral' | 'pact' | 'allied' | 'war';

export interface FlagSpec {
  layout: 'h-tri' | 'v-tri' | 'h-stripes' | 'diag' | 'cross' | 'canton' | 'solid';
  colors: string[];
  accent?: string;
  symbol?: 'star' | 'circle' | 'crescent' | 'diamond' | 'bar' | 'none';
}

export interface CountryDef {
  id: string; // e.g., 'NGA', 'EGY'
  isoNumeric: string; // matches world-atlas countries-50m.json id (or 'SOMALILAND')
  name: string;
  shortName: string;
  capital: string;
  region: SubRegion;
  biome: BiomeType;
  color: string;
  flag: FlagSpec;
  baseTroops: number;
  baseArmor: number;
  baseAir: number;
  economy: number; // gold/sec
  manpowerRate: number; // troops/sec
  doctrine: AIDoctrine;
  neighbors: string[]; // IDs of bordering African nations (plus key maritime corridors)
  maritimeNeighbors?: string[]; // sea-crossings allowed (e.g. Madagascar <-> Mozambique)
}

export type OperationMode = 'ground' | 'naval' | 'airborne' | 'missile_strike';

export interface DamageActivityEntry {
  id: string;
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
}

export interface CountryState {
  id: string;
  ownerId: string; // original nation ID representing the controlling empire
  troops: number;
  maxTroops: number;
  armor: number;
  air: number;
  fortLevel: number; // 0-3
  factoryLevel: number; // 0-3
  airbaseLevel: number; // 0-2
  morale: number; // 40-100
  underAttackTimer: number;
  captureFlash: number;
  damagePct: number; // 0-100 cumulative war damage
  civilianCasualties: number;
  militaryLosses: number;
  structuresDestroyed: number;
  cratersCount: number;
  timesAttacked: number;
  timeUnderFireSec: number;
  lastActivity: string;
}

export interface FactionState {
  id: string; // original country ID
  name: string;
  color: string;
  treasury: number;
  doctrine: AIDoctrine;
  isPlayer: boolean;
  aiCooldown: number;
  score: number;
  territoriesLost: number;
  territoriesCaptured: number;
  eliminated: boolean;
  resources: ResourceStockpile;
}

export interface ActiveAssault {
  id: string;
  attackerFactionId: string;
  fromCountryId: string;
  toCountryId: string;
  troops: number;
  maxTroops: number;
  armor: number;
  air: number;
  progress: number; // 0..1 marching/clash progress
  phase: 'marching' | 'clash';
  clashTimer: number;
  isNaval: boolean;
  isLongRange?: boolean;
  operationType?: OperationMode;
  isPlayerInvolved: boolean;
  playerWonManual?: boolean;
}

export interface BattleLogEntry {
  id: string;
  text: string;
  tone: 'neutral' | 'ally' | 'enemy' | 'capture';
  time: number;
}

export interface CampaignState {
  campaignId: string;
  playerFactionId: string;
  difficulty: DifficultyLevel;
  elapsedSeconds: number;
  day: number;
  speed: 1 | 2 | 4;
  airstrikeCooldown: number;
  rallyCooldown: number;
  countries: Record<string, CountryState>;
  factions: Record<string, FactionState>;
  assaults: ActiveAssault[];
  logs: BattleLogEntry[];
  damageFeed: DamageActivityEntry[];
  totalCivilianCasualties: number;
  totalMilitaryKills: number;
  totalStructuresDestroyed: number;
  totalDamageEvents: number;
  battlesWon: number;
  battlesLost: number;
  airstrikesUsed: number;
  diplomacy: Record<string, Record<string, DiplomacyStatus>>;
  economyMultiplier: number;
  resourceMultiplier: number;
  outcome: 'none' | 'victory' | 'defeat';
  endSnapshot?: EndRunSnapshot;
}

export interface EndRunSnapshot {
  outcome: 'victory' | 'defeat';
  playerNationName: string;
  playerNationId: string;
  territoriesHeld: number;
  totalTerritories: number;
  battlesWon: number;
  battlesLost: number;
  daysElapsed: number;
  score: number;
  bestScore: number;
  rank: string;
}

export type TacticalUnitKind = 'infantry' | 'tank' | 'artillery';

export type InfantryRole = 'rifle' | 'at' | 'mg';

export type TacticalStance = 'push' | 'hold' | 'flank';

export type StructureKind = 'bunker' | 'radar' | 'fuel';

export type HeroFireMode = 'primary' | 'mg';

export type PlayerWeaponId = 'jet' | 'tank' | 'mlrs';

export interface WeaponLoadoutDef {
  id: PlayerWeaponId;
  name: string;
  role: string;
  primaryLabel: string;
  specialLabel: string;
  specialCooldown: number;
  firepower: number; // 1-100 visual rating
  armor: number;
  speed: number;
}

export const WEAPON_LOADOUTS: WeaponLoadoutDef[] = [
  {
    id: 'jet',
    name: 'F-22 Strike Jet',
    role: 'Air Dominance',
    primaryLabel: 'Autocannon + Missile',
    specialLabel: 'Carpet Bomb Run',
    specialCooldown: 8.5,
    firepower: 94,
    armor: 58,
    speed: 100,
  },
  {
    id: 'tank',
    name: 'Ironclad MBT',
    role: 'Heavy Breakthrough',
    primaryLabel: '120mm AP Cannon',
    specialLabel: 'Overdrive Barrage',
    specialCooldown: 7.0,
    firepower: 88,
    armor: 100,
    speed: 62,
  },
  {
    id: 'mlrs',
    name: 'MLRS Storm',
    role: 'Long-Range Siege',
    primaryLabel: '6-Rocket Salvo',
    specialLabel: 'Cruise Missile',
    specialCooldown: 9.0,
    firepower: 98,
    armor: 72,
    speed: 55,
  },
];

export interface HeroVehicle {
  weapon: PlayerWeaponId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number; // chassis/fuselage angle
  turretAngle: number; // aimed at cursor
  hp: number;
  maxHp: number;
  fireCooldown: number;
  specialCooldown: number;
  specialMaxCooldown: number;
  recoil: number;
  bank: number; // -1..1 jet visual roll when turning
  hitFlash: number;
  respawnTimer: number;
  overdriveTimer: number;
  muzzleFlash: number;
  trackAccum: number;
  invulnTimer: number;
  mgCooldown: number;
  smokeCooldown: number;
  smokeMaxCooldown: number;
  boostTimer: number;
  activeFireMode: HeroFireMode;
  lockedTargetId: number | null;
  lockedTargetKind: 'unit' | 'structure' | 'base' | null;
  antennaSwing: number;
  shieldTimer: number;
  shieldCooldown: number;
  shieldMaxCooldown: number;
  flareTimer: number;
  killStreak: number;
  lastKillTime: number;
}

export interface TacticalUnit {
  id: number;
  side: 'player' | 'enemy';
  kind: TacticalUnitKind;
  x: number; // normalized 0..1280 world coords
  y: number; // normalized 0..720 world coords
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  attack: number;
  range: number;
  speed: number;
  fireCooldown: number;
  fireRate: number;
  radius: number;
  hitFlash: number;
  koTimer: number; // > 0 when dying
  recoil: number;
  heading: number;
  armorBonus: number;
  muzzleFlash?: number;
  trackAccum?: number;
  role?: InfantryRole;
  suppression?: number; // 0..1 pinned down by MG fire
  stridePhase?: number;
  crouched?: boolean;
  flankLane?: -1 | 0 | 1;
  empTimer?: number; // stunned by orbital EMP strike
}

export interface TacticalProjectile {
  id: number;
  side: 'player' | 'enemy';
  kind: 'bullet' | 'shell' | 'artillery' | 'bomb' | 'missile' | 'rocket' | 'cruise';
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number;
  duration: number;
  damage: number;
  splash: number;
  arcHeight: number;
  angle?: number;
  trailSeed?: number;
  targetUnitId?: number;
  targetStructureId?: number;
  homing?: boolean;
  vx?: number;
  vy?: number;
}

export interface TacticalJet {
  id: number;
  side: 'player' | 'enemy';
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  vx: number;
  vy?: number;
  dropped: boolean;
  isCruise?: boolean;
}

export interface TacticalCrater {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  heat: number; // 1 -> 0 molten orange glow cooling to ash
}

export interface TacticalTrackMark {
  x: number;
  y: number;
  angle: number;
  alpha: number;
  width: number;
}

export interface DestructibleStructure {
  id: number;
  side: 'player' | 'enemy';
  kind: StructureKind;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  hitFlash: number;
  fireTimer: number;
}

export interface SmokeCloud {
  id: number;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
}

export interface TerrainProp {
  id: number;
  kind: 'tree' | 'rock';
  x: number;
  y: number;
  radius: number;
  angle: number;
  hp: number;
  destroyed: boolean;
}

export interface TerrainScar {
  x: number;
  y: number;
  radius: number;
  kind: 'scorch' | 'crater' | 'rubble' | 'track' | 'stump' | 'plasma';
  angle?: number;
  alpha?: number;
  width?: number;
}

export interface EmpBeamEffect {
  id: number;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  chainTargets: Array<{ x: number; y: number }>;
}

export interface FloatingCallout {
  id: number;
  text: string;
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface HeroInputState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  fire: boolean;
  fireMg?: boolean;
  special: boolean;
  smokeOrBoost?: boolean;
  countermeasure?: boolean;
  aimX: number;
  aimY: number;
}

export interface TacticalArenaState {
  assaultId: string;
  attackerFactionId: string;
  defenderFactionId: string;
  fromCountryId: string;
  toCountryId: string;
  biome: BiomeType;
  playerRole: 'attacker' | 'defender';
  playerBaseHp: number;
  playerBaseMaxHp: number;
  enemyBaseHp: number;
  enemyBaseMaxHp: number;
  playerFortLevel: number;
  enemyFortLevel: number;
  commandPoints: number;
  maxCommandPoints: number;
  cpRegenRate: number;
  airstrikeCooldown: number;
  empCooldown: number;
  rallyCooldown: number;
  rallyTimer: number;
  enemyReinforceTimer: number;
  enemyJetTimer: number;
  playerReserveTroops: number;
  enemyReserveTroops: number;
  enemyArmorCount: number;
  enemyAirCount: number;
  playerArmorCount: number;
  playerAirCount: number;
  rallyPointX: number;
  stance: TacticalStance;
  hero: HeroVehicle;
  units: TacticalUnit[];
  structures: DestructibleStructure[];
  smokeClouds: SmokeCloud[];
  props: TerrainProp[];
  projectiles: TacticalProjectile[];
  jets: TacticalJet[];
  craters: TacticalCrater[];
  tracks: TacticalTrackMark[];
  pendingScars: TerrainScar[];
  empBeams: EmpBeamEffect[];
  callouts: FloatingCallout[];
  incomingAlertTimer: number;
  theaterCoords?: string;
  assaultBearing?: string;
  nextId: number;
  elapsed: number;
  hitstop: number;
  shake: number;
  flash: number; // brief white-gold screen bloom on huge explosions
  playerKills: number;
  enemyKills: number;
  operationType?: OperationMode;
  structuresDestroyedCount: number;
  empStrikesUsed: number;
  airstrikesUsed: number;
  civilianCasualties: number;
  damageActivities: string[];
  status: 'active' | 'victory' | 'defeat';
  finishTimer: number;
}

export interface SaveRecord {
  bestScore: number;
  wins: number;
  lastPlayedNation?: string;
}

export const BIOME_IMAGES: Record<BiomeType, string> = {
  sahara: '/src/assets/images/biome_sahara_1798646440821.jpg',
  savanna: '/src/assets/images/biome_savanna_1798646442932.jpg',
  jungle: '/src/assets/images/biome_jungle_1798646440299.jpg',
};

export const TITLE_ART_URL = '/src/assets/images/haw_title_hero_1798650461743.jpg';

export const UPGRADE_COSTS = {
  fort: [120, 220, 360],
  factory: [160, 280, 440],
  airbase: [260, 480],
  reinforce: 95,
  airstrike: 140,
  missileStrike: 185,
  airborneCost: 65,
} as const;
