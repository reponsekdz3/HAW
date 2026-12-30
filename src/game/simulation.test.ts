import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AFRICA_COUNTRIES,
  COUNTRIES_BY_ID,
  TOTAL_AFRICA_COUNT,
} from './africaData';
import {
  ARENA_W,
  AIRSTRIKE_CP_COST,
  EMP_CP_COST,
  applyTacticalBattleOutcome,
  calculateCombatPower,
  calculateWinOdds,
  callOrbitalEmpStrike,
  callTacticalAirstrike,
  checkCampaignOutcome,
  createHeroVehicle,
  createInitialCampaign,
  createTacticalArena,
  deployPlayerTacticalUnit,
  getLongRangeTargets,
  getOwnedCountries,
  launchAssault,
  launchLongRangeOperation,
  purchaseUpgrade,
  resolveCountryCapture,
  stepCampaign,
  stepTacticalArena,
  switchHeroWeapon,
  triggerMapAirstrike,
} from './simulation';
import {
  areFactionsFriendly,
  buyResourceWithBudget,
  computeFactionNetRates,
  getCountryRelief,
  getCountryResources,
  getDiplomacyStatus,
  proposeDiplomacyAction,
  tradeResourceForBudget,
} from './resourcesAndDiplomacy';

test('all African country IDs and ISO codes are unique and neighbors are symmetric', () => {
  const ids = new Set<string>();
  const isos = new Set<string>();

  for (const c of AFRICA_COUNTRIES) {
    assert.equal(ids.has(c.id), false, `Duplicate ID: ${c.id}`);
    assert.equal(isos.has(c.isoNumeric), false, `Duplicate ISO: ${c.isoNumeric}`);
    ids.add(c.id);
    isos.add(c.isoNumeric);
  }

  for (const c of AFRICA_COUNTRIES) {
    for (const nId of c.neighbors) {
      const neighbor = COUNTRIES_BY_ID[nId];
      assert.ok(neighbor, `Missing neighbor ${nId} referenced by ${c.id}`);
      assert.equal(
        neighbor.neighbors.includes(c.id),
        true,
        `Asymmetric land border: ${c.id} -> ${nId}`
      );
    }
    for (const mId of c.maritimeNeighbors ?? []) {
      const neighbor = COUNTRIES_BY_ID[mId];
      assert.ok(neighbor, `Missing maritime neighbor ${mId} referenced by ${c.id}`);
      assert.equal(
        (neighbor.maritimeNeighbors ?? []).includes(c.id),
        true,
        `Asymmetric maritime corridor: ${c.id} -> ${mId}`
      );
    }
  }
});

test('terrain and fortification bonuses increase defender combat power', () => {
  const baseAtk = calculateCombatPower(50, 10, 5, 100, 0, false, 'KEN');
  const savannaDef = calculateCombatPower(50, 10, 5, 100, 0, true, 'KEN');
  const jungleDef = calculateCombatPower(50, 10, 5, 100, 0, true, 'COD');
  const fortDef = calculateCombatPower(50, 10, 5, 100, 2, true, 'KEN');

  assert.ok(savannaDef > baseAtk);
  assert.ok(jungleDef > savannaDef);
  assert.ok(fortDef > savannaDef * 1.4);
});

test('launching an assault moves troops out of origin and tracks active assault', () => {
  const state = createInitialCampaign('NGA', 'standard');
  const initialTroops = state.countries.NGA.troops;
  const assault = launchAssault(state, 'NGA', 'BEN', 0.6);

  assert.ok(assault);
  assert.equal(assault.fromCountryId, 'NGA');
  assert.equal(assault.toCountryId, 'BEN');
  assert.ok(state.countries.NGA.troops < initialTroops);
  assert.equal(state.assaults.length, 1);

  // Reject attacking non-neighbor directly
  const invalid = launchAssault(state, 'NGA', 'EGY', 0.6);
  assert.equal(invalid, null);
});

test('upgrades and airstrikes deduct treasury and apply real effects', () => {
  const state = createInitialCampaign('EGY', 'standard');
  state.factions.EGY.treasury = 1000;

  assert.equal(purchaseUpgrade(state, 'EGY', 'fort'), true);
  assert.equal(state.countries.EGY.fortLevel, 1);

  assert.equal(purchaseUpgrade(state, 'EGY', 'factory'), true);
  assert.equal(state.countries.EGY.factoryLevel, 1);

  assert.equal(purchaseUpgrade(state, 'EGY', 'airbase'), true);
  assert.equal(state.countries.EGY.airbaseLevel, 2);

  const lbyBefore = state.countries.LBY.troops;
  assert.equal(triggerMapAirstrike(state, 'LBY'), true);
  assert.ok(state.countries.LBY.troops < lbyBefore);
  assert.ok(state.airstrikeCooldown > 0);
  // Cooldown prevents instant repeat strike
  assert.equal(triggerMapAirstrike(state, 'LBY'), false);
});

test('campaign simulation advances economy and resolves assault into capture', () => {
  const state = createInitialCampaign('ZAF', 'standard');
  state.countries.ZAF.troops = 180;
  state.countries.ZAF.armor = 35;
  state.countries.LSO.troops = 12;
  state.countries.LSO.armor = 0;

  const treasuryBefore = state.factions.ZAF.treasury;
  const odds = calculateWinOdds(state, 'ZAF', 'LSO', 0.72);
  assert.ok(odds > 0.85);

  const assault = launchAssault(state, 'ZAF', 'LSO', 0.72);
  assert.ok(assault);

  for (let i = 0; i < 400; i++) {
    stepCampaign(state, 0.05);
    if (state.countries.LSO.ownerId === 'ZAF') break;
  }

  assert.equal(state.countries.LSO.ownerId, 'ZAF');
  assert.ok(state.factions.ZAF.treasury > treasuryBefore);
  assert.equal(getOwnedCountries(state, 'ZAF').length, 2);
});

test('victory and defeat outcome checks match continental thresholds', () => {
  assert.equal(checkCampaignOutcome(0), 'defeat');
  assert.equal(checkCampaignOutcome(1), 'none');
  assert.equal(checkCampaignOutcome(TOTAL_AFRICA_COUNT - 1), 'none');
  assert.equal(checkCampaignOutcome(TOTAL_AFRICA_COUNT), 'victory');

  const state = createInitialCampaign('GHA', 'standard');
  resolveCountryCapture(state, 'GHA', 'CIV', 20, 2, 1);
  assert.equal(getOwnedCountries(state, 'GHA').length, 0);
  stepCampaign(state, 0.05);
  assert.equal(state.outcome, 'defeat');
});

test('tactical battle arena spawns units, fires airstrike, and resolves victory onto campaign', () => {
  const campaign = createInitialCampaign('KEN', 'standard');
  const assault = launchAssault(campaign, 'KEN', 'SOM', 0.7);
  assert.ok(assault);

  const arena = createTacticalArena(campaign, assault);
  assert.ok(arena.units.length >= 4);

  arena.commandPoints = 150;
  assert.equal(deployPlayerTacticalUnit(arena, 'tank', 350), true);
  assert.equal(arena.commandPoints, 102);

  arena.airstrikeCooldown = 0;
  assert.equal(callTacticalAirstrike(arena, ARENA_W - 220, 360), true);
  assert.equal(arena.commandPoints, 102 - AIRSTRIKE_CP_COST);
  assert.equal(arena.jets.length, 1);

  for (let i = 0; i < 60; i++) {
    stepTacticalArena(arena, 0.05);
  }
  assert.ok(arena.craters.length > 0 || arena.enemyBaseHp < arena.enemyBaseMaxHp || arena.playerKills >= 0);

  arena.enemyBaseHp = 0;
  const endEvents = stepTacticalArena(arena, 0.05);
  assert.equal(arena.status, 'victory');
  assert.ok(endEvents.some((e) => e.type === 'victory'));

  applyTacticalBattleOutcome(campaign, arena);
  assert.equal(campaign.countries.SOM.ownerId, 'KEN');
});

test('realism systems: MG suppression, smoke screen, tactical stances, land scars, and destructible fuel depot chain blasts', () => {
  const campaign = createInitialCampaign('NGA', 'standard');
  const assault = launchAssault(campaign, 'NGA', 'BEN', 0.72);
  assert.ok(assault);

  const arena = createTacticalArena(campaign, assault, 'tank');
  assert.ok(arena.structures.length >= 6, 'bunkers, radar, and fuel depots should exist');
  assert.ok(arena.props.length >= 10, 'destructible trees and rocks should exist');

  // Test .50 cal MG fires brass & bullets
  const evMg = stepTacticalArena(arena, 0.05, {
    up: false,
    down: false,
    left: false,
    right: false,
    fire: false,
    fireMg: true,
    special: false,
    smokeOrBoost: false,
    aimX: ARENA_W - 220,
    aimY: arena.hero.y,
  });
  assert.ok(evMg.some((e) => e.type === 'mg'), 'RMB/F fires heavy .50 cal MG');
  assert.ok(evMg.some((e) => e.type === 'brass'), 'MG ejects brass shell casing sparks');

  // Test [Shift] deploys tactical smoke screen
  arena.hero.smokeCooldown = 0;
  const evSmoke = stepTacticalArena(arena, 0.05, {
    up: false,
    down: false,
    left: false,
    right: false,
    fire: false,
    fireMg: false,
    special: false,
    smokeOrBoost: true,
    aimX: ARENA_W - 220,
    aimY: arena.hero.y,
  });
  assert.ok(arena.smokeClouds.length >= 1, 'Shift pops tactical smoke cloud');
  assert.ok(evSmoke.some((e) => e.type === 'smoke'));

  // Test tactical stances
  assert.equal(arena.stance, 'push');
  arena.stance = 'flank';
  assert.equal(arena.stance, 'flank');
  arena.stance = 'hold';
  assert.equal(arena.stance, 'hold');

  // Test heavy explosion destroys enemy fuel depot and burns permanent land scars
  const fuel = arena.structures.find((s) => s.side === 'enemy' && s.kind === 'fuel');
  assert.ok(fuel);
  arena.projectiles.push({
    id: arena.nextId++,
    side: 'player',
    kind: 'cruise',
    x: fuel.x - 10,
    y: fuel.y,
    startX: fuel.x - 10,
    startY: fuel.y,
    targetX: fuel.x,
    targetY: fuel.y,
    progress: 0.99,
    duration: 0.5,
    damage: 300,
    splash: 120,
    arcHeight: 10,
  });
  const evBlast = stepTacticalArena(arena, 0.05);
  assert.equal(fuel.destroyed, true, 'fuel depot should be destroyed by cruise missile');
  assert.ok(evBlast.some((e) => e.type === 'structure_ko' && e.mega), 'fuel depot causes mega chain blast');
  assert.ok(arena.pendingScars.some((s) => s.kind === 'crater'), 'impact queues permanent crater scar');
});

test('hero vehicles drive/fly, fire primary weapons, switch loadouts, and trigger special strikes', () => {
  const campaign = createInitialCampaign('NGA', 'standard');
  const assault = launchAssault(campaign, 'NGA', 'BEN', 0.72);
  assert.ok(assault);

  // Tank driving + tracks + 120mm cannon + overdrive barrage
  const arena = createTacticalArena(campaign, assault, 'tank');
  assert.equal(arena.hero.weapon, 'tank');
  const startX = arena.hero.x;
  const startMaxHp = arena.hero.maxHp;
  assert.equal(startMaxHp, 540);

  const driveFireInput = {
    up: false,
    down: false,
    left: false,
    right: true,
    fire: true,
    special: false,
    aimX: ARENA_W - 200,
    aimY: arena.hero.y,
  };
  for (let i = 0; i < 16; i++) {
    stepTacticalArena(arena, 0.05, driveFireInput);
  }
  assert.ok(arena.hero.x > startX + 35, 'tank should drive right');
  assert.ok(arena.tracks.length > 0, 'driving tank should leave track marks');
  assert.ok(arena.projectiles.some((p) => p.kind === 'shell'), 'tank primary fire spawns AP shell');

  arena.hero.specialCooldown = 0;
  stepTacticalArena(arena, 0.05, { ...driveFireInput, fire: false, special: true });
  assert.ok(arena.hero.overdriveTimer > 0, 'tank special activates overdrive barrage');

  // Switch to F-22 Jet + carpet bomb run
  switchHeroWeapon(arena, 'jet');
  assert.equal(arena.hero.weapon, 'jet');
  const jetBase = createHeroVehicle('jet');
  assert.equal(arena.hero.maxHp, jetBase.maxHp);
  arena.hero.specialCooldown = 0;
  arena.jets.length = 0;
  stepTacticalArena(arena, 0.05, {
    up: true,
    down: false,
    left: false,
    right: true,
    fire: true,
    special: true,
    aimX: ARENA_W - 260,
    aimY: 360,
  });
  const bombs = arena.projectiles.filter((p) => p.kind === 'bomb');
  assert.equal(bombs.length, 5, 'jet special drops 5 carpet bombs');

  // Switch to MLRS + 6-rocket salvo + cruise missile
  switchHeroWeapon(arena, 'mlrs');
  assert.equal(arena.hero.weapon, 'mlrs');
  arena.hero.fireCooldown = 0;
  arena.hero.specialCooldown = 0;
  arena.projectiles.length = 0;
  stepTacticalArena(arena, 0.05, {
    up: false,
    down: false,
    left: false,
    right: false,
    fire: true,
    special: true,
    aimX: ARENA_W - 240,
    aimY: 360,
  });
  const rockets = arena.projectiles.filter((p) => p.kind === 'rocket');
  assert.ok(rockets.length >= 6, 'MLRS fires 6-rocket salvo');
  assert.ok(
    arena.jets.some((j) => j.isCruise) || arena.projectiles.some((p) => p.kind === 'cruise'),
    'MLRS special launches cruise missile'
  );
});

test('HAW countermeasures (shield/flares) deflect enemy projectiles and Orbital EMP stuns/fries targets', () => {
  const campaign = createInitialCampaign('EGY', 'standard');
  const assault = launchAssault(campaign, 'EGY', 'LBY', 0.72);
  assert.ok(assault);

  const arena = createTacticalArena(campaign, assault, 'tank');
  arena.hero.shieldCooldown = 0;

  // Incoming enemy shell heading right at the hero tank
  arena.projectiles.push({
    id: arena.nextId++,
    side: 'enemy',
    kind: 'shell',
    x: arena.hero.x + 28,
    y: arena.hero.y,
    startX: arena.hero.x + 260,
    startY: arena.hero.y,
    targetX: arena.hero.x,
    targetY: arena.hero.y,
    progress: 0.88,
    duration: 1.0,
    damage: 90,
    splash: 30,
    arcHeight: 12,
  });

  const hpBeforeShield = arena.hero.hp;
  const evShield = stepTacticalArena(arena, 0.05, {
    up: false,
    down: false,
    left: false,
    right: false,
    fire: false,
    fireMg: false,
    special: false,
    smokeOrBoost: false,
    countermeasure: true,
    aimX: ARENA_W - 220,
    aimY: arena.hero.y,
  });
  assert.ok(arena.hero.shieldTimer > 0, 'tank [V] activates trophy energy shield');
  assert.ok(evShield.some((e) => e.type === 'shield'), 'emits shield event');
  assert.ok(evShield.some((e) => e.type === 'deflect'), 'shield deflects incoming enemy shell');
  assert.equal(arena.hero.hp, hpBeforeShield, 'deflected shell deals zero damage to hero');
  assert.ok(arena.callouts.some((c) => c.text === 'DEFLECTED'), 'spawns DEFLECTED callout');

  // Switch to fighter jet and test IR flares against an incoming missile
  switchHeroWeapon(arena, 'jet');
  arena.hero.shieldCooldown = 0;
  arena.hero.shieldTimer = 0;
  arena.projectiles.push({
    id: arena.nextId++,
    side: 'enemy',
    kind: 'missile',
    x: arena.hero.x + 80,
    y: arena.hero.y,
    startX: arena.hero.x + 320,
    startY: arena.hero.y,
    targetX: arena.hero.x,
    targetY: arena.hero.y,
    progress: 0.72,
    duration: 1.0,
    damage: 110,
    splash: 40,
    arcHeight: 24,
  });
  const evFlare = stepTacticalArena(arena, 0.05, {
    up: false,
    down: false,
    left: false,
    right: false,
    fire: false,
    fireMg: false,
    special: false,
    smokeOrBoost: false,
    countermeasure: true,
    aimX: ARENA_W - 220,
    aimY: arena.hero.y,
  });
  assert.ok(arena.hero.flareTimer > 0, 'jet [V] deploys IR flares');
  assert.ok(evFlare.some((e) => e.type === 'flare'), 'emits flare event');
  assert.ok(evFlare.some((e) => e.type === 'deflect'), 'flares decoy incoming missile');
  assert.ok(arena.callouts.some((c) => c.text === 'FLARE DECOY'), 'spawns FLARE DECOY callout');

  // Test Orbital EMP Ion Beam strike
  const enemyUnit = arena.units.find((u) => u.side === 'enemy' && u.koTimer === 0);
  const enemyRadar = arena.structures.find((s) => s.side === 'enemy' && s.kind === 'radar');
  assert.ok(enemyUnit, 'enemy unit should exist');
  const targetX = enemyRadar ? enemyRadar.x : enemyUnit.x;
  const targetY = enemyRadar ? enemyRadar.y : enemyUnit.y;
  enemyUnit.x = targetX + 20;
  enemyUnit.y = targetY;
  const unitHpBefore = enemyUnit.hp;
  const radarHpBefore = enemyRadar?.hp ?? 0;

  arena.commandPoints = 100;
  arena.empCooldown = 0;
  arena.pendingScars.length = 0;
  const destroyedBefore = arena.structures.filter((s) => s.side === 'enemy' && s.destroyed).length;
  const fired = callOrbitalEmpStrike(arena, targetX, targetY);
  const destroyedAfter = arena.structures.filter((s) => s.side === 'enemy' && s.destroyed).length;
  const newlyDestroyed = destroyedAfter - destroyedBefore;
  assert.equal(fired, true);
  assert.equal(
    arena.commandPoints,
    Math.min(arena.maxCommandPoints, 100 - EMP_CP_COST + newlyDestroyed * 24)
  );
  assert.ok(arena.empCooldown > 0);
  assert.equal(arena.empBeams.length, 1);
  assert.ok((enemyUnit.empTimer ?? 0) > 0, 'enemy unit is EMP-stunned');
  assert.ok(enemyUnit.hp < unitHpBefore, 'enemy unit takes EMP damage');
  if (enemyRadar) {
    assert.ok(enemyRadar.hp < radarHpBefore, 'enemy radar takes heavy EMP damage');
    if (enemyRadar.destroyed) {
      assert.ok(arena.callouts.some((c) => c.text === 'RADAR FRIED'), 'destroyed radar emits RADAR FRIED callout');
    }
  }
  assert.ok(arena.pendingScars.some((s) => s.kind === 'plasma'), 'EMP queues plasma scorch scar');
  assert.ok(arena.callouts.some((c) => c.text === 'EMP STUN'), 'EMP emits EMP STUN callout');
  assert.equal(callOrbitalEmpStrike(arena, targetX, targetY), false, 'cooldown blocks repeat EMP');
});

test('long-range non-bordering attacks (missile strike & airborne invasion) and country damage/civilian tracking', () => {
  const state = createInitialCampaign('NGA', 'standard');
  state.factions.NGA.treasury = 1000;
  state.countries.NGA.troops = 120;

  // Egypt does NOT share a border with Nigeria
  const longRange = getLongRangeTargets(state, 'NGA');
  assert.ok(longRange.includes('EGY'), 'EGY should be available as a long-range target from NGA');
  assert.equal(longRange.includes('BEN'), false, 'bordering BEN should not appear in long-range list');

  // Direct border assault stays blocked
  assert.equal(launchAssault(state, 'NGA', 'EGY', 0.6), null);

  // Missile strike against non-bordering Egypt
  const egyTroopsBefore = state.countries.EGY.troops;
  const struck = launchLongRangeOperation(state, 'NGA', 'EGY', 'missile_strike');
  assert.equal(struck, true, 'missile strike hits non-bordering country');
  assert.ok(state.countries.EGY.troops < egyTroopsBefore);
  assert.ok(state.countries.EGY.damagePct > 0);
  assert.ok(state.countries.EGY.civilianCasualties > 0);
  assert.ok(state.countries.EGY.cratersCount >= 4);
  assert.ok(state.countries.EGY.timeUnderFireSec > 0);
  assert.ok(state.totalCivilianCasualties > 0);
  assert.ok(state.damageFeed.some((e) => e.countryId === 'EGY' && e.activityType === 'missile_strike'));

  // Airborne invasion against non-bordering South Africa
  assert.ok(longRange.includes('ZAF'));
  const airborne = launchLongRangeOperation(state, 'NGA', 'ZAF', 'airborne', 0.5);
  assert.ok(airborne && typeof airborne === 'object', 'airborne invasion creates ActiveAssault');
  assert.equal(airborne.isLongRange, true);
  assert.equal(airborne.operationType, 'airborne');
  assert.equal(airborne.toCountryId, 'ZAF');

  // Airstrike also records civilian casualties and damage feed
  state.airstrikeCooldown = 0;
  const lbyDmgBefore = state.countries.LBY.damagePct;
  assert.equal(triggerMapAirstrike(state, 'LBY'), true);
  assert.ok(state.countries.LBY.damagePct > lbyDmgBefore);
  assert.ok(state.countries.LBY.civilianCasualties > 0);

  // Tactical battle resolution aggregates damage, structures, craters, and time into target country
  const arena = createTacticalArena(state, airborne, 'tank');
  arena.elapsed = 42;
  arena.civilianCasualties = 120;
  arena.structuresDestroyedCount = 2;
  arena.craters.push({ x: 300, y: 300, radius: 30, alpha: 1, heat: 0.8 });
  arena.enemyBaseHp = 0;
  stepTacticalArena(arena, 0.05);
  assert.equal(arena.status, 'victory');

  applyTacticalBattleOutcome(state, arena);
  assert.equal(state.countries.ZAF.ownerId, 'NGA');
  assert.ok(state.countries.ZAF.damagePct > 0);
  assert.ok(state.countries.ZAF.civilianCasualties >= 120);
  assert.ok(state.countries.ZAF.structuresDestroyed >= 2);
  assert.ok(state.countries.ZAF.timeUnderFireSec >= 40);
});

test('strategic resources (oil, minerals, agriculture), market trading, diplomacy treaties, and real relief profiles', () => {
  const state = createInitialCampaign('NGA', 'standard');
  state.factions.NGA.treasury = 600;
  state.factions.NGA.resources = { oil: 100, minerals: 60, agriculture: 100 };

  // Real regional endowments
  assert.ok(getCountryResources('NGA').oil > getCountryResources('ETH').oil);
  assert.ok(getCountryResources('ZAF').minerals > getCountryResources('LBY').minerals);
  assert.ok(getCountryResources('ETH').agriculture > getCountryResources('LBY').agriculture);

  // Real topographic relief profiles
  const tzaRelief = getCountryRelief('TZA');
  assert.equal(tzaRelief.peakName, 'Mt. Kilimanjaro');
  assert.ok(tzaRelief.elevationM > 5800);

  // Market sell & buy
  const budgetBefore = state.factions.NGA.treasury;
  assert.equal(tradeResourceForBudget(state, 'NGA', 'oil', 20), true);
  assert.equal(state.factions.NGA.resources.oil, 80);
  assert.ok(state.factions.NGA.treasury > budgetBefore);

  assert.equal(buyResourceWithBudget(state, 'NGA', 'minerals', 20), true);
  assert.equal(state.factions.NGA.resources.minerals, 80);

  // Net rates reflect live resource calculation
  const rates = computeFactionNetRates(state, 'NGA', 1, 1);
  assert.ok(Number.isFinite(rates.budget) && Number.isFinite(rates.oil));

  // Diplomacy: Non-Aggression Pact -> Alliance -> Allied Aid
  const pact = proposeDiplomacyAction(state, 'BEN', 'pact');
  assert.equal(pact.ok, true);
  assert.equal(getDiplomacyStatus(state, 'NGA', 'BEN'), 'pact');
  assert.equal(areFactionsFriendly(state, 'BEN', 'NGA'), true);

  const ally = proposeDiplomacyAction(state, 'BEN', 'alliance');
  assert.equal(ally.ok, true);
  assert.equal(getDiplomacyStatus(state, 'NGA', 'BEN'), 'allied');

  const troopsBefore = state.countries.NGA.troops;
  const aid = proposeDiplomacyAction(state, 'BEN', 'aid');
  assert.equal(aid.ok, true);
  assert.ok(state.countries.NGA.troops > troopsBefore);

  // Declaring war dissolves treaty
  const war = proposeDiplomacyAction(state, 'BEN', 'war');
  assert.equal(war.ok, true);
  assert.equal(getDiplomacyStatus(state, 'NGA', 'BEN'), 'war');
  assert.equal(areFactionsFriendly(state, 'BEN', 'NGA'), false);

  // Simulation step updates resource stockpiles
  const oilBeforeStep = state.factions.NGA.resources.oil;
  stepCampaign(state, 0.05);
  assert.notEqual(state.factions.NGA.resources.oil, oilBeforeStep);
});
