/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Database,
  Lightbulb,
  Maximize2,
  Pause,
  Play,
  Shield,
  User,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  COUNTRIES_BY_ID,
  TOTAL_AFRICA_COUNT,
} from './game/africaData';
import { warAudio } from './game/audio';
import { getTheaterGeoBrief } from './game/mapGeometry';
import {
  applyTacticalBattleOutcome,
  buildEndRunSnapshot,
  createInitialCampaign,
  createTacticalArena,
  getOwnedCountries,
  launchAssault,
  launchLongRangeOperation,
  purchaseUpgrade,
  stepCampaign,
  triggerMapAirstrike,
} from './game/simulation';
import type {
  ActiveAssault,
  CampaignState,
  DifficultyLevel,
  EndRunSnapshot,
  GameScreen,
  PlayerWeaponId,
  ResourceKind,
  SaveRecord,
  TacticalArenaState,
} from './game/types';
import {
  buyResourceWithBudget,
  proposeDiplomacyAction,
  tradeResourceForBudget,
} from './game/resourcesAndDiplomacy';
import { AfricaMapCanvas, type MapBurstRequest } from './components/AfricaMapCanvas';
import { AuthProfileModal } from './components/AuthProfileModal';
import { CountryInspector } from './components/CountryInspector';
import { FeedbackModal } from './components/FeedbackModal';
import { FlagBadge } from './components/FlagBadge';
import { ManagementModal } from './components/ManagementModal';
import { GameOverModal, PauseModal } from './components/Modals';
import { TacticalBattleView } from './components/TacticalBattleCanvas';
import { TitleScreen } from './components/TitleScreen';
import { WarArchiveModal } from './components/WarArchiveModal';
import {
  appendWarLog,
  recordCampaignStart,
  saveWarRecord,
  syncCampaignSummary,
  upsertCountryDamage,
} from './firebase/warLogService';
import { useFirebase } from './firebase/FirebaseProvider';

const STORAGE_KEY = 'iron_horizon_africa_save_v1';

function loadSaveRecord(): SaveRecord {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestScore: 0, wins: 0 };
    const parsed = JSON.parse(raw) as Partial<SaveRecord>;
    return {
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      wins: typeof parsed.wins === 'number' ? parsed.wins : 0,
      lastPlayedNation:
        typeof parsed.lastPlayedNation === 'string'
          ? parsed.lastPlayedNation
          : undefined,
    };
  } catch {
    return { bestScore: 0, wins: 0 };
  }
}

function writeSaveRecord(rec: SaveRecord): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rec));
  } catch {
    // Ignore storage quota errors in sandboxed iframes
  }
}

export default function App() {
  const [save, setSave] = useState<SaveRecord>(() => loadSaveRecord());
  const [screen, setScreen] = useState<GameScreen>('title');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('standard');
  const [selectedWeapon, setSelectedWeapon] = useState<PlayerWeaponId>('jet');
  const [previewNationId, setPreviewNationId] = useState<string>(
    save.lastPlayedNation && COUNTRIES_BY_ID[save.lastPlayedNation]
      ? save.lastPlayedNation
      : 'NGA'
  );
  const [selectedCountryId, setSelectedCountryId] = useState<string | null>(null);
  const [hoveredCountryId, setHoveredCountryId] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [resetViewSignal, setResetViewSignal] = useState(0);
  const [zoomSignal, setZoomSignal] = useState({ id: 0, delta: 1 });
  const [activeArena, setActiveArena] = useState<TacticalArenaState | null>(null);
  const [endSnapshot, setEndSnapshot] = useState<EndRunSnapshot | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [, setUiTick] = useState(0);
  const { user, profile, appConfig, isSuperAdmin } = useFirebase();

  const campaignRef = useRef<CampaignState | null>(null);
  const burstQueueRef = useRef<MapBurstRequest[]>([]);
  const burstIdRef = useRef(1);
  const prePauseScreenRef = useRef<'playing' | 'battle'>('playing');

  const forceHudRefresh = useCallback(() => {
    setUiTick((t) => t + 1);
  }, []);

  const pushBurst = useCallback(
    (countryId: string, color: string, heavy = false, label?: string) => {
      burstQueueRef.current.push({
        id: burstIdRef.current++,
        countryId,
        color,
        heavy,
        label,
      });
    },
    []
  );

  // Sync game state to body[data-state] for clean shell visibility & verification
  useEffect(() => {
    const mapped =
      screen === 'selecting'
        ? 'selecting'
        : screen === 'battle'
        ? 'playing'
        : screen;
    document.body.dataset.state = mapped;
  }, [screen]);

  const startCampaign = useCallback(
    (nationId: string, diff: DifficultyLevel = difficulty) => {
      const fresh = createInitialCampaign(nationId, diff);
      fresh.economyMultiplier = appConfig.economyMultiplier || 1;
      fresh.resourceMultiplier = appConfig.resourceMultiplier || 1;
      campaignRef.current = fresh;
      setSelectedCountryId(nationId);
      setPreviewNationId(nationId);
      setActiveArena(null);
      setEndSnapshot(null);
      setScreen('playing');
      setResetViewSignal((s) => s + 1);
      const nextSave: SaveRecord = { ...save, lastPlayedNation: nationId };
      setSave(nextSave);
      writeSaveRecord(nextSave);
      warAudio.playWarHorn();
      (document.activeElement as HTMLElement | null)?.blur?.();
      if (user) {
        const def = COUNTRIES_BY_ID[nationId];
        void recordCampaignStart(
          fresh.campaignId,
          nationId,
          def?.name ?? nationId,
          diff
        ).catch((err) => console.error('Cloud campaign init skipped:', err));
      }
    },
    [appConfig.economyMultiplier, appConfig.resourceMultiplier, difficulty, save, user]
  );

  // ?autostart=1 support to jump directly into active play
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      startCampaign(previewNationId, 'standard');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Main real-time campaign simulation loop (decoupled from React 60 Hz renders)
  useEffect(() => {
    if (screen !== 'playing') return;
    let rafId = 0;
    let lastTime = performance.now();
    let hudAccum = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const camp = campaignRef.current;

      if (camp && camp.outcome === 'none') {
        const events = stepCampaign(camp, dt);
        for (const ev of events) {
          if (ev.type === 'explosion' && ev.countryId) {
            pushBurst(ev.countryId, '#ff8d3d', false);
          } else if (ev.type === 'capture' && ev.countryId) {
            const fac = ev.factionId ? camp.factions[ev.factionId] : null;
            pushBurst(
              ev.countryId,
              fac?.color ?? '#f2c15a',
              true,
              fac?.isPlayer ? 'CAPTURED!' : undefined
            );
            if (fac?.isPlayer) warAudio.playCapture();
          } else if (ev.type === 'victory' || ev.type === 'defeat') {
            const snap = buildEndRunSnapshot(camp, save.bestScore);
            setEndSnapshot(snap);
            const nextSave: SaveRecord = {
              bestScore: Math.max(save.bestScore, snap.score),
              wins: save.wins + (ev.type === 'victory' ? 1 : 0),
              lastPlayedNation: camp.playerFactionId,
            };
            setSave(nextSave);
            writeSaveRecord(nextSave);
            if (user) {
              void syncCampaignSummary(camp.campaignId, {
                countriesCaptured: getOwnedCountries(camp, camp.playerFactionId).length,
                totalCivilianCasualties: camp.totalCivilianCasualties,
                totalMilitaryKills: camp.totalMilitaryKills,
                totalStructuresDestroyed: camp.totalStructuresDestroyed,
                totalTimeTakenSec: camp.elapsedSeconds,
                totalDamageEvents: camp.totalDamageEvents,
                status: ev.type,
              }).catch((err) => console.error('Cloud campaign end sync skipped:', err));
            }
            setScreen('gameover');
            if (ev.type === 'victory') warAudio.playVictory();
            else warAudio.playDefeat();
            return;
          }
        }

        hudAccum += dt;
        if (hudAccum >= 0.22) {
          hudAccum = 0;
          forceHudRefresh();
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [screen, forceHudRefresh, pushBurst, save.bestScore, save.wins]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const key = e.key.toLowerCase();

      if (screen === 'title' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        warAudio.playSelect();
        setScreen('selecting');
        return;
      }

      if (key === 'm') {
        setMuted(warAudio.toggleMute());
        return;
      }

      if (key === 'p' || e.key === 'Escape') {
        if (screen === 'playing') {
          prePauseScreenRef.current = 'playing';
          setScreen('paused');
        } else if (screen === 'battle') {
          prePauseScreenRef.current = 'battle';
          setScreen('paused');
        } else if (screen === 'paused') {
          setScreen(prePauseScreenRef.current);
        }
        return;
      }

      if (screen === 'playing' && campaignRef.current) {
        if (key === '1') {
          campaignRef.current.speed = 1;
          forceHudRefresh();
        } else if (key === '2') {
          campaignRef.current.speed = 2;
          forceHudRefresh();
        } else if (key === '3' || key === '4') {
          campaignRef.current.speed = 4;
          forceHudRefresh();
        } else if (key === 'r') {
          setResetViewSignal((s) => s + 1);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, forceHudRefresh]);

  const handleSelectCountryOnMap = useCallback(
    (countryId: string | null) => {
      if (screen === 'selecting') {
        if (countryId) {
          warAudio.playSelect();
          setPreviewNationId(countryId);
        }
        return;
      }
      if (countryId) warAudio.playSelect();
      setSelectedCountryId(countryId);
    },
    [screen]
  );

  const handleAttack = useCallback(
    (fromId: string, toId: string) => {
      const camp = campaignRef.current;
      if (!camp) return;
      const assault = launchAssault(camp, fromId, toId, 0.72);
      if (assault) {
        warAudio.playWarHorn();
        pushBurst(toId, '#f28c38', false, 'ASSAULT!');
        forceHudRefresh();
      }
    },
    [forceHudRefresh, pushBurst]
  );

  const handleUpgrade = useCallback(
    (countryId: string, kind: 'fort' | 'factory' | 'airbase' | 'reinforce') => {
      const camp = campaignRef.current;
      if (!camp) return;
      if (purchaseUpgrade(camp, countryId, kind)) {
        warAudio.playUpgrade();
        pushBurst(countryId, '#f0cc75', false, kind === 'reinforce' ? '+24' : 'BUILT');
        forceHudRefresh();
      }
    },
    [forceHudRefresh, pushBurst]
  );

  const persistLatestDamage = useCallback(
    (
      camp: CampaignState,
      targetId: string,
      opts?: {
        opType?: 'ground' | 'naval' | 'airborne' | 'missile_strike' | 'airstrike';
        weapon?: 'jet' | 'tank' | 'mlrs' | 'strategic';
        outcome?: 'victory' | 'defeat' | 'strike';
        timeTaken?: number;
        craters?: number;
        structures?: number;
        enemyLosses?: number;
        playerLosses?: number;
        activities?: string[];
      }
    ) => {
      if (!user) return;
      const latest = camp.damageFeed[0];
      if (!latest) return;
      const targetName = COUNTRIES_BY_ID[targetId]?.name ?? targetId;
      const attackerName = COUNTRIES_BY_ID[camp.playerFactionId]?.name ?? camp.playerFactionId;
      void appendWarLog({
        campaignId: camp.campaignId,
        countryId: targetId,
        countryName: targetName,
        activityType: latest.activityType,
        summary: latest.summary,
        civilianCasualties: latest.civilianCasualties,
        damageDelta: latest.damageDelta,
        elapsedSec: latest.elapsedSec,
      }).catch((err) => console.error('WarLog sync skipped:', err));

      void upsertCountryDamage({
        countryId: targetId,
        countryName: targetName,
        damageDelta: latest.damageDelta,
        civilianCasualtiesDelta: latest.civilianCasualties,
        militaryLossesDelta: (opts?.enemyLosses ?? 0) + (opts?.playerLosses ?? 0) || Math.round(latest.damageDelta * 2),
        structuresDestroyedDelta: opts?.structures ?? 1,
        cratersDelta: opts?.craters ?? 2,
        timeUnderFireDelta: opts?.timeTaken ?? 12,
        lastActivity: latest.summary,
      }).catch((err) => console.error('CountryDamage sync skipped:', err));

      if (opts?.opType) {
        void saveWarRecord({
          campaignId: camp.campaignId,
          attackerId: camp.playerFactionId,
          attackerName,
          defenderId: targetId,
          defenderName: targetName,
          operationType: opts.opType,
          outcome: opts.outcome ?? 'strike',
          weaponUsed: opts.weapon ?? 'strategic',
          timeTakenSec: opts.timeTaken ?? 15,
          civilianCasualties: latest.civilianCasualties,
          militaryKills: opts.enemyLosses ?? Math.round(latest.damageDelta * 2),
          enemyLosses: opts.enemyLosses ?? Math.round(latest.damageDelta * 2),
          playerLosses: opts.playerLosses ?? 0,
          structuresDestroyed: opts.structures ?? 1,
          cratersCreated: opts.craters ?? 2,
          damagePct: latest.damageDelta,
          activities: opts.activities && opts.activities.length > 0 ? opts.activities : [latest.summary],
        }).catch((err) => console.error('WarRecord sync skipped:', err));
      }

      void syncCampaignSummary(camp.campaignId, {
        countriesCaptured: getOwnedCountries(camp, camp.playerFactionId).length,
        totalCivilianCasualties: camp.totalCivilianCasualties,
        totalMilitaryKills: camp.totalMilitaryKills,
        totalStructuresDestroyed: camp.totalStructuresDestroyed,
        totalTimeTakenSec: camp.elapsedSeconds,
        totalDamageEvents: camp.totalDamageEvents,
        status: camp.outcome === 'none' ? 'active' : camp.outcome,
      }).catch((err) => console.error('CampaignSummary sync skipped:', err));
    },
    [user]
  );

  const handleTradeResource = useCallback(
    (kind: ResourceKind, mode: 'sell' | 'buy') => {
      const camp = campaignRef.current;
      if (!camp) return;
      const ok =
        mode === 'sell'
          ? tradeResourceForBudget(camp, camp.playerFactionId, kind, 20)
          : buyResourceWithBudget(camp, camp.playerFactionId, kind, 20);
      if (ok) {
        warAudio.playUpgrade();
        forceHudRefresh();
      }
    },
    [forceHudRefresh]
  );

  const handleDiplomacy = useCallback(
    (targetFactionId: string, action: 'pact' | 'alliance' | 'war' | 'aid') => {
      const camp = campaignRef.current;
      if (!camp) return;
      const res = proposeDiplomacyAction(camp, targetFactionId, action);
      if (res.ok) {
        camp.logs.unshift({
          id: `dip-${Date.now()}`,
          text: res.message,
          tone: action === 'war' ? 'enemy' : 'ally',
          time: camp.elapsedSeconds,
        });
        warAudio.playSelect();
        pushBurst(
          targetFactionId,
          action === 'war' ? '#ff3b5c' : action === 'alliance' ? '#39ff9e' : '#22f3ff',
          action === 'alliance',
          action === 'war' ? 'WAR!' : action === 'alliance' ? 'ALLIED' : action === 'pact' ? 'PACT' : 'AID'
        );
        forceHudRefresh();
      }
    },
    [forceHudRefresh, pushBurst]
  );

  const handleLongRangeOp = useCallback(
    (fromId: string, toId: string, mode: 'airborne' | 'missile_strike') => {
      const camp = campaignRef.current;
      if (!camp) return;
      const res = launchLongRangeOperation(camp, fromId, toId, mode, 0.65);
      if (res) {
        if (mode === 'missile_strike') {
          warAudio.playJetPass();
          warAudio.playExplosion(true, true);
          pushBurst(toId, '#22f3ff', true, 'MISSILE HIT');
          persistLatestDamage(camp, toId, {
            opType: 'missile_strike',
            weapon: 'strategic',
            outcome: 'strike',
            timeTaken: 18,
            craters: 4,
            structures: 1,
          });
        } else {
          warAudio.playWarHorn();
          pushBurst(toId, '#ffd166', true, 'AIRBORNE!');
        }
        forceHudRefresh();
      }
    },
    [forceHudRefresh, persistLatestDamage, pushBurst]
  );

  const handleAirstrike = useCallback(
    (targetCountryId: string) => {
      const camp = campaignRef.current;
      if (!camp) return;
      if (triggerMapAirstrike(camp, targetCountryId)) {
        warAudio.playJetPass();
        warAudio.playExplosion(true);
        pushBurst(targetCountryId, '#ff6a33', true, 'AIRSTRIKE');
        persistLatestDamage(camp, targetCountryId, {
          opType: 'airstrike',
          weapon: 'strategic',
          outcome: 'strike',
          timeTaken: 12,
          craters: 3,
          structures: 1,
        });
        forceHudRefresh();
      }
    },
    [forceHudRefresh, persistLatestDamage, pushBurst]
  );

  const handleEnterBattle = useCallback(
    (assault: ActiveAssault) => {
      const camp = campaignRef.current;
      if (!camp) return;
      const arena = createTacticalArena(camp, assault, selectedWeapon);
      const geo = getTheaterGeoBrief(assault.fromCountryId, assault.toCountryId);
      arena.theaterCoords = geo.coords;
      arena.assaultBearing = geo.bearing;
      setActiveArena(arena);
      setScreen('battle');
      warAudio.playWarHorn();
    },
    [selectedWeapon]
  );

  const handleBattleResolved = useCallback(
    (arena: TacticalArenaState) => {
      const camp = campaignRef.current;
      if (camp) {
        applyTacticalBattleOutcome(camp, arena);
        if (arena.status === 'victory') {
          pushBurst(arena.toCountryId, '#f3cf78', true, 'VICTORY!');
        } else {
          pushBurst(arena.toCountryId, '#e04f3e', true, 'DEFEAT');
        }
        persistLatestDamage(camp, arena.toCountryId, {
          opType: arena.operationType ?? 'ground',
          weapon: arena.hero.weapon,
          outcome: arena.status === 'victory' ? 'victory' : 'defeat',
          timeTaken: arena.elapsed,
          craters: arena.craters.length,
          structures: arena.structuresDestroyedCount,
          enemyLosses: arena.playerKills,
          playerLosses: arena.enemyKills,
          activities: arena.damageActivities,
        });
      }
      setActiveArena(null);
      setScreen('playing');
      forceHudRefresh();
    },
    [forceHudRefresh, persistLatestDamage, pushBurst]
  );

  const camp = campaignRef.current;
  const playerFaction = camp ? camp.factions[camp.playerFactionId] : null;
  const playerDef = camp ? COUNTRIES_BY_ID[camp.playerFactionId] : null;
  const ownedIds = camp ? getOwnedCountries(camp, camp.playerFactionId) : [];
  const totalTroops = camp
    ? Math.round(ownedIds.reduce((s, id) => s + camp.countries[id].troops, 0))
    : 0;
  const playerAssaults = camp
    ? camp.assaults.filter((a) => a.isPlayerInvolved)
    : [];

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#09131b]">
      {/* TITLE / INTERACTIVE LANDING SCREEN */}
      {screen === 'title' && (
        <TitleScreen
          bestScore={save.bestScore}
          wins={save.wins}
          featuredNationId={appConfig.featuredNationId}
          onStartSelect={() => {
            warAudio.playSelect();
            setScreen('selecting');
          }}
          onQuickSkirmish={(nationId) => startCampaign(nationId, difficulty)}
          onOpenAuth={() => setAuthOpen(true)}
          onOpenFeedback={() => setFeedbackOpen(true)}
          onOpenArchive={() => setArchiveOpen(true)}
          onOpenAdmin={() => setAdminOpen(true)}
        />
      )}

      {/* TACTICAL BATTLEFIELD ARENA */}
      {screen === 'battle' && activeArena && camp && (
        <TacticalBattleView
          arena={activeArena}
          playerFactionColor={
            camp.factions[camp.playerFactionId]?.color ?? '#3ea37e'
          }
          enemyFactionColor={
            camp.factions[
              activeArena.playerRole === 'attacker'
                ? activeArena.defenderFactionId
                : activeArena.attackerFactionId
            ]?.color ?? '#d94a3d'
          }
          onSelectWeapon={(w) => {
            warAudio.playSelect();
            setSelectedWeapon(w);
          }}
          onBattleResolved={handleBattleResolved}
          onRetreat={() => {
            setActiveArena(null);
            setScreen('playing');
          }}
        />
      )}

      {/* STRATEGIC AFRICA MAP (Selecting, Playing, Paused, GameOver backdrop) */}
      {(screen === 'selecting' ||
        screen === 'playing' ||
        screen === 'paused' ||
        screen === 'gameover') && (
        <>
          <AfricaMapCanvas
            mode={screen === 'paused' ? prePauseScreenRef.current : screen}
            campaignRef={campaignRef}
            selectedCountryId={selectedCountryId}
            targetCountryId={null}
            playerPreviewId={previewNationId}
            hoveredCountryId={hoveredCountryId}
            burstQueueRef={burstQueueRef}
            resetViewSignal={resetViewSignal}
            zoomSignal={zoomSignal}
            onHoverCountry={setHoveredCountryId}
            onSelectCountry={handleSelectCountryOnMap}
            onAttackTarget={handleAttack}
          />

          {/* SELECTING MODE OVERLAY */}
          {screen === 'selecting' && (
            <div className="pointer-events-none fixed inset-0 p-4 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-4">
                <div className="pointer-events-auto war-panel rounded-md px-5 py-3">
                  <div className="font-display text-lg sm:text-xl font-bold tracking-wider text-[#f3d184]">
                    SELECT YOUR NATION
                  </div>
                  <div className="text-xs text-[#a69f8f]">
                    Click any country on the map or pick from the command roster
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pointer-events-auto">
                  <button
                    onClick={() => setFeedbackOpen(true)}
                    className="war-btn-ghost rounded px-2.5 sm:px-3 py-2 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Lightbulb className="w-3.5 h-3.5 text-[#ffd166]" />
                    <span className="hidden sm:inline">Ideas</span>
                  </button>
                  <button
                    onClick={() => setArchiveOpen(true)}
                    className="war-btn-emp rounded px-2.5 sm:px-3.5 py-2 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">War Archive</span>
                  </button>
                  {isSuperAdmin && (
                    <button
                      onClick={() => setAdminOpen(true)}
                      className="war-btn-neon-gold rounded px-2.5 sm:px-3 py-2 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Shield className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Admin</span>
                    </button>
                  )}
                  <button
                    onClick={() => setAuthOpen(true)}
                    className="war-panel rounded px-2.5 sm:px-3 py-2 text-xs font-bold text-[#eef7ff] border border-[#22f3ff]/35 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <User className="w-3.5 h-3.5 text-[#22f3ff]" />
                    <span className="hidden sm:inline max-w-[90px] truncate">
                      {user ? profile?.callsign || 'Profile' : 'Sign In'}
                    </span>
                  </button>
                  <button
                    onClick={() => setScreen('title')}
                    className="war-btn-ghost rounded px-3 sm:px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    Title
                  </button>
                </div>
              </div>

              {/* Right-side Country Selection Drawer */}
              <div className="fixed right-4 top-[84px] bottom-4 flex items-start pointer-events-none">
                <CountryInspector
                  mode="selecting"
                  campaign={null}
                  selectedId={previewNationId}
                  difficulty={difficulty}
                  selectedWeapon={selectedWeapon}
                  onSelectWeapon={(w) => {
                    warAudio.playSelect();
                    setSelectedWeapon(w);
                  }}
                  onChangeDifficulty={setDifficulty}
                  onSelectNation={(id) => {
                    warAudio.playSelect();
                    setPreviewNationId(id);
                  }}
                  onStartCampaign={(id) => startCampaign(id, difficulty)}
                  onAttack={handleAttack}
                  onLongRangeOp={handleLongRangeOp}
                  onUpgrade={handleUpgrade}
                  onAirstrike={handleAirstrike}
                  onEnterBattle={handleEnterBattle}
                />
              </div>
            </div>
          )}

          {/* ACTIVE CAMPAIGN HUD */}
          {screen === 'playing' && camp && playerFaction && playerDef && (
            <div className="pointer-events-none fixed inset-0 p-3 sm:p-4">
              {/* Top-Left Empire Telemetry Cluster */}
              <div className="pointer-events-auto fixed left-3 top-3 sm:left-4 sm:top-4 war-panel rounded-md px-3.5 py-2.5 flex items-center gap-4">
                <button
                  onClick={() => setSelectedCountryId(camp.playerFactionId)}
                  className="flex items-center gap-2.5 text-left hover:opacity-90"
                  title="Focus capital"
                >
                  <FlagBadge flag={playerDef.flag} name={playerDef.name} code={playerDef.id} size="md" />
                  <div className="hidden sm:block">
                    <div className="font-display text-sm font-bold text-[#f4eedf] leading-tight">
                      {playerDef.shortName}
                    </div>
                    <div className="font-mono-tabular text-[11px] text-[#a69f8f]">
                      Day {camp.day}
                    </div>
                  </div>
                </button>

                <div className="h-7 w-px bg-[#efe8d8]/15" />

                <div>
                  <div className="text-[10px] font-condensed tracking-wider text-[#9c9684]">
                    BUDGET
                  </div>
                  <div className="font-mono-tabular text-sm font-semibold text-[#f0c767]">
                    ${Math.floor(playerFaction.treasury)}
                  </div>
                </div>

                <div className="hidden sm:block">
                  <div className="text-[10px] font-condensed tracking-wider text-[#9c9684]">
                    OIL
                  </div>
                  <div className="font-mono-tabular text-sm font-semibold text-[#ffb86b]">
                    {Math.floor(playerFaction.resources.oil)}
                  </div>
                </div>

                <div className="hidden sm:block">
                  <div className="text-[10px] font-condensed tracking-wider text-[#9c9684]">
                    MINERALS
                  </div>
                  <div className="font-mono-tabular text-sm font-semibold text-[#7df9ff]">
                    {Math.floor(playerFaction.resources.minerals)}
                  </div>
                </div>

                <div className="hidden md:block">
                  <div className="text-[10px] font-condensed tracking-wider text-[#9c9684]">
                    AGRI
                  </div>
                  <div className="font-mono-tabular text-sm font-semibold text-[#39ff9e]">
                    {Math.floor(playerFaction.resources.agriculture)}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] font-condensed tracking-wider text-[#9c9684]">
                    LAND
                  </div>
                  <div className="font-mono-tabular text-sm font-semibold text-[#5fd39f]">
                    {ownedIds.length}/{TOTAL_AFRICA_COUNT}
                  </div>
                </div>

                <div className="hidden lg:block">
                  <div className="text-[10px] font-condensed tracking-wider text-[#9c9684]">
                    ARMY
                  </div>
                  <div className="font-mono-tabular text-sm font-semibold text-[#efe8d8]">
                    {totalTroops}
                  </div>
                </div>
              </div>

              {/* Top-Right Utility Controls (Speed, Zoom, Mute, Pause) */}
              <div className="pointer-events-auto fixed right-3 top-3 sm:right-4 sm:top-4 flex items-center gap-1.5">
                <div className="war-panel rounded-md p-1 flex items-center gap-0.5">
                  {([1, 2, 4] as const).map((spd) => (
                    <button
                      key={spd}
                      onClick={() => {
                        camp.speed = spd;
                        forceHudRefresh();
                      }}
                      className={`px-2 py-1 text-xs font-mono-tabular font-semibold rounded transition-colors ${
                        camp.speed === spd
                          ? 'bg-[#d4a84f] text-[#141008]'
                          : 'text-[#bfb7a4] hover:text-[#efe8d8]'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>

                <div className="hidden sm:flex war-panel rounded-md p-1 items-center gap-0.5">
                  <button
                    onClick={() =>
                      setZoomSignal((z) => ({ id: z.id + 1, delta: 1.25 }))
                    }
                    aria-label="Zoom in"
                    className="p-1.5 rounded text-[#cfc7b4] hover:bg-white/10"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() =>
                      setZoomSignal((z) => ({ id: z.id + 1, delta: 0.8 }))
                    }
                    aria-label="Zoom out"
                    className="p-1.5 rounded text-[#cfc7b4] hover:bg-white/10"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setResetViewSignal((s) => s + 1)}
                    aria-label="Reset map view"
                    className="p-1.5 rounded text-[#cfc7b4] hover:bg-white/10"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                </div>

                {isSuperAdmin && (
                  <button
                    onClick={() => setAdminOpen(true)}
                    aria-label="Open management console"
                    title="Super Admin Management Console"
                    className="war-panel rounded-md px-2 py-2 text-[#ffd166] hover:bg-[#241a06] flex items-center gap-1 text-xs font-bold"
                  >
                    <Shield className="w-4 h-4" />
                  </button>
                )}

                <button
                  onClick={() => setFeedbackOpen(true)}
                  aria-label="Open feedback and ideas"
                  title="Feedback & Idea Share"
                  className="war-panel rounded-md px-2 py-2 text-[#ffd166] hover:bg-[#152230] flex items-center gap-1 text-xs font-bold"
                >
                  <Lightbulb className="w-4 h-4" />
                </button>

                <button
                  onClick={() => setArchiveOpen(true)}
                  aria-label="Open war archive"
                  title="War Damage Archive & Firebase Records"
                  className="war-panel rounded-md px-2.5 py-2 text-[#22f3ff] hover:bg-[#0d2438] flex items-center gap-1.5 text-xs font-bold"
                >
                  <Database className="w-4 h-4" />
                  <span className="hidden xl:inline">Archive</span>
                </button>

                <button
                  onClick={() => setMuted(warAudio.toggleMute())}
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  className="war-panel rounded-md p-2 text-[#efe8d8] hover:bg-[#1c2e3d]"
                >
                  {muted ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>

                <button
                  onClick={() => {
                    prePauseScreenRef.current = 'playing';
                    setScreen('paused');
                  }}
                  aria-label="Pause campaign"
                  className="war-panel rounded-md p-2 text-[#efe8d8] hover:bg-[#1c2e3d]"
                >
                  <Pause className="w-4 h-4" />
                </button>
              </div>

              {/* Right-Side Country Inspector */}
              {selectedCountryId && (
                <div className="fixed right-3 top-[68px] sm:right-4 sm:top-[74px] pointer-events-none flex items-start">
                  <CountryInspector
                    mode="playing"
                    campaign={camp}
                    selectedId={selectedCountryId}
                    difficulty={difficulty}
                    selectedWeapon={selectedWeapon}
                    onSelectWeapon={(w) => {
                      warAudio.playSelect();
                      setSelectedWeapon(w);
                    }}
                    onChangeDifficulty={setDifficulty}
                    onSelectNation={(id) => setSelectedCountryId(id)}
                    onStartCampaign={(id) => startCampaign(id, difficulty)}
                    onAttack={handleAttack}
                    onLongRangeOp={handleLongRangeOp}
                    onUpgrade={handleUpgrade}
                    onAirstrike={handleAirstrike}
                    onEnterBattle={handleEnterBattle}
                    onTradeResource={handleTradeResource}
                    onDiplomacy={handleDiplomacy}
                  />
                </div>
              )}

              {/* Bottom-Left Active Clashes & Compact Combat Feed */}
              <div className="pointer-events-none fixed left-3 bottom-3 sm:left-4 sm:bottom-4 flex flex-col gap-2 max-w-[330px]">
                {playerAssaults.length > 0 && (
                  <div className="pointer-events-auto war-panel rounded-md p-2.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-condensed tracking-[0.14em] uppercase text-[#f0c767]">
                      <Crosshair className="w-3.5 h-3.5" />
                      <span>Active Battles ({playerAssaults.length})</span>
                    </div>
                    {playerAssaults.slice(0, 3).map((a) => {
                      const tDef = COUNTRIES_BY_ID[a.toCountryId];
                      const isAtk = a.attackerFactionId === camp.playerFactionId;
                      return (
                        <div
                          key={a.id}
                          className="flex items-center justify-between gap-2 bg-black/35 rounded px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#efe8d8] truncate">
                              {isAtk ? 'Invading' : 'Defending'} {tDef?.shortName}
                            </div>
                            <div className="font-mono-tabular text-[11px] text-[#a69f8f]">
                              {Math.round(a.troops)} atk vs{' '}
                              {Math.round(camp.countries[a.toCountryId]?.troops ?? 0)} def
                            </div>
                          </div>
                          <button
                            onClick={() => handleEnterBattle(a)}
                            className="war-btn-danger rounded px-2.5 py-1 text-[11px] font-bold uppercase whitespace-nowrap shrink-0 flex items-center gap-1"
                          >
                            <Play className="w-3 h-3" />
                            <span>Fight</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {camp.logs.length > 0 && (
                  <div className="hidden sm:block war-panel-soft rounded-md px-3 py-2 space-y-0.5 max-h-[108px] overflow-hidden">
                    {camp.logs.slice(0, 4).map((entry) => (
                      <div
                        key={entry.id}
                        className={`text-[11px] truncate ${
                          entry.tone === 'capture'
                            ? 'text-[#f3d184] font-semibold'
                            : entry.tone === 'enemy'
                            ? 'text-[#f28779]'
                            : entry.tone === 'ally'
                            ? 'text-[#84d9b2]'
                            : 'text-[#9c9684]'
                        }`}
                      >
                        {entry.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Quiet hover tooltip when cursor floats over another country */}
              {hoveredCountryId && hoveredCountryId !== selectedCountryId && (
                <div className="hidden md:block pointer-events-none fixed left-1/2 bottom-4 -translate-x-1/2 war-panel-soft rounded px-3.5 py-1.5 text-xs">
                  <span className="font-semibold text-[#f3ecd9]">
                    {COUNTRIES_BY_ID[hoveredCountryId]?.name}
                  </span>
                  <span className="mx-2 text-[#7e7768]">·</span>
                  <span className="font-mono-tabular text-[#d4b46c]">
                    {Math.round(camp.countries[hoveredCountryId]?.troops ?? 0)} troops
                  </span>
                  <span className="mx-2 text-[#7e7768]">·</span>
                  <span className="text-[#a69f8f]">
                    {camp.countries[hoveredCountryId]?.ownerId === camp.playerFactionId
                      ? 'Allied'
                      : camp.factions[camp.countries[hoveredCountryId]?.ownerId ?? '']?.name}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* PAUSE MODAL */}
          {screen === 'paused' && (
            <PauseModal
              onResume={() => setScreen(prePauseScreenRef.current)}
              onRestart={() =>
                startCampaign(
                  campaignRef.current?.playerFactionId ?? previewNationId,
                  difficulty
                )
              }
              onTitle={() => {
                setActiveArena(null);
                setScreen('title');
              }}
            />
          )}

          {/* VICTORY / DEFEAT MODAL */}
          {screen === 'gameover' && endSnapshot && (
            <GameOverModal
              snapshot={endSnapshot}
              onPlayAgain={() =>
                startCampaign(endSnapshot.playerNationId, difficulty)
              }
              onSelectNation={() => {
                setEndSnapshot(null);
                setScreen('selecting');
              }}
              onOpenArchive={() => setArchiveOpen(true)}
            />
          )}
        </>
      )}

      {/* WAR DAMAGE ARCHIVE & FIREBASE RECORDS MODAL */}
      {archiveOpen && (
        <WarArchiveModal
          campaign={campaignRef.current}
          onClose={() => setArchiveOpen(false)}
        />
      )}

      {/* AUTH & COMMANDER PROFILE MODAL */}
      {authOpen && (
        <AuthProfileModal
          onClose={() => setAuthOpen(false)}
          onOpenAdmin={() => setAdminOpen(true)}
        />
      )}

      {/* FEEDBACK & IDEA SHARE MODAL */}
      {feedbackOpen && (
        <FeedbackModal
          onClose={() => setFeedbackOpen(false)}
          onOpenAuth={() => {
            setFeedbackOpen(false);
            setAuthOpen(true);
          }}
        />
      )}

      {/* SUPER ADMIN MANAGEMENT CONSOLE */}
      {adminOpen && (
        <ManagementModal onClose={() => setAdminOpen(false)} />
      )}
    </div>
  );
}
