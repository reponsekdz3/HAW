import { useEffect, useRef, useState } from 'react';
import {
  AIRSTRIKE_CP_COST,
  ARENA_H,
  ARENA_W,
  callOrbitalEmpStrike,
  callTacticalAirstrike,
  deployPlayerTacticalUnit,
  EMP_CP_COST,
  RALLY_CP_COST,
  setTacticalStance,
  stepTacticalArena,
  switchHeroWeapon,
  triggerTacticalRally,
  UNIT_COSTS,
} from '../game/simulation';
import { COUNTRIES_BY_ID } from '../game/africaData';
import { warAudio } from '../game/audio';
import { preloadBattleSprites, type SpriteBank } from '../game/spriteLoader';
import {
  BIOME_IMAGES,
  WEAPON_LOADOUTS,
  type HeroInputState,
  type PlayerWeaponId,
  type TacticalArenaState,
  type TacticalStance,
  type TacticalUnitKind,
} from '../game/types';
import {
  createArmorTextures,
  drawEmpBeam,
  drawNeonShieldDome,
  drawRadarScope,
  drawRealMLRS,
  drawRealSoldierSquad,
  drawRealTank,
  drawStructure,
  drawTerrainProp,
  stampTerrainScar,
  type ArmorTextures,
} from './battleTextures';
import { FlagBadge } from './FlagBadge';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'fire' | 'smoke' | 'ring' | 'spark' | 'dust';
  drag: number;
}

interface TacticalBattleViewProps {
  arena: TacticalArenaState;
  playerFactionColor: string;
  enemyFactionColor: string;
  onSelectWeapon: (weapon: PlayerWeaponId) => void;
  onBattleResolved: (arena: TacticalArenaState) => void;
  onRetreat: () => void;
}

const POOL_SIZE = 520;

export function TacticalBattleView({
  arena,
  playerFactionColor,
  enemyFactionColor,
  onSelectWeapon,
  onBattleResolved,
  onRetreat,
}: TacticalBattleViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const terrainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const texturesRef = useRef<ArmorTextures | null>(null);
  const spritesRef = useRef<SpriteBank>(preloadBattleSprites((b) => { spritesRef.current = b; }));
  const arenaRef = useRef<TacticalArenaState>(arena);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const resolvedRef = useRef(false);

  const heroInputRef = useRef<HeroInputState>({
    up: false,
    down: false,
    left: false,
    right: false,
    fire: false,
    fireMg: false,
    special: false,
    smokeOrBoost: false,
    countermeasure: false,
    aimX: ARENA_W * 0.72,
    aimY: ARENA_H * 0.5,
  });

  const [hud, setHud] = useState({
    cp: arena.commandPoints,
    maxCp: arena.maxCommandPoints,
    playerBaseHp: arena.playerBaseHp,
    playerBaseMaxHp: arena.playerBaseMaxHp,
    enemyBaseHp: arena.enemyBaseHp,
    enemyBaseMaxHp: arena.enemyBaseMaxHp,
    heroHp: arena.hero.hp,
    heroMaxHp: arena.hero.maxHp,
    heroWeapon: arena.hero.weapon,
    heroSpecialCd: arena.hero.specialCooldown,
    heroSpecialMaxCd: arena.hero.specialMaxCooldown,
    heroSmokeCd: arena.hero.smokeCooldown,
    heroShieldCd: arena.hero.shieldCooldown,
    heroShieldTimer: arena.hero.shieldTimer,
    heroFlareTimer: arena.hero.flareTimer,
    heroOverdrive: arena.hero.overdriveTimer,
    heroBoost: arena.hero.boostTimer,
    heroRespawn: arena.hero.respawnTimer,
    heroFireMode: arena.hero.activeFireMode,
    stance: arena.stance,
    incomingAlert: arena.incomingAlertTimer,
    playerKills: 0,
    enemyKills: 0,
    airstrikeCd: arena.airstrikeCooldown,
    empCd: arena.empCooldown,
    rallyCd: arena.rallyCooldown,
    rallyTimer: 0,
    status: arena.status,
  });

  const particlesRef = useRef<Particle[]>(
    Array.from({ length: POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 3,
      color: '#ffaa44',
      kind: 'fire',
      drag: 0.94,
    }))
  );

  const playerDef =
    COUNTRIES_BY_ID[
      arena.playerRole === 'attacker' ? arena.attackerFactionId : arena.defenderFactionId
    ] ?? COUNTRIES_BY_ID[arena.fromCountryId];
  const enemyDef =
    COUNTRIES_BY_ID[
      arena.playerRole === 'attacker' ? arena.defenderFactionId : arena.attackerFactionId
    ] ?? COUNTRIES_BY_ID[arena.toCountryId];
  const theaterDef = COUNTRIES_BY_ID[arena.toCountryId];

  const handleDeploy = (kind: TacticalUnitKind) => {
    const laneY = 200 + Math.random() * 320;
    if (deployPlayerTacticalUnit(arenaRef.current, kind, laneY)) {
      warAudio.playSelect();
    }
  };

  const handleWeaponSwitch = (weapon: PlayerWeaponId) => {
    switchHeroWeapon(arenaRef.current, weapon);
    onSelectWeapon(weapon);
    warAudio.playSelect();
  };

  const handleAirstrike = () => {
    const inp = heroInputRef.current;
    if (callTacticalAirstrike(arenaRef.current, inp.aimX, inp.aimY)) {
      warAudio.playJetPass();
    }
  };

  const handleEmpStrike = () => {
    const inp = heroInputRef.current;
    if (callOrbitalEmpStrike(arenaRef.current, inp.aimX, inp.aimY)) {
      warAudio.playEmpBeam();
    }
  };

  const handleRally = () => {
    if (triggerTacticalRally(arenaRef.current)) {
      warAudio.playWarHorn();
    }
  };

  const handleStance = (stance: TacticalStance) => {
    setTacticalStance(arenaRef.current, stance);
    warAudio.playSelect();
  };

  const handleToggleFireMode = () => {
    const h = arenaRef.current.hero;
    h.activeFireMode = h.activeFireMode === 'primary' ? 'mg' : 'primary';
    warAudio.playSelect();
  };

  useEffect(() => {
    const tc = document.createElement('canvas');
    tc.width = ARENA_W;
    tc.height = ARENA_H;
    const tCtx = tc.getContext('2d');
    if (tCtx) {
      tCtx.fillStyle =
        arena.biome === 'sahara' ? '#6d5738' : arena.biome === 'jungle' ? '#243c2c' : '#4a4e33';
      tCtx.fillRect(0, 0, ARENA_W, ARENA_H);
    }
    terrainCanvasRef.current = tc;

    const img = new Image();
    img.src = BIOME_IMAGES[arena.biome];
    img.onload = () => {
      bgImgRef.current = img;
      const g = terrainCanvasRef.current?.getContext('2d');
      if (g) {
        g.drawImage(img, 0, 0, ARENA_W, ARENA_H);
        g.fillStyle = 'rgba(10, 14, 16, 0.18)';
        g.fillRect(0, 0, ARENA_W, ARENA_H);
      }
    };
  }, [arena.biome]);

  useEffect(() => {
    const clearHeld = () => {
      heroInputRef.current.up = false;
      heroInputRef.current.down = false;
      heroInputRef.current.left = false;
      heroInputRef.current.right = false;
      heroInputRef.current.fire = false;
      heroInputRef.current.fireMg = false;
      heroInputRef.current.special = false;
      heroInputRef.current.smokeOrBoost = false;
      heroInputRef.current.countermeasure = false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      const k = e.key.toLowerCase();
      const isMovementKey = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k);
      if (e.repeat && !isMovementKey) return;
      if (k === 'w' || e.key === 'ArrowUp') heroInputRef.current.up = true;
      else if (k === 's' || e.key === 'ArrowDown') heroInputRef.current.down = true;
      else if (k === 'a' || e.key === 'ArrowLeft') heroInputRef.current.left = true;
      else if (k === 'd' || e.key === 'ArrowRight') heroInputRef.current.right = true;
      else if (e.key === ' ') {
        e.preventDefault();
        heroInputRef.current.fire = true;
      } else if (k === 'f') {
        heroInputRef.current.fireMg = true;
      } else if (e.key === 'Shift') {
        heroInputRef.current.smokeOrBoost = true;
      } else if (k === 'v') {
        heroInputRef.current.countermeasure = true;
      } else if (k === 'g') {
        handleEmpStrike();
      } else if (k === 'e') {
        heroInputRef.current.special = true;
      } else if (k === 'z') {
        handleStance('push');
      } else if (k === 'x') {
        handleStance('hold');
      } else if (k === 'c') {
        handleStance('flank');
      } else if (k === 'tab') {
        e.preventDefault();
        handleToggleFireMode();
      } else if (k === 'q') {
        const order: PlayerWeaponId[] = ['jet', 'tank', 'mlrs'];
        const cur = arenaRef.current.hero.weapon;
        const next = order[(order.indexOf(cur) + 1) % order.length];
        handleWeaponSwitch(next);
      } else if (e.key === '1') handleDeploy('infantry');
      else if (e.key === '2') handleDeploy('tank');
      else if (e.key === '3') handleDeploy('artillery');
      else if (e.key === '4') handleAirstrike();
      else if (e.key === '5') handleRally();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') heroInputRef.current.up = false;
      else if (k === 's' || e.key === 'ArrowDown') heroInputRef.current.down = false;
      else if (k === 'a' || e.key === 'ArrowLeft') heroInputRef.current.left = false;
      else if (k === 'd' || e.key === 'ArrowRight') heroInputRef.current.right = false;
      else if (e.key === ' ') heroInputRef.current.fire = false;
      else if (k === 'f') heroInputRef.current.fireMg = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeld);
    document.addEventListener('visibilitychange', clearHeld);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeld);
      document.removeEventListener('visibilitychange', clearHeld);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const allocParticle = (p: Omit<Particle, 'active' | 'life'>) => {
      const pool = particlesRef.current;
      for (let i = 0; i < pool.length; i++) {
        if (!pool[i].active) {
          pool[i] = { ...p, active: true, life: 0 };
          return;
        }
      }
    };

    const spawnDust = (x: number, y: number, angle = 0) => {
      const backX = x - Math.cos(angle) * 14 + (Math.random() - 0.5) * 14;
      const backY = y - Math.sin(angle) * 14 + (Math.random() - 0.5) * 14;
      allocParticle({
        x: backX,
        y: backY,
        vx: -Math.cos(angle) * 16 + (Math.random() - 0.5) * 18,
        vy: -Math.sin(angle) * 16 - 6,
        maxLife: 0.45 + Math.random() * 0.35,
        size: 7 + Math.random() * 7,
        color: '#b89f72',
        kind: 'dust',
        drag: 0.94,
      });
    };

    const spawnMuzzleCone = (x: number, y: number, angle: number, heavy: boolean) => {
      // Bright directional flash ring
      allocParticle({
        x,
        y,
        vx: 0,
        vy: 0,
        maxLife: 0.16,
        size: heavy ? 28 : 14,
        color: '#fff2be',
        kind: 'ring',
        drag: 1,
      });
      const sparks = heavy ? 14 : 5;
      for (let i = 0; i < sparks; i++) {
        const spread = (Math.random() - 0.5) * 0.65;
        const spd = (heavy ? 180 : 90) + Math.random() * (heavy ? 240 : 120);
        allocParticle({
          x,
          y,
          vx: Math.cos(angle + spread) * spd,
          vy: Math.sin(angle + spread) * spd,
          maxLife: 0.14 + Math.random() * 0.14,
          size: heavy ? 4.5 + Math.random() * 3.5 : 2.5,
          color: i % 2 === 0 ? '#fff6d4' : '#ff9830',
          kind: 'fire',
          drag: 0.85,
        });
      }
      // Smoke puff rolling out of muzzle
      for (let i = 0; i < (heavy ? 5 : 2); i++) {
        allocParticle({
          x: x + Math.cos(angle) * 6,
          y: y + Math.sin(angle) * 6,
          vx: Math.cos(angle + (Math.random() - 0.5) * 0.8) * (40 + Math.random() * 55),
          vy: Math.sin(angle + (Math.random() - 0.5) * 0.8) * (40 + Math.random() * 55) - 10,
          maxLife: 0.45 + Math.random() * 0.4,
          size: heavy ? 11 + Math.random() * 8 : 6,
          color: '#3a342c',
          kind: 'smoke',
          drag: 0.92,
        });
      }
    };

    const spawnMegaExplosion = (x: number, y: number, heavy: boolean, mega: boolean, radius = 48) => {
      // 0. Blinding white-hot thermal core flash
      allocParticle({
        x,
        y,
        vx: 0,
        vy: 0,
        maxLife: mega ? 0.24 : heavy ? 0.16 : 0.1,
        size: mega ? radius * 0.95 : heavy ? radius * 0.65 : radius * 0.42,
        color: '#ffffff',
        kind: 'fire',
        drag: 1,
      });

      // 1. Expanding Wilson vapor dome + supersonic white-gold & orange shockwave rings
      allocParticle({
        x,
        y,
        vx: 0,
        vy: 0,
        maxLife: mega ? 0.72 : heavy ? 0.46 : 0.26,
        size: mega ? radius * 1.55 : heavy ? radius * 1.18 : radius * 0.78,
        color: '#fff6de',
        kind: 'ring',
        drag: 1,
      });
      if (heavy || mega) {
        allocParticle({
          x,
          y,
          vx: 0,
          vy: 0,
          maxLife: mega ? 0.94 : 0.62,
          size: mega ? radius * 2.05 : radius * 1.52,
          color: mega ? '#ff6a22' : '#ffa13d',
          kind: 'ring',
          drag: 1,
        });
        allocParticle({
          x,
          y,
          vx: 0,
          vy: 0,
          maxLife: mega ? 1.12 : 0.7,
          size: mega ? radius * 2.45 : radius * 1.75,
          color: '#7df9ff',
          kind: 'ring',
          drag: 1,
        });
      }

      // 2. Blazing additive fireball tongues
      const fireCount = mega ? 48 : heavy ? 22 : 9;
      for (let i = 0; i < fireCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (mega ? 32 : 18) + Math.random() * (mega ? 210 : heavy ? 115 : 50);
        allocParticle({
          x: x + (Math.random() - 0.5) * 16,
          y: y + (Math.random() - 0.5) * 16,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          maxLife: (mega ? 0.62 : 0.32) + Math.random() * (mega ? 0.38 : 0.24),
          size: (mega ? 25 : heavy ? 13 : 7) + Math.random() * (mega ? 22 : 9),
          color:
            i % 4 === 0 ? '#ffffff' : i % 4 === 1 ? '#ffe685' : i % 4 === 2 ? '#ff8b1f' : '#d92814',
          kind: 'fire',
          drag: 0.89,
        });
      }

      // 3. Flying incandescent shrapnel sparks & glowing embers
      const sparkCount = mega ? 42 : heavy ? 20 : 8;
      for (let i = 0; i < sparkCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (mega ? 180 : 105) + Math.random() * (mega ? 380 : 210);
        allocParticle({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          maxLife: 0.38 + Math.random() * 0.48,
          size: mega ? 4.4 : 2.9,
          color: i % 3 === 0 ? '#ffffff' : '#ffcf6b',
          kind: 'spark',
          drag: 0.91,
        });
      }

      // 4. Flying dark earth & concrete debris clods
      const clodCount = mega ? 18 : heavy ? 8 : 3;
      for (let i = 0; i < clodCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (mega ? 75 : 42) + Math.random() * (mega ? 160 : 95);
        allocParticle({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 26,
          maxLife: 0.55 + Math.random() * 0.35,
          size: (mega ? 6 : 4) + Math.random() * 4,
          color: i % 2 === 0 ? '#3b2b1d' : '#574331',
          kind: 'dust',
          drag: 0.92,
        });
      }

      // 5. Rising lingering charcoal mushroom smoke plumes
      const smokeCount = mega ? 32 : heavy ? 15 : 5;
      for (let i = 0; i < smokeCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 12 + Math.random() * (mega ? 82 : 42);
        allocParticle({
          x: x + (Math.random() - 0.5) * (mega ? 32 : 14),
          y: y + (Math.random() - 0.5) * (mega ? 32 : 14),
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - (mega ? 34 : 22),
          maxLife: (mega ? 1.85 : 1.0) + Math.random() * 0.75,
          size: (mega ? 30 : heavy ? 16 : 9) + Math.random() * (mega ? 22 : 12),
          color: i % 3 === 0 ? '#12100e' : i % 3 === 1 ? '#29221d' : '#40342b',
          kind: 'smoke',
          drag: 0.96,
        });
      }
    };

    const updateAim = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      heroInputRef.current.aimX = ((clientX - rect.left) / rect.width) * ARENA_W;
      heroInputRef.current.aimY = ((clientY - rect.top) / rect.height) * ARENA_H;
    };

    const onPointerMove = (e: PointerEvent) => {
      updateAim(e.clientX, e.clientY);
    };
    const onPointerDown = (e: PointerEvent) => {
      updateAim(e.clientX, e.clientY);
      if (e.button === 2) {
        heroInputRef.current.fireMg = true;
      } else if (e.button === 0) {
        // Click inside bottom-right radar circle to call tactical aim point smoothly
        const rect = canvas.getBoundingClientRect();
        const lx = ((e.clientX - rect.left) / rect.width) * ARENA_W;
        const ly = ((e.clientY - rect.top) / rect.height) * ARENA_H;
        const rcx = ARENA_W - 88;
        const rcy = ARENA_H - 94;
        const rRad = 66;
        if (Math.hypot(lx - rcx, ly - rcy) <= rRad) {
          const wx = (((lx - rcx) / (rRad * 1.72)) + 0.5) * ARENA_W;
          const wy = (((ly - rcy) / (rRad * 1.24)) + 0.5) * ARENA_H;
          heroInputRef.current.aimX = Math.max(80, Math.min(ARENA_W - 80, wx));
          heroInputRef.current.aimY = Math.max(80, Math.min(ARENA_H - 80, wy));
          return;
        }
        heroInputRef.current.fire = true;
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.button === 2) heroInputRef.current.fireMg = false;
      else heroInputRef.current.fire = false;
    };
    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointerup', onPointerUp);

    if (!texturesRef.current) {
      texturesRef.current = createArmorTextures(ctx, arenaRef.current.biome);
    }

    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const a = arenaRef.current;

      const events = stepTacticalArena(a, dt, heroInputRef.current);
      // Clear single-shot triggers after simulation tick consumes them
      heroInputRef.current.special = false;
      heroInputRef.current.smokeOrBoost = false;
      heroInputRef.current.countermeasure = false;

      // Burn permanent ground destruction scars straight into cached offscreen terrain canvas
      const tCtx = terrainCanvasRef.current?.getContext('2d');
      if (tCtx && a.pendingScars.length > 0) {
        while (a.pendingScars.length > 0) {
          const scar = a.pendingScars.shift();
          if (scar) stampTerrainScar(tCtx, scar);
        }
      }

      for (const ev of events) {
        if (ev.type === 'gunfire') {
          if (Math.random() < 0.35) warAudio.playGunfire();
        } else if (ev.type === 'mg') {
          warAudio.playMachineGun();
          spawnMuzzleCone(ev.x, ev.y, ev.angle ?? 0, false);
        } else if (ev.type === 'brass') {
          // Ejecting hot brass shell casing spark
          const ang = (ev.angle ?? 0) + (Math.random() - 0.5) * 0.6;
          allocParticle({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(ang) * (55 + Math.random() * 45),
            vy: Math.sin(ang) * (55 + Math.random() * 45) - 20,
            maxLife: 0.36,
            size: 2.3,
            color: '#f2ca5c',
            kind: 'spark',
            drag: 0.92,
          });
        } else if (ev.type === 'autocannon') {
          warAudio.playAutocannon();
        } else if (ev.type === 'rocket') {
          warAudio.playRocketSalvo();
        } else if (ev.type === 'missile') {
          warAudio.playMissileLaunch();
        } else if (ev.type === 'smoke') {
          warAudio.playSmokeHiss();
        } else if (ev.type === 'shield') {
          warAudio.playShieldDeflect();
          allocParticle({ x: ev.x, y: ev.y, vx: 0, vy: 0, maxLife: 0.35, size: 68, color: '#22f3ff', kind: 'ring', drag: 1 });
        } else if (ev.type === 'flare') {
          warAudio.playFlarePop();
          for (let f = 0; f < 10; f++) {
            const fang = (f / 10) * Math.PI * 2;
            allocParticle({
              x: ev.x, y: ev.y,
              vx: Math.cos(fang) * (130 + Math.random() * 80),
              vy: Math.sin(fang) * (130 + Math.random() * 80),
              maxLife: 0.85, size: 5.5, color: '#fff2a8', kind: 'fire', drag: 0.94,
            });
          }
        } else if (ev.type === 'deflect') {
          warAudio.playShieldDeflect();
          allocParticle({ x: ev.x, y: ev.y, vx: 0, vy: 0, maxLife: 0.25, size: 32, color: '#7df9ff', kind: 'ring', drag: 1 });
        } else if (ev.type === 'radar_lock') {
          warAudio.playRadarPing();
        } else if (ev.type === 'incoming') {
          warAudio.playIncomingWarning();
        } else if (ev.type === 'cannon') {
          warAudio.playTankCannon();
        } else if (ev.type === 'muzzle') {
          spawnMuzzleCone(ev.x, ev.y, ev.angle ?? 0, Boolean(ev.heavy));
        } else if (ev.type === 'dust') {
          spawnDust(ev.x, ev.y, ev.angle ?? 0);
        } else if (ev.type === 'jet') {
          warAudio.playJetPass();
        } else if (ev.type === 'explosion') {
          spawnMegaExplosion(ev.x, ev.y, Boolean(ev.heavy), Boolean(ev.mega), ev.radius ?? 42);
          if (ev.mega) warAudio.playExplosion(true, true);
          else if (ev.heavy) warAudio.playExplosion(true, false);
        } else if (ev.type === 'structure_ko') {
          spawnMegaExplosion(ev.x, ev.y, true, Boolean(ev.mega), ev.radius ?? 95);
          warAudio.playExplosion(true, Boolean(ev.mega));
        } else if (ev.type === 'ko') {
          spawnMegaExplosion(ev.x, ev.y, Boolean(ev.heavy), false, ev.heavy ? 64 : 24);
        } else if (ev.type === 'victory') {
          spawnMegaExplosion(ev.x, ev.y, true, true, 150);
          warAudio.playVictory();
        } else if (ev.type === 'defeat') {
          spawnMegaExplosion(ev.x, ev.y, true, true, 130);
          warAudio.playDefeat();
        }
      }

      // Emit trailing rocket / missile smoke plumes continuously
      for (const p of a.projectiles) {
        if (p.kind === 'rocket' || p.kind === 'missile' || p.kind === 'cruise') {
          allocParticle({
            x: p.x + (Math.random() - 0.5) * 3,
            y: p.y + (Math.random() - 0.5) * 3,
            vx: (Math.random() - 0.5) * 14,
            vy: (Math.random() - 0.5) * 14,
            maxLife: p.kind === 'cruise' ? 0.65 : 0.36,
            size: p.kind === 'cruise' ? 12 : 6,
            color: p.kind === 'cruise' ? '#ff9f43' : '#e6dfd1',
            kind: p.kind === 'cruise' ? 'fire' : 'smoke',
            drag: 0.94,
          });
        }
      }

      if (a.status !== 'active' && a.finishTimer >= 1.5 && !resolvedRef.current) {
        resolvedRef.current = true;
        onBattleResolved(a);
        return;
      }

      // Update pooled particles
      const pool = particlesRef.current;
      for (let i = 0; i < pool.length; i++) {
        const pt = pool[i];
        if (!pt.active) continue;
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          pt.active = false;
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= pt.drag;
        pt.vy *= pt.drag;
      }

      // Throttled HUD updates
      hudTimer += dt;
      if (hudTimer >= 0.08 || a.status !== 'active') {
        hudTimer = 0;
        setHud({
          cp: a.commandPoints,
          maxCp: a.maxCommandPoints,
          playerBaseHp: a.playerBaseHp,
          playerBaseMaxHp: a.playerBaseMaxHp,
          enemyBaseHp: a.enemyBaseHp,
          enemyBaseMaxHp: a.enemyBaseMaxHp,
          heroHp: a.hero.hp,
          heroMaxHp: a.hero.maxHp,
          heroWeapon: a.hero.weapon,
          heroSpecialCd: a.hero.specialCooldown,
          heroSpecialMaxCd: a.hero.specialMaxCooldown,
          heroSmokeCd: a.hero.smokeCooldown,
          heroShieldCd: a.hero.shieldCooldown,
          heroShieldTimer: a.hero.shieldTimer,
          heroFlareTimer: a.hero.flareTimer,
          heroOverdrive: a.hero.overdriveTimer,
          heroBoost: a.hero.boostTimer,
          heroRespawn: a.hero.respawnTimer,
          heroFireMode: a.hero.activeFireMode,
          stance: a.stance,
          incomingAlert: a.incomingAlertTimer,
          playerKills: a.playerKills,
          enemyKills: a.enemyKills,
          airstrikeCd: a.airstrikeCooldown,
          empCd: a.empCooldown,
          rallyCd: a.rallyCooldown,
          rallyTimer: a.rallyTimer,
          status: a.status,
        });
      }

      // Draw frame in 1280x720 scaled space
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = canvas.clientWidth || window.innerWidth;
      const ch = canvas.clientHeight || window.innerHeight;
      if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
        canvas.width = Math.max(1, Math.floor(cw * dpr));
        canvas.height = Math.max(1, Math.floor(ch * dpr));
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const scaleX = cw / ARENA_W;
      const scaleY = ch / ARENA_H;
      const shakePower = a.shake * a.shake * 22;
      const ox = (Math.random() - 0.5) * shakePower;
      const oy = (Math.random() - 0.5) * shakePower;

      ctx.save();
      ctx.scale(scaleX, scaleY);
      ctx.translate(ox, oy);

      // 1. Cached Photorealistic Terrain WITH PERMANENT LAND DESTRUCTION SCARS
      if (terrainCanvasRef.current) {
        ctx.drawImage(terrainCanvasRef.current, -24, -24, ARENA_W + 48, ARENA_H + 48);
      } else if (bgImgRef.current) {
        ctx.drawImage(bgImgRef.current, -24, -24, ARENA_W + 48, ARENA_H + 48);
      } else {
        ctx.fillStyle =
          a.biome === 'sahara' ? '#6d5738' : a.biome === 'jungle' ? '#243c2c' : '#4a4e33';
        ctx.fillRect(0, 0, ARENA_W, ARENA_H);
      }

      // Tactical grid & front line
      ctx.strokeStyle = 'rgba(244, 224, 178, 0.06)';
      ctx.lineWidth = 1;
      for (let x = 220; x < ARENA_W; x += 210) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, ARENA_H);
        ctx.stroke();
      }
      ctx.save();
      ctx.setLineDash([10, 10]);
      ctx.strokeStyle = 'rgba(242, 198, 104, 0.22)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ARENA_W / 2, 70);
      ctx.lineTo(ARENA_W / 2, ARENA_H - 95);
      ctx.stroke();
      ctx.restore();

      // 2. Destructible terrain props (trees & boulders before blasting!)
      for (const pr of a.props) {
        drawTerrainProp(ctx, pr, a.biome);
      }

      // 3. Fresh glowing molten craters cooling into permanent ash
      for (const c of a.craters) {
        if (c.heat > 0.04) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const eg = ctx.createRadialGradient(c.x, c.y, 1, c.x, c.y, c.radius * 0.7);
          eg.addColorStop(0, `rgba(255, 162, 40, ${c.heat * 0.85})`);
          eg.addColorStop(1, 'rgba(255, 65, 10, 0)');
          ctx.fillStyle = eg;
          ctx.beginPath();
          ctx.arc(c.x, c.y, c.radius * 0.7, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 4. Destructible Military Structures (Bunkers, Radar Towers, Fuel Depots!)
      for (const s of a.structures) {
        drawStructure(ctx, s, s.side === 'player' ? playerFactionColor : enemyFactionColor, now);
        if (s.destroyed && Math.random() < 0.14) {
          allocParticle({
            x: s.x + (Math.random() - 0.5) * 14,
            y: s.y - 4,
            vx: (Math.random() - 0.5) * 18,
            vy: -22 - Math.random() * 24,
            maxLife: 1.0,
            size: 10 + Math.random() * 8,
            color: s.kind === 'fuel' ? '#1c1816' : '#3a342e',
            kind: 'smoke',
            drag: 0.96,
          });
        }
      }

      // 4b. Main Command Bases
      drawCommandBase(ctx, 92, ARENA_H / 2, playerFactionColor, a.playerBaseHp / a.playerBaseMaxHp, 'HQ', false);
      drawCommandBase(ctx, ARENA_W - 92, ARENA_H / 2, enemyFactionColor, a.enemyBaseHp / a.enemyBaseMaxHp, 'CMD', true);

      // 5. Dust & Ground Smoke layer
      for (let i = 0; i < pool.length; i++) {
        const pt = pool[i];
        if (!pt.active || (pt.kind !== 'dust' && pt.kind !== 'smoke')) continue;
        const frac = pt.life / pt.maxLife;
        ctx.globalAlpha = Math.max(0, (1 - frac) * (pt.kind === 'dust' ? 0.34 : 0.62));
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (0.7 + frac * 1.15), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // 6. AI Ground Units (Real textured Tanks, Artillery, & 3-Soldier Fireteams!)
      const tex = texturesRef.current;
      for (const u of a.units) {
        const baseColor = u.side === 'player' ? playerFactionColor : enemyFactionColor;
        const camo = u.side === 'player' ? tex?.friendlyCamo ?? null : tex?.enemyCamo ?? null;
        const dyingAlpha = u.koTimer > 0 ? Math.max(0, u.koTimer / 0.45) : 1;
        ctx.save();
        ctx.translate(u.x, u.y);
        ctx.globalAlpha = dyingAlpha;

        const flash = u.hitFlash > 0.15;
        if (u.kind === 'infantry') {
          ctx.rotate(u.heading);
          drawRealSoldierSquad(ctx, u, baseColor);
        } else if (u.kind === 'tank') {
          drawRealTank(
            ctx,
            u.heading,
            u.heading,
            baseColor,
            camo,
            u.recoil,
            u.muzzleFlash ?? 0,
            flash,
            false,
            0.25,
            u.stridePhase ?? 0,
            0.96,
            false,
            u.side,
            spritesRef.current
          );
        } else {
          ctx.rotate(u.heading);
          drawDetailedArtillery(ctx, baseColor, flash, u.recoil, u.muzzleFlash ?? 0, 1.0);
        }
        ctx.restore();

        // EMP Stun electric neon arcs crackling over stunned units
        if (u.koTimer === 0 && (u.empTimer ?? 0) > 0) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = '#7df9ff';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          for (let k = 0; k < 3; k++) {
            const ang = now * 0.01 + k * 2.1;
            ctx.moveTo(u.x + Math.cos(ang) * 8, u.y + Math.sin(ang) * 8);
            ctx.lineTo(u.x + Math.cos(ang + 0.5) * 19, u.y + Math.sin(ang + 0.5) * 19);
          }
          ctx.stroke();
          ctx.restore();
        }

        // Suppression indicator & HP bar
        if (u.koTimer === 0 && (u.suppression ?? 0) > 0.3 && (u.empTimer ?? 0) <= 0) {
          ctx.font = '700 10px "Barlow Condensed", sans-serif';
          ctx.fillStyle = '#ffe57a';
          ctx.textAlign = 'center';
          ctx.fillText('PINNED', u.x, u.y - u.radius - 18);
        }
        if (u.koTimer === 0 && u.hp < u.maxHp) {
          const bw = u.radius * 1.9;
          ctx.fillStyle = 'rgba(0,0,0,0.75)';
          ctx.fillRect(u.x - bw / 2, u.y - u.radius - 11, bw, 4);
          ctx.fillStyle = u.side === 'player' ? '#39ff9e' : '#ff3b5c';
          ctx.fillRect(u.x - bw / 2, u.y - u.radius - 11, bw * Math.max(0, u.hp / u.maxHp), 4);
        }
      }

      // 7. PLAYER GROUND HERO VEHICLE (Ultra-detailed sprite Tank or neon MLRS Storm)
      const h = a.hero;
      if (h.respawnTimer <= 0 && h.weapon !== 'jet') {
        ctx.save();
        ctx.translate(h.x, h.y);
        if (h.weapon === 'tank') {
          drawRealTank(
            ctx,
            h.heading,
            h.turretAngle,
            playerFactionColor,
            tex?.friendlyCamo ?? null,
            h.recoil,
            h.muzzleFlash,
            h.hitFlash > 0.15,
            h.overdriveTimer > 0,
            h.antennaSwing,
            h.trackAccum,
            1.18,
            true,
            'player',
            spritesRef.current
          );
        } else {
          drawRealMLRS(
            ctx,
            h.heading,
            h.turretAngle,
            playerFactionColor,
            tex?.friendlyCamo ?? null,
            h.muzzleFlash,
            h.hitFlash > 0.15,
            1.14
          );
        }
        ctx.restore();

        // Active Trophy Neon Energy Shield Dome [V]
        if (h.shieldTimer > 0) {
          drawNeonShieldDome(ctx, h.x, h.y, 58, now, h.shieldTimer / 2.6);
        }

        // Compact hero HP bar
        const bw = 60;
        ctx.fillStyle = 'rgba(0,0,0,0.82)';
        ctx.fillRect(h.x - bw / 2, h.y - 45, bw, 5);
        ctx.fillStyle = h.shieldTimer > 0 ? '#22f3ff' : h.overdriveTimer > 0 ? '#ffe57a' : '#39ff9e';
        ctx.fillRect(h.x - bw / 2, h.y - 45, bw * Math.max(0, h.hp / h.maxHp), 5);
      }

      // 7b. Tactical Smoke Screen Clouds
      for (const sm of a.smokeClouds) {
        const lifePct = sm.life / sm.maxLife;
        const alpha = lifePct < 0.15 ? lifePct / 0.15 : Math.max(0, 1 - (lifePct - 0.15) / 0.85);
        const rad = sm.radius * (0.7 + Math.min(1, lifePct * 2) * 0.45);
        const sg = ctx.createRadialGradient(sm.x, sm.y, 12, sm.x, sm.y, rad);
        sg.addColorStop(0, `rgba(222, 224, 218, ${alpha * 0.78})`);
        sg.addColorStop(0.65, `rgba(182, 186, 178, ${alpha * 0.48})`);
        sg.addColorStop(1, 'rgba(155, 160, 152, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(sm.x, sm.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      // 8. Projectiles (tracers, AP shells, rockets, Hellfire missiles, Cruise Missile, Bombs)
      for (const p of a.projectiles) {
        if (p.kind === 'bullet') {
          const dx = p.targetX - p.startX;
          const dy = p.targetY - p.startY;
          const len = Math.max(1, Math.hypot(dx, dy));
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = p.side === 'player' ? '#fff0a3' : '#ff7b52';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - (dx / len) * 20, p.y - (dy / len) * 20);
          ctx.stroke();
          ctx.restore();
        } else if (p.kind === 'shell') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle ?? 0);
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = '#ffe58f';
          ctx.beginPath();
          ctx.ellipse(0, 0, 9, 3.6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,140,40,0.65)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-18, 0);
          ctx.lineTo(0, 0);
          ctx.stroke();
          ctx.restore();
        } else if (p.kind === 'rocket' || p.kind === 'missile' || p.kind === 'cruise') {
          // Ground laser target ring
          ctx.strokeStyle =
            p.kind === 'cruise'
              ? 'rgba(255, 86, 48, 0.85)'
              : 'rgba(244, 196, 86, 0.52)';
          ctx.lineWidth = p.kind === 'cruise' ? 2.6 : 1.5;
          ctx.beginPath();
          ctx.arc(p.targetX, p.targetY, p.splash * (0.45 + p.progress * 0.45), 0, Math.PI * 2);
          ctx.stroke();

          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle ?? 0);
          const sc = p.kind === 'cruise' ? 1.8 : p.kind === 'missile' ? 1.2 : 1.0;
          // Exhaust flame
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = '#ff9922';
          ctx.beginPath();
          ctx.ellipse(-10 * sc, 0, 9 * sc, 3.4 * sc, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
          // Rocket body
          ctx.fillStyle = p.kind === 'cruise' ? '#d94832' : '#efe8d8';
          ctx.fillRect(-6 * sc, -2.5 * sc, 14 * sc, 5 * sc);
          ctx.fillStyle = '#20262c';
          ctx.fillRect(6 * sc, -2 * sc, 4 * sc, 4 * sc);
          ctx.restore();
        } else if (p.kind === 'artillery') {
          ctx.strokeStyle = p.side === 'player' ? 'rgba(244, 198, 92, 0.52)' : 'rgba(240, 82, 68, 0.62)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(p.targetX, p.targetY, p.splash * (0.4 + p.progress * 0.5), 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#fff0b8';
          ctx.beginPath();
          ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'bomb') {
          const dx = p.targetX - p.startX;
          const dy = p.targetY - p.startY;
          const ang = Math.atan2(dy, dx);
          // Ground blast ring closing onto impact point
          ctx.strokeStyle = `rgba(255, 118, 56, ${0.42 + p.progress * 0.42})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(p.targetX, p.targetY, 40 * (1 - p.progress * 0.48), 0, Math.PI * 2);
          ctx.stroke();
          // Ground shadow underneath bomb
          ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
          ctx.beginPath();
          ctx.ellipse(p.x + 8, p.y + 12, 7 * (1 - p.progress * 0.3), 3 * (1 - p.progress * 0.3), ang, 0, Math.PI * 2);
          ctx.fill();
          // Finned ordnance body with warm seeker glow
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(ang);
          const bs = 1.05 - p.progress * 0.22;
          ctx.scale(bs, bs);
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(255, 160, 60, 0.65)';
          ctx.beginPath();
          ctx.ellipse(-9, 0, 6, 2.6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = '#2a333c';
          ctx.beginPath();
          ctx.ellipse(0, 0, 9, 3.6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ff9a3c';
          ctx.lineWidth = 1.1;
          ctx.stroke();
          // Tail fins
          ctx.fillStyle = '#d94832';
          ctx.fillRect(-10, -4.5, 4, 9);
          ctx.restore();
        }
      }

      // 9. Additive Fireballs, Sparks & Supersonic Shockwave Rings
      for (let i = 0; i < pool.length; i++) {
        const pt = pool[i];
        if (!pt.active || pt.kind === 'dust' || pt.kind === 'smoke') continue;
        const frac = pt.life / pt.maxLife;
        const alpha = Math.max(0, 1 - frac);
        if (pt.kind === 'ring') {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size * (0.22 + frac * 1.18), 0, Math.PI * 2);
          ctx.strokeStyle = pt.color;
          ctx.globalAlpha = alpha * 0.92;
          ctx.lineWidth = 4.2 * (1 - frac);
          ctx.stroke();
          ctx.globalAlpha = 1;
        } else {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = alpha;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size * (pt.kind === 'fire' ? 1.1 - frac * 0.45 : 1 - frac * 0.5), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 10. AI Fighter Jets streaking overhead
      for (const jet of a.jets) {
        drawFighterJet(ctx, jet.x, jet.y, jet.vx > 0 ? 0 : Math.PI, 0, jet.side === 'player' ? playerFactionColor : enemyFactionColor, now, false, jet.side, spritesRef.current);
      }

      // 10b. Active Orbital EMP Ion Beams + Chain Lightning!
      for (const beam of a.empBeams) {
        drawEmpBeam(ctx, beam, now);
      }

      // 11. PLAYER-PILOTED 6TH-GEN STEALTH STRIKE JET
      if (h.respawnTimer <= 0 && h.weapon === 'jet') {
        // Streaming IR Magnesium Countermeasure Flares when [V] active
        if (h.flareTimer > 0 && Math.random() < 0.7) {
          const backAng = h.heading + Math.PI + (Math.random() - 0.5) * 1.1;
          allocParticle({
            x: h.x + Math.cos(backAng) * 18,
            y: h.y + Math.sin(backAng) * 18,
            vx: Math.cos(backAng) * (110 + Math.random() * 60),
            vy: Math.sin(backAng) * (110 + Math.random() * 60),
            maxLife: 0.72,
            size: 5,
            color: '#fff6b8',
            kind: 'fire',
            drag: 0.93,
          });
        }
        drawFighterJet(ctx, h.x, h.y, h.heading, h.bank, playerFactionColor, now, true, 'player', spritesRef.current);
      }

      // 12. Diamond Missile Lock-On HUD Bracket + Live Laser Target Designator Beam
      if (h.lockedTargetId !== null) {
        let lx = ARENA_W - 92;
        let ly = ARENA_H / 2;
        let found = h.lockedTargetKind === 'base';
        if (h.lockedTargetKind === 'unit') {
          const tu = a.units.find((u) => u.id === h.lockedTargetId && u.koTimer === 0);
          if (tu) { lx = tu.x; ly = tu.y; found = true; }
        } else if (h.lockedTargetKind === 'structure') {
          const ts = a.structures.find((s) => s.id === h.lockedTargetId && !s.destroyed);
          if (ts) { lx = ts.x; ly = ts.y; found = true; }
        }
        if (found) {
          // Subtle glowing laser targeting beam from hero weapon to locked target
          if (h.respawnTimer <= 0) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = 'rgba(255, 65, 95, 0.36)';
            ctx.lineWidth = 1.6;
            ctx.setLineDash([6, 6]);
            ctx.beginPath();
            ctx.moveTo(h.x, h.y);
            ctx.lineTo(lx, ly);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
          }

          ctx.save();
          ctx.translate(lx, ly);
          ctx.strokeStyle = '#ff3b5c';
          ctx.lineWidth = 2.2;
          ctx.rotate(Math.PI / 4);
          ctx.strokeRect(-18, -18, 36, 36);
          ctx.rotate(-Math.PI / 4);
          ctx.font = '700 10px "Barlow Condensed", sans-serif';
          ctx.fillStyle = '#ff7b90';
          ctx.textAlign = 'center';
          ctx.fillText('LOCK', 0, -29);
          ctx.restore();
        }
      }

      // 12b. Floating Tactical Callouts (EMP STUN, DEFLECTED, ARMOR KO, STREAK)
      ctx.textAlign = 'center';
      ctx.font = '700 13px "Barlow Condensed", sans-serif';
      for (const co of a.callouts) {
        const ca = Math.max(0, 1 - co.life / co.maxLife);
        ctx.save();
        ctx.globalAlpha = ca;
        ctx.strokeStyle = 'rgba(4, 10, 16, 0.92)';
        ctx.lineWidth = 3.2;
        ctx.strokeText(co.text, co.x, co.y);
        ctx.fillStyle = co.color;
        ctx.fillText(co.text, co.x, co.y);
        ctx.restore();
      }

      // 12c. Ambient drifting savanna battle embers / cyan energy motes
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 18; i++) {
        const ex = ((i * 89 + now * (0.015 + (i % 3) * 0.006)) % ARENA_W);
        const ey = ((i * 53 + Math.sin(now * 0.001 + i) * 32) % ARENA_H + ARENA_H) % ARENA_H;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(34, 243, 255, 0.25)' : 'rgba(255, 195, 95, 0.28)';
        ctx.beginPath();
        ctx.arc(ex, ey, i % 4 === 0 ? 2 : 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 13. Neon Tactical Reticle Crosshair at live mouse aim coordinates
      const aimX = heroInputRef.current.aimX;
      const aimY = heroInputRef.current.aimY;
      ctx.save();
      ctx.translate(aimX, aimY);
      ctx.strokeStyle =
        h.activeFireMode === 'mg'
          ? 'rgba(57, 255, 158, 0.94)'
          : h.specialCooldown <= 0
          ? 'rgba(34, 243, 255, 0.94)'
          : 'rgba(255, 209, 102, 0.72)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, h.activeFireMode === 'mg' ? 10 : 14, 0, Math.PI * 2);
      ctx.moveTo(-22, 0); ctx.lineTo(-9, 0);
      ctx.moveTo(9, 0); ctx.lineTo(22, 0);
      ctx.moveTo(0, -22); ctx.lineTo(0, -9);
      ctx.moveTo(0, 9); ctx.lineTo(0, 22);
      ctx.stroke();
      ctx.restore();

      // 14. Brief Cinema Explosion White-Cyan/Gold Screen Bloom Flash
      if (a.flash > 0.02) {
        ctx.fillStyle = `rgba(210, 245, 255, ${a.flash * 0.36})`;
        ctx.fillRect(-30, -30, ARENA_W + 60, ARENA_H + 60);
      }

      // 15. Circular Neon Military PPI Radar Scope (bottom-right)
      drawRadarScope(ctx, a, ARENA_W - 88, ARENA_H - 94, 66, now);

      ctx.restore();

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [playerFactionColor, enemyFactionColor, onBattleResolved]);

  const playerHpPct = Math.max(0, Math.min(100, (hud.playerBaseHp / hud.playerBaseMaxHp) * 100));
  const enemyHpPct = Math.max(0, Math.min(100, (hud.enemyBaseHp / hud.enemyBaseMaxHp) * 100));
  const heroHpPct = Math.max(0, Math.min(100, (hud.heroHp / hud.heroMaxHp) * 100));
  const activeLoadout =
    WEAPON_LOADOUTS.find((w) => w.id === hud.heroWeapon) ?? WEAPON_LOADOUTS[0];

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b131a]">
      <canvas
        ref={canvasRef}
        data-testid="tactical-battle-canvas"
        className="block w-full h-full cursor-crosshair"
        aria-label={`Tactical battle in ${theaterDef?.name ?? 'Africa'}`}
      />

      {/* Touch movement pad: hold a direction to move; release to stop. */}
      <div
        className="pointer-events-auto fixed left-3 bottom-24 z-20 grid grid-cols-3 grid-rows-3 gap-1 md:hidden select-none"
        aria-label="Touch movement controls"
      >
        {[
          { key: 'up', label: '↑', col: '2', row: '1' },
          { key: 'left', label: '←', col: '1', row: '2' },
          { key: 'down', label: '↓', col: '2', row: '3' },
          { key: 'right', label: '→', col: '3', row: '2' },
        ].map((control) => (
          <button
            key={control.key}
            type="button"
            aria-label={`Move ${control.key}`}
            className="h-12 w-12 rounded-lg border border-[#7df9ff]/45 bg-[#061522]/85 text-xl font-bold text-[#d8faff] shadow-lg active:bg-[#167b82]/80"
            style={{ gridColumn: control.col, gridRow: control.row, touchAction: 'none' }}
            onPointerDown={(event) => {
              event.preventDefault();
              heroInputRef.current[control.key as 'up' | 'down' | 'left' | 'right'] = true;
            }}
            onPointerUp={() => {
              heroInputRef.current[control.key as 'up' | 'down' | 'left' | 'right'] = false;
            }}
            onPointerCancel={() => {
              heroInputRef.current[control.key as 'up' | 'down' | 'left' | 'right'] = false;
            }}
            onPointerLeave={() => {
              heroInputRef.current[control.key as 'up' | 'down' | 'left' | 'right'] = false;
            }}
          >
            {control.label}
          </button>
        ))}
      </div>

      {/* Top Battlefield Bar */}
      <div className="pointer-events-none fixed inset-x-0 top-0 p-3 sm:p-4 flex items-start justify-between gap-3">
        {/* Player Side */}
        <div className="war-panel rounded-md px-3.5 py-2 min-w-[190px] sm:min-w-[230px]">
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="flex items-center gap-2 min-w-0">
              {playerDef && <FlagBadge flag={playerDef.flag} name={playerDef.name} code={playerDef.id} size="sm" />}
              <span className="font-condensed font-bold tracking-wide text-sm text-[#efe8d8] truncate">
                {playerDef?.shortName}
              </span>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-[#5fd39f]">
              {Math.round(hud.playerBaseHp)} HP
            </span>
          </div>
          <div className="w-full h-2 bg-black/60 rounded-sm overflow-hidden">
            <div
              className="h-full bg-[#3ea37e] transition-[width] duration-150"
              style={{ width: `${playerHpPct}%` }}
            />
          </div>
        </div>

        {/* Center Theater & Instant Vehicle Switcher */}
        <div className="pointer-events-auto hidden md:flex flex-col items-center gap-1.5">
          <div className="war-panel-soft rounded-md px-4 py-1 flex items-center gap-2.5 text-[11px]">
            <span className="font-display tracking-[0.16em] text-[#e7bf6c]">
              {theaterDef?.name?.toUpperCase()}
            </span>
            {arena.theaterCoords && (
              <>
                <span className="text-[#787264]">·</span>
                <span className="font-mono-tabular text-[#8fc7e8]">
                  {arena.theaterCoords}
                </span>
              </>
            )}
            {arena.assaultBearing && (
              <>
                <span className="text-[#787264]">·</span>
                <span className="font-condensed tracking-wider text-[#d4cbb5]">
                  {arena.assaultBearing}
                </span>
              </>
            )}
            <span className="text-[#787264]">·</span>
            <span className="font-mono-tabular text-[#cfc7b4]">{hud.playerKills} KO</span>
            <span className="text-[#787264]">·</span>
            <span className="font-mono-tabular text-[#e7bf6c]">
              {activeLoadout.name} {hud.heroRespawn > 0 ? `(Respawn ${hud.heroRespawn.toFixed(1)}s)` : `${Math.round(heroHpPct)}%`}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="war-panel rounded-md p-1 flex items-center gap-1">
              {WEAPON_LOADOUTS.map((w) => (
                <button
                  key={w.id}
                  onClick={() => handleWeaponSwitch(w.id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold whitespace-nowrap transition-colors ${
                    hud.heroWeapon === w.id
                      ? 'bg-[#d4a84f] text-[#141008]'
                      : 'text-[#bfb7a4] hover:text-[#efe8d8]'
                  }`}
                >
                  {w.id === 'jet' ? 'Fighter Jet' : w.id === 'tank' ? 'Battle Tank' : 'Rocket MLRS'}
                </button>
              ))}
            </div>

            <div className="war-panel rounded-md p-1 flex items-center gap-0.5">
              {(['push', 'hold', 'flank'] as TacticalStance[]).map((st) => (
                <button
                  key={st}
                  onClick={() => handleStance(st)}
                  className={`px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider whitespace-nowrap transition-colors ${
                    hud.stance === st
                      ? 'bg-[#3ea37e] text-[#091410]'
                      : 'text-[#a69f8f] hover:text-[#efe8d8]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {hud.incomingAlert > 0 && (
            <div className="px-3 py-0.5 rounded bg-[#a9261b]/90 border border-[#ff7b61] text-[11px] font-bold tracking-[0.18em] text-[#fff2d6] uppercase animate-pulse">
              Incoming Air Strike
            </div>
          )}
        </div>

        {/* Enemy Side */}
        <div className="war-panel rounded-md px-3.5 py-2 min-w-[190px] sm:min-w-[230px]">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="font-mono-tabular text-xs font-semibold text-[#f2786a]">
              {Math.round(hud.enemyBaseHp)} HP
            </span>
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-condensed font-bold tracking-wide text-sm text-[#efe8d8] truncate">
                {enemyDef?.shortName}
              </span>
              {enemyDef && <FlagBadge flag={enemyDef.flag} name={enemyDef.name} code={enemyDef.id} size="sm" />}
            </div>
          </div>
          <div className="w-full h-2 bg-black/60 rounded-sm overflow-hidden">
            <div
              className="h-full bg-[#d94a3d] ml-auto transition-[width] duration-150"
              style={{ width: `${enemyHpPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Victory / Defeat Banner */}
      {hud.status !== 'active' && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
          <div className="war-panel px-10 py-6 rounded-md text-center">
            <div className="font-display text-4xl font-bold tracking-wider text-[#f3ce77]">
              {hud.status === 'victory' ? 'SECTOR SECURED' : 'LINE BREACHED'}
            </div>
            <div className="mt-2 text-sm text-[#cfc7b4]">
              {hud.status === 'victory'
                ? `${theaterDef?.name} falls to your forces. Returning to map...`
                : `Forces withdrawing from ${theaterDef?.name}...`}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Unified HAW Neon Command Deck */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 p-3 flex flex-col items-center gap-1.5">
        <div className="text-[11px] font-mono-tabular text-[#b9e8ff] bg-[#040c16]/78 border border-[#22f3ff]/20 px-3 py-0.5 rounded whitespace-nowrap mr-0 lg:mr-[148px]">
          WASD Move · LMB/Space Fire · F .50 MG · E {activeLoadout.specialLabel} · Shift {hud.heroWeapon === 'jet' ? 'Boost' : 'Smoke'} · V {hud.heroWeapon === 'jet' ? 'Flares' : 'Shield'} · G EMP · Q Vehicle
        </div>

        <div className="pointer-events-auto war-panel rounded-md px-2.5 py-2 flex flex-wrap items-center justify-center gap-1.5 mr-0 lg:mr-[148px]">
          <div className="pr-2.5 border-r border-[#22f3ff]/20 min-w-[60px]">
            <div className="text-[10px] tracking-[0.14em] text-[#7df9ff] font-condensed">
              CMD
            </div>
            <div className="font-mono-tabular text-lg font-semibold text-[#ffe08a] leading-tight">
              {Math.floor(hud.cp)}
            </div>
          </div>

          <button
            onClick={handleToggleFireMode}
            className={`rounded px-2 py-1.5 text-left whitespace-nowrap shrink-0 border transition-colors ${
              hud.heroFireMode === 'mg'
                ? 'bg-[#39ff9e]/20 border-[#39ff9e] text-[#b8ffd9]'
                : 'war-btn-ghost border-[#22f3ff]/20'
            }`}
          >
            <div className="flex items-center justify-between gap-1.5 text-xs font-semibold">
              <span>{hud.heroFireMode === 'mg' ? '.50 MG' : 'Primary'}</span>
              <span className="font-mono-tabular text-[#7df9ff]">[F]</span>
            </div>
            <div className="font-mono-tabular text-[10px] text-[#8ea9bf]">Tab/RMB</div>
          </button>

          <button
            onClick={() => {
              heroInputRef.current.countermeasure = true;
            }}
            disabled={hud.heroShieldCd > 0 || hud.status !== 'active'}
            className={`rounded px-2 py-1.5 text-left whitespace-nowrap shrink-0 border transition-colors ${
              hud.heroShieldTimer > 0 || hud.heroFlareTimer > 0
                ? 'bg-[#22f3ff]/25 border-[#22f3ff] text-[#d8fbff] shadow-[0_0_12px_rgba(34,243,255,0.45)]'
                : 'war-btn-emp'
            }`}
          >
            <div className="flex items-center justify-between gap-1.5 text-xs font-bold">
              <span>{hud.heroWeapon === 'jet' ? 'Flares' : 'Shield'}</span>
              <span className="font-mono-tabular">[V]</span>
            </div>
            <div className="font-mono-tabular text-[10px] opacity-90">
              {hud.heroShieldCd > 0 ? `${hud.heroShieldCd.toFixed(1)}s` : 'Ready'}
            </div>
          </button>

          <button
            onClick={() => {
              heroInputRef.current.smokeOrBoost = true;
            }}
            disabled={hud.heroSmokeCd > 0 || hud.status !== 'active'}
            className="war-btn-ghost rounded px-2 py-1.5 text-left whitespace-nowrap shrink-0"
          >
            <div className="flex items-center justify-between gap-1.5 text-xs font-semibold">
              <span>{hud.heroWeapon === 'jet' ? 'Boost' : 'Smoke'}</span>
              <span className="font-mono-tabular text-[#7df9ff]">[Shift]</span>
            </div>
            <div className="font-mono-tabular text-[10px] text-[#8ea9bf]">
              {hud.heroSmokeCd > 0 ? `${hud.heroSmokeCd.toFixed(1)}s` : 'Ready'}
            </div>
          </button>

          <button
            onClick={() => {
              heroInputRef.current.special = true;
            }}
            disabled={hud.heroSpecialCd > 0 || hud.status !== 'active'}
            className="war-btn-danger rounded px-2.5 py-1.5 text-left min-w-[104px] whitespace-nowrap shrink-0"
          >
            <div className="flex items-center justify-between gap-1.5 text-xs font-bold">
              <span>
                {hud.heroWeapon === 'jet'
                  ? 'Bomb Run'
                  : hud.heroWeapon === 'tank'
                    ? 'Overdrive'
                    : 'Cruise'}
              </span>
              <span className="font-mono-tabular">[E]</span>
            </div>
            <div className="font-mono-tabular text-[10px] opacity-90">
              {hud.heroSpecialCd > 0 ? `${hud.heroSpecialCd.toFixed(1)}s` : 'Ready'}
            </div>
          </button>

          <button
            onClick={handleEmpStrike}
            disabled={hud.cp < EMP_CP_COST || hud.empCd > 0 || hud.status !== 'active'}
            className="war-btn-emp rounded px-2 py-1.5 text-left whitespace-nowrap shrink-0"
          >
            <div className="flex items-center justify-between gap-1.5 text-xs font-bold">
              <span>EMP Beam</span>
              <span className="font-mono-tabular">[G]</span>
            </div>
            <div className="font-mono-tabular text-[10px] opacity-90">
              {hud.empCd > 0 ? `${hud.empCd.toFixed(1)}s` : `${EMP_CP_COST} CP`}
            </div>
          </button>

          <button
            onClick={() => handleDeploy('infantry')}
            disabled={hud.cp < UNIT_COSTS.infantry || hud.status !== 'active'}
            className="war-btn-ghost rounded px-2 py-1.5 text-left whitespace-nowrap shrink-0"
          >
            <div className="flex items-center justify-between gap-1.5 text-xs font-semibold">
              <span>Squad</span>
              <span className="font-mono-tabular text-[#ffe08a]">[1]</span>
            </div>
            <div className="font-mono-tabular text-[10px] text-[#8ea9bf]">{UNIT_COSTS.infantry} CP</div>
          </button>

          <button
            onClick={() => handleDeploy('tank')}
            disabled={hud.cp < UNIT_COSTS.tank || hud.status !== 'active'}
            className="war-btn-ghost rounded px-2 py-1.5 text-left whitespace-nowrap shrink-0"
          >
            <div className="flex items-center justify-between gap-1.5 text-xs font-semibold">
              <span>Tank</span>
              <span className="font-mono-tabular text-[#ffe08a]">[2]</span>
            </div>
            <div className="font-mono-tabular text-[10px] text-[#8ea9bf]">{UNIT_COSTS.tank} CP</div>
          </button>

          <button
            onClick={() => handleDeploy('artillery')}
            disabled={hud.cp < UNIT_COSTS.artillery || hud.status !== 'active'}
            className="war-btn-ghost rounded px-2 py-1.5 text-left whitespace-nowrap shrink-0"
          >
            <div className="flex items-center justify-between gap-1.5 text-xs font-semibold">
              <span>Arty</span>
              <span className="font-mono-tabular text-[#ffe08a]">[3]</span>
            </div>
            <div className="font-mono-tabular text-[10px] text-[#8ea9bf]">{UNIT_COSTS.artillery} CP</div>
          </button>

          <button
            onClick={handleAirstrike}
            disabled={hud.cp < AIRSTRIKE_CP_COST || hud.airstrikeCd > 0 || hud.status !== 'active'}
            className="war-btn-primary rounded px-2 py-1.5 text-left whitespace-nowrap shrink-0"
          >
            <div className="flex items-center justify-between gap-1.5 text-xs font-bold">
              <span>Jet</span>
              <span className="font-mono-tabular">[4]</span>
            </div>
            <div className="font-mono-tabular text-[10px] opacity-85">
              {hud.airstrikeCd > 0 ? `${hud.airstrikeCd.toFixed(1)}s` : `${AIRSTRIKE_CP_COST} CP`}
            </div>
          </button>

          <button
            onClick={handleRally}
            disabled={hud.cp < RALLY_CP_COST || hud.rallyCd > 0 || hud.status !== 'active'}
            className="war-btn-ghost rounded px-2 py-1.5 text-left whitespace-nowrap shrink-0"
          >
            <div className="flex items-center justify-between gap-1.5 text-xs font-semibold">
              <span>Rally</span>
              <span className="font-mono-tabular text-[#39ff9e]">[5]</span>
            </div>
            <div className="font-mono-tabular text-[10px] text-[#8ea9bf]">
              {hud.rallyCd > 0 ? `${hud.rallyCd.toFixed(1)}s` : `${RALLY_CP_COST} CP`}
            </div>
          </button>

          <button
            onClick={onRetreat}
            className="war-btn-ghost rounded px-2.5 py-1.5 text-xs font-semibold text-[#c4dce9] whitespace-nowrap shrink-0"
          >
            Map
          </button>
        </div>
      </div>

      {/* Mobile Touch Controls (shown only on small/touch viewports) */}
      <div className="md:hidden pointer-events-none fixed inset-x-3 bottom-[84px] flex items-end justify-between z-20">
        <div className="pointer-events-auto grid grid-cols-3 gap-1 w-[114px]">
          <div />
          <button
            aria-label="Move up"
            onPointerDown={() => { heroInputRef.current.up = true; }}
            onPointerUp={() => { heroInputRef.current.up = false; }}
            onPointerCancel={() => { heroInputRef.current.up = false; }}
            onPointerLeave={() => { heroInputRef.current.up = false; }}
            className="w-9 h-9 rounded bg-black/55 border border-[#22f3ff]/40 text-[#7df9ff] text-xs font-bold active:bg-[#22f3ff]/30"
          >
            ▲
          </button>
          <div />
          <button
            aria-label="Move left"
            onPointerDown={() => { heroInputRef.current.left = true; }}
            onPointerUp={() => { heroInputRef.current.left = false; }}
            onPointerCancel={() => { heroInputRef.current.left = false; }}
            onPointerLeave={() => { heroInputRef.current.left = false; }}
            className="w-9 h-9 rounded bg-black/55 border border-[#22f3ff]/40 text-[#7df9ff] text-xs font-bold active:bg-[#22f3ff]/30"
          >
            ◀
          </button>
          <button
            aria-label="Move down"
            onPointerDown={() => { heroInputRef.current.down = true; }}
            onPointerUp={() => { heroInputRef.current.down = false; }}
            onPointerCancel={() => { heroInputRef.current.down = false; }}
            onPointerLeave={() => { heroInputRef.current.down = false; }}
            className="w-9 h-9 rounded bg-black/55 border border-[#22f3ff]/40 text-[#7df9ff] text-xs font-bold active:bg-[#22f3ff]/30"
          >
            ▼
          </button>
          <button
            aria-label="Move right"
            onPointerDown={() => { heroInputRef.current.right = true; }}
            onPointerUp={() => { heroInputRef.current.right = false; }}
            onPointerCancel={() => { heroInputRef.current.right = false; }}
            onPointerLeave={() => { heroInputRef.current.right = false; }}
            className="w-9 h-9 rounded bg-black/55 border border-[#22f3ff]/40 text-[#7df9ff] text-xs font-bold active:bg-[#22f3ff]/30"
          >
            ▶
          </button>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            aria-label="Fire machine gun"
            onPointerDown={() => { heroInputRef.current.fireMg = true; }}
            onPointerUp={() => { heroInputRef.current.fireMg = false; }}
            onPointerCancel={() => { heroInputRef.current.fireMg = false; }}
            onPointerLeave={() => { heroInputRef.current.fireMg = false; }}
            className="w-11 h-11 rounded-full bg-black/60 border border-[#ffd166]/60 text-[#ffe08a] text-[10px] font-bold uppercase active:bg-[#ffd166]/30"
          >
            MG
          </button>
          <button
            aria-label="Activate shield or flares"
            onPointerDown={() => { heroInputRef.current.countermeasure = true; }}
            onPointerUp={() => { heroInputRef.current.countermeasure = false; }}
            onPointerCancel={() => { heroInputRef.current.countermeasure = false; }}
            className="w-11 h-11 rounded-full bg-black/60 border border-[#39ff9e]/60 text-[#7fffc1] text-[10px] font-bold uppercase active:bg-[#39ff9e]/30"
          >
            SHD
          </button>
          <button
            aria-label="Fire primary weapon"
            onPointerDown={() => { heroInputRef.current.fire = true; }}
            onPointerUp={() => { heroInputRef.current.fire = false; }}
            onPointerCancel={() => { heroInputRef.current.fire = false; }}
            onPointerLeave={() => { heroInputRef.current.fire = false; }}
            className="w-14 h-14 rounded-full bg-[#ff3b5c]/35 border-2 border-[#ff6b86] text-white text-[11px] font-bold uppercase active:bg-[#ff3b5c]/65"
          >
            FIRE
          </button>
        </div>
      </div>
    </div>
  );
}

function drawDetailedArtillery(
  ctx: CanvasRenderingContext2D,
  color: string,
  flash: boolean,
  recoil: number,
  muzzleFlash: number,
  scale: number
) {
  ctx.save();
  ctx.scale(scale, scale);
  const rec = -recoil * 6;
  ctx.fillStyle = '#182026';
  ctx.fillRect(-15, -13, 30, 26);
  ctx.fillStyle = flash ? '#fff4d6' : color;
  ctx.strokeStyle = '#22f3ff';
  ctx.lineWidth = 1.6;
  ctx.fillRect(-12, -9, 24, 18);
  ctx.strokeRect(-12, -9, 24, 18);
  ctx.fillStyle = '#141a20';
  ctx.fillRect(-2 + rec, -3.2, 30, 6.4);
  ctx.strokeRect(-2 + rec, -3.2, 30, 6.4);
  if (muzzleFlash > 0.3) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#ffcb6b';
    ctx.beginPath();
    ctx.arc(30 + rec, 0, 14 * muzzleFlash, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawFighterJet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  bank: number,
  color: string,
  now: number,
  isPlayerHero: boolean,
  side: 'player' | 'enemy' = 'player',
  sprites?: SpriteBank | null
) {
  const sc = isPlayerHero ? 1.24 : 1.0;
  ctx.save();

  // Dynamic altitude offset ground shadow
  ctx.save();
  ctx.translate(x + 30, y + 44);
  ctx.rotate(angle);
  ctx.scale(sc, sc * (1 - Math.abs(bank) * 0.28));
  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.lineTo(-18, -32);
  ctx.lineTo(-14, 0);
  ctx.lineTo(-18, 32);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(sc, sc * (1 - Math.abs(bank) * 0.22));

  // Electric cyan / crimson supersonic wingtip vortex contrails
  const trailColor = side === 'enemy' ? 'rgba(255, 70, 95, 0.58)' : 'rgba(34, 243, 255, 0.78)';
  const cg = ctx.createLinearGradient(-155, 0, -14, 0);
  cg.addColorStop(0, 'rgba(34,243,255,0)');
  cg.addColorStop(1, trailColor);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = cg;
  ctx.lineWidth = isPlayerHero ? 3.2 : 2.1;
  ctx.beginPath();
  ctx.moveTo(-155, -28);
  ctx.lineTo(-16, -28);
  ctx.moveTo(-155, 28);
  ctx.lineTo(-16, 28);
  ctx.stroke();

  // Twin Mach Shock Diamond Plasma Afterburners
  const flicker = 0.85 + Math.sin(now * 0.065) * 0.22;
  for (const ey of [-5.5, 5.5]) {
    const ag = ctx.createLinearGradient(-22, ey, -76 * flicker, ey);
    if (side === 'enemy') {
      ag.addColorStop(0, '#ffffff');
      ag.addColorStop(0.26, '#ff9d3b');
      ag.addColorStop(0.68, '#ff3b5c');
      ag.addColorStop(1, 'rgba(255, 40, 80, 0)');
    } else {
      ag.addColorStop(0, '#ffffff');
      ag.addColorStop(0.25, '#82f9ff');
      ag.addColorStop(0.62, '#1d82ff');
      ag.addColorStop(1, 'rgba(25, 110, 255, 0)');
    }
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.moveTo(-20, ey - 4.2);
    ctx.lineTo(-76 * flicker, ey);
    ctx.lineTo(-20, ey + 4.2);
    ctx.closePath();
    ctx.fill();

    // Bright Mach diamond nodes inside exhaust plume
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-32 * flicker, ey, 2.0, 0, Math.PI * 2);
    ctx.arc(-44 * flicker, ey, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // HIGH-RES SPRITE-BACKED 6TH-GEN STEALTH FIGHTER JET!
  if (sprites?.fighterJet?.ready) {
    const sp = sprites.fighterJet;
    const dw = 78;
    const dh = 78;
    if (side === 'enemy') {
      ctx.filter = 'hue-rotate(155deg) saturate(1.4)';
    }
    ctx.drawImage(sp.canvas, -sp.pivotX * dw, -sp.pivotY * dh, dw, dh);
    ctx.filter = 'none';
    ctx.restore();
    return;
  }

  // Fallback procedural stealth airframe
  const bodyGrad = ctx.createLinearGradient(0, -28, 0, 28);
  bodyGrad.addColorStop(0, '#3a4a5a');
  bodyGrad.addColorStop(0.5, '#687a8c');
  bodyGrad.addColorStop(1, '#26323e');
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = side === 'enemy' ? '#ff3b5c' : '#22f3ff';
  ctx.lineWidth = isPlayerHero ? 1.8 : 1.3;
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.lineTo(13, -6.5);
  ctx.lineTo(-1, -8.5);
  ctx.lineTo(-19, -29);
  ctx.lineTo(-24, -27);
  ctx.lineTo(-17, -9);
  ctx.lineTo(-29, -14);
  ctx.lineTo(-30, -9);
  ctx.lineTo(-23, -4);
  ctx.lineTo(-25, 0);
  ctx.lineTo(-23, 4);
  ctx.lineTo(-30, 9);
  ctx.lineTo(-29, 14);
  ctx.lineTo(-17, 9);
  ctx.lineTo(-24, 27);
  ctx.lineTo(-19, 29);
  ctx.lineTo(-1, 8.5);
  ctx.lineTo(13, 6.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.fillRect(-14, -22, 5, 10);
  ctx.fillRect(-14, 12, 5, 10);
  ctx.fillStyle = '#1b3d54';
  ctx.beginPath();
  ctx.ellipse(12, 0, 8, 3.0, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCommandBase(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  hpPct: number,
  label: string,
  isEnemy: boolean
) {
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = 'rgba(30, 24, 16, 0.55)';
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(196, 174, 128, 0.45)';
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, 54, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#2b3033';
  ctx.strokeStyle = '#0e1318';
  ctx.lineWidth = 3;
  ctx.fillRect(-34, -40, 68, 80);
  ctx.strokeRect(-34, -40, 68, 80);

  ctx.fillStyle = color;
  ctx.fillRect(-26, -30, 52, 60);
  ctx.strokeStyle = 'rgba(255, 240, 200, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-26, -30, 52, 60);

  ctx.font = '700 16px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8f2e4';
  ctx.fillText(label, 0, 0);

  ctx.strokeStyle = isEnemy
    ? '#eb5746'
    : hpPct > 0.35
    ? '#58c996'
    : '#f0624f';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 62, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, hpPct));
  ctx.stroke();

  ctx.restore();
}
