/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Maximize2,
  Pause,
  Play,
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
  SaveRecord,
  TacticalArenaState,
} from './game/types';
import { AfricaMapCanvas, type MapBurstRequest } from './components/AfricaMapCanvas';
import { CountryInspector } from './components/CountryInspector';
import { FlagBadge } from './components/FlagBadge';
import { GameOverModal, PauseModal } from './components/Modals';
import { TacticalBattleView } from './components/TacticalBattleCanvas';
import { TitleScreen } from './components/TitleScreen';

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
  const [, setUiTick] = useState(0);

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
    },
    [difficulty, save]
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

  const handleAirstrike = useCallback(
    (targetCountryId: string) => {
      const camp = campaignRef.current;
      if (!camp) return;
      if (triggerMapAirstrike(camp, targetCountryId)) {
        warAudio.playJetPass();
        warAudio.playExplosion(true);
        pushBurst(targetCountryId, '#ff6a33', true, 'AIRSTRIKE');
        forceHudRefresh();
      }
    },
    [forceHudRefresh, pushBurst]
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
      }
      setActiveArena(null);
      setScreen('playing');
      forceHudRefresh();
    },
    [forceHudRefresh, pushBurst]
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
      {/* TITLE SCREEN */}
      {screen === 'title' && (
        <TitleScreen
          bestScore={save.bestScore}
          wins={save.wins}
          onStartSelect={() => {
            warAudio.playSelect();
            setScreen('selecting');
          }}
          onQuickSkirmish={() => startCampaign(previewNationId, difficulty)}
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

                <button
                  onClick={() => setScreen('title')}
                  className="pointer-events-auto war-btn-ghost rounded px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  Back to Title
                </button>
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
                  <FlagBadge flag={playerDef.flag} name={playerDef.name} size="md" />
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
                    TREASURY
                  </div>
                  <div className="font-mono-tabular text-sm font-semibold text-[#f0c767]">
                    ${Math.floor(playerFaction.treasury)}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] font-condensed tracking-wider text-[#9c9684]">
                    TERRITORY
                  </div>
                  <div className="font-mono-tabular text-sm font-semibold text-[#5fd39f]">
                    {ownedIds.length}/{TOTAL_AFRICA_COUNT}
                  </div>
                </div>

                <div className="hidden md:block">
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
                    onUpgrade={handleUpgrade}
                    onAirstrike={handleAirstrike}
                    onEnterBattle={handleEnterBattle}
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
            />
          )}
        </>
      )}
    </div>
  );
}
