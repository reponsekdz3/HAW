import { useEffect, useRef } from 'react';
import {
  getAfricaMapGeometry,
  hitTestCountry,
  MAP_WORLD_H,
  MAP_WORLD_W,
  type AfricaMapGeometry,
} from '../game/mapGeometry';
import { getAttackableTargets } from '../game/simulation';
import type { CampaignState, GameScreen } from '../game/types';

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
  ring: boolean;
}

interface FloatingTag {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
}

export interface MapBurstRequest {
  id: number;
  countryId: string;
  color: string;
  label?: string;
  heavy?: boolean;
}

interface AfricaMapCanvasProps {
  mode: GameScreen | 'landing';
  campaignRef: React.MutableRefObject<CampaignState | null>;
  selectedCountryId: string | null;
  targetCountryId: string | null;
  playerPreviewId: string | null;
  hoveredCountryId: string | null;
  burstQueueRef: React.MutableRefObject<MapBurstRequest[]>;
  resetViewSignal: number;
  zoomSignal: { id: number; delta: number };
  onHoverCountry: (countryId: string | null) => void;
  onSelectCountry: (countryId: string | null) => void;
  onAttackTarget: (fromId: string, toId: string) => void;
}

const MAX_PARTICLES = 240;
const MAX_TAGS = 28;

function createTerrainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const off = document.createElement('canvas');
  off.width = 160;
  off.height = 160;
  const octx = off.getContext('2d');
  if (!octx) return null;

  // Fine cartographic topographic grain + diagonal relief lines
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 650; i++) {
    const x = rand() * 160;
    const y = rand() * 160;
    const bright = rand() > 0.5;
    octx.fillStyle = bright
      ? `rgba(255, 244, 214, ${0.03 + rand() * 0.04})`
      : `rgba(8, 12, 16, ${0.05 + rand() * 0.05})`;
    octx.fillRect(x, y, 2, 2);
  }
  octx.strokeStyle = 'rgba(255, 240, 200, 0.045)';
  octx.lineWidth = 0.7;
  for (let y = -160; y < 320; y += 22) {
    octx.beginPath();
    octx.moveTo(0, y);
    octx.bezierCurveTo(50, y - 8, 110, y + 10, 160, y - 3);
    octx.stroke();
  }
  return ctx.createPattern(off, 'repeat');
}

function createContinentalReliefCanvas(): HTMLCanvasElement {
  const rw = 420;
  const rh = 420;
  const c = document.createElement('canvas');
  c.width = rw;
  c.height = rh;
  const rctx = c.getContext('2d');
  if (!rctx) return c;
  const img = rctx.createImageData(rw, rh);
  // Real African relief peaks in normalized [0..1] map coordinates (Atlas, Ahaggar, Tibesti, Ethiopian Highlands, Kilimanjaro, Drakensberg, Cameroon, Namib)
  const ridges = [
    { x: 0.24, y: 0.14, rx: 0.14, ry: 0.06, amp: 0.9 }, // Atlas Mountains
    { x: 0.36, y: 0.27, rx: 0.08, ry: 0.07, amp: 0.6 }, // Ahaggar Massif
    { x: 0.52, y: 0.29, rx: 0.08, ry: 0.06, amp: 0.72 }, // Tibesti
    { x: 0.73, y: 0.42, rx: 0.09, ry: 0.08, amp: 1.0 }, // Ethiopian Highlands
    { x: 0.69, y: 0.58, rx: 0.07, ry: 0.12, amp: 0.92 }, // East African Rift & Kilimanjaro
    { x: 0.45, y: 0.48, rx: 0.05, ry: 0.06, amp: 0.7 }, // Mt Cameroon
    { x: 0.58, y: 0.85, rx: 0.08, ry: 0.07, amp: 0.85 }, // Drakensberg
    { x: 0.44, y: 0.78, rx: 0.07, ry: 0.09, amp: 0.55 }, // Namib / Bie Plateau
    { x: 0.84, y: 0.74, rx: 0.04, ry: 0.1, amp: 0.68 }, // Madagascar spine
  ];
  const elev = (x: number, y: number) => {
    const nx = x / rw;
    const ny = y / rh;
    let h =
      0.34 +
      0.08 * Math.sin(nx * 24 + Math.cos(ny * 20)) +
      0.05 * Math.cos(nx * 52 - ny * 44) +
      0.03 * Math.sin(nx * 96 + ny * 88);
    for (const r of ridges) {
      const dx = (nx - r.x) / r.rx;
      const dy = (ny - r.y) / r.ry;
      h += r.amp * 0.42 * Math.exp(-(dx * dx + dy * dy));
    }
    return h;
  };
  for (let y = 0; y < rh; y++) {
    for (let x = 0; x < rw; x++) {
      const e = elev(x, y);
      const ex = elev(x + 1, y);
      const ey = elev(x, y + 1);
      // NW solar hillshade
      const shade = Math.max(0.42, Math.min(1.45, 1.0 + (e - ex) * 18 + (e - ey) * 16));
      const idx = (y * rw + x) * 4;
      const lum = Math.max(0, Math.min(255, Math.round(shade * 145)));
      img.data[idx] = lum;
      img.data[idx + 1] = lum;
      img.data[idx + 2] = Math.min(255, Math.round(lum * 0.96));
      img.data[idx + 3] = e > 0.52 ? 128 : 88;
    }
  }
  rctx.putImageData(img, 0, 0);
  return c;
}

function parseColorRgb(color: string): [number, number, number] {
  if (color.startsWith('rgb')) {
    const nums = color.match(/\d+/g);
    if (nums && nums.length >= 3) {
      return [Number(nums[0]), Number(nums[1]), Number(nums[2])];
    }
  }
  const clean = color.replace('#', '');
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return [120, 120, 100];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function mixColor(baseColor: string, tintHex: string, ratio: number): string {
  const [r1, g1, b1] = parseColorRgb(baseColor);
  const [r2, g2, b2] = parseColorRgb(tintHex);
  const r = Math.round(r1 * (1 - ratio) + r2 * ratio);
  const g = Math.round(g1 * (1 - ratio) + g2 * ratio);
  const b = Math.round(b1 * (1 - ratio) + b2 * ratio);
  return `rgb(${r},${g},${b})`;
}

export function AfricaMapCanvas({
  mode,
  campaignRef,
  selectedCountryId,
  targetCountryId,
  playerPreviewId,
  hoveredCountryId,
  burstQueueRef,
  resetViewSignal,
  zoomSignal,
  onHoverCountry,
  onSelectCountry,
  onAttackTarget,
}: AfricaMapCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const geomRef = useRef<AfricaMapGeometry | null>(null);
  const propsRef = useRef({
    mode,
    selectedCountryId,
    targetCountryId,
    playerPreviewId,
    hoveredCountryId,
    onHoverCountry,
    onSelectCountry,
    onAttackTarget,
  });
  propsRef.current = {
    mode,
    selectedCountryId,
    targetCountryId,
    playerPreviewId,
    hoveredCountryId,
    onHoverCountry,
    onSelectCountry,
    onAttackTarget,
  };

  const camRef = useRef({
    x: MAP_WORLD_W / 2,
    y: MAP_WORLD_H / 2,
    zoom: 0.72,
    targetZoom: 0.72,
    targetX: MAP_WORLD_W / 2,
    targetY: MAP_WORLD_H / 2,
    shake: 0,
    initialized: false,
  });

  const dragRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    camStartX: 0,
    camStartY: 0,
    lastHit: null as string | null,
  });

  const particlesRef = useRef<Particle[]>(
    Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 2,
      color: '#ffaa44',
      ring: false,
    }))
  );

  const tagsRef = useRef<FloatingTag[]>(
    Array.from({ length: MAX_TAGS }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: -20,
      life: 0,
      maxLife: 1,
      text: '',
      color: '#fff',
    }))
  );

  const fitCamera = (w: number, h: number, instant = false) => {
    const p = propsRef.current;
    const isLanding = p.mode === 'landing';
    const isMobile = w < 768;
    const padX = isLanding
      ? isMobile ? 28 : Math.min(460, w * 0.34)
      : w > 1080 ? 380 : w > 900 ? 180 : 28;
    const padY = isLanding ? (isMobile ? 160 : 76) : w > 900 ? 52 : 110;
    const zx = (w - padX) / MAP_WORLD_W;
    const zy = (h - padY) / MAP_WORLD_H;
    const z = Math.max(0.32, Math.min(1.55, Math.min(zx, zy)));
    const cam = camRef.current;
    // Shift left on wide screens so Africa frames heroically on the right during landing, left during inspector
    const xOffset = isLanding
      ? isMobile ? 0 : -Math.min(220, w * 0.14) / z
      : w > 1080 ? 150 / z : 0;
    cam.targetZoom = z;
    cam.targetX = MAP_WORLD_W / 2 + xOffset;
    cam.targetY = MAP_WORLD_H / 2 + (isLanding && isMobile ? -40 / z : 4);
    if (instant) {
      cam.zoom = cam.targetZoom;
      cam.x = cam.targetX;
      cam.y = cam.targetY;
      cam.initialized = true;
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    fitCamera(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight, false);
  }, [resetViewSignal]);

  useEffect(() => {
    if (zoomSignal.id === 0) return;
    const cam = camRef.current;
    cam.targetZoom = Math.max(0.35, Math.min(3.4, cam.targetZoom * zoomSignal.delta));
  }, [zoomSignal]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const geom = getAfricaMapGeometry();
    geomRef.current = geom;
    const terrainPattern = createTerrainPattern(ctx);
    const reliefCanvas = createContinentalReliefCanvas();
    const combinedAfricaPath = new Path2D();
    for (const pc of geom.countries) {
      combinedAfricaPath.addPath(pc.path2D);
    }
    const combinedContextPath = new Path2D();
    for (const land of geom.contextLands) {
      combinedContextPath.addPath(land.path2D);
    }

    // Offscreen cached world-space base layer (renders 50m coastlines + relief grain ONCE per state change!)
    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = MAP_WORLD_W;
    baseCanvas.height = MAP_WORLD_H;
    const bctx = baseCanvas.getContext('2d');
    let lastBaseKey = '';

    const rebuildBaseLayer = () => {
      if (!bctx) return;
      bctx.clearRect(0, 0, MAP_WORLD_W, MAP_WORLD_H);

      // 1. Graticule lines
      bctx.strokeStyle = 'rgba(198, 169, 108, 0.09)';
      bctx.lineWidth = 1.1;
      for (const g of geom.graticuleLines) {
        bctx.stroke(g.path2D);
      }

      // 2. Surrounding Eurasia/Arabia context
      bctx.fillStyle = '#192631';
      bctx.strokeStyle = 'rgba(130, 154, 170, 0.16)';
      bctx.lineWidth = 0.9;
      bctx.fill(combinedContextPath);
      bctx.stroke(combinedContextPath);

      const p = propsRef.current;
      const campaign = campaignRef.current;
      const activeSel = p.mode === 'selecting' ? p.playerPreviewId : p.selectedCountryId;
      const attackTargets =
        campaign &&
        p.mode === 'playing' &&
        p.selectedCountryId &&
        campaign.countries[p.selectedCountryId]?.ownerId === campaign.playerFactionId
          ? new Set(getAttackableTargets(campaign, p.selectedCountryId))
          : new Set<string>();

      // 3. Soft coastal drop halo (drawn once when base rebuilds, zero per-frame cost)
      bctx.save();
      bctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      bctx.shadowBlur = 18;
      bctx.shadowOffsetY = 6;
      bctx.fillStyle = '#121d26';
      bctx.fill(combinedAfricaPath);
      bctx.restore();

      // 4. Country biome + owner fills
      for (const pc of geom.countries) {
        const def = pc.def;
        const cState = campaign?.countries[def.id];
        const ownerFaction = cState && campaign ? campaign.factions[cState.ownerId] : null;
        const isPlayerOwned =
          campaign && cState ? cState.ownerId === campaign.playerFactionId : false;
        const isSelected = activeSel === def.id;
        const isHovered = p.hoveredCountryId === def.id;

        const biomeTint =
          def.biome === 'sahara'
            ? '#8c724c'
            : def.biome === 'jungle'
            ? '#2f523a'
            : '#5c6642';

        let fillColor = ownerFaction
          ? mixColor(biomeTint, ownerFaction.color, isPlayerOwned ? 0.72 : 0.54)
          : mixColor(biomeTint, def.color, 0.55);

        if (isHovered && !isSelected) {
          fillColor = mixColor(fillColor, '#fff1cf', 0.2);
        }
        if (isSelected) {
          fillColor = mixColor(fillColor, '#ffe29c', 0.25);
        }
        if (cState && cState.captureFlash > 0.08) {
          fillColor = mixColor(fillColor, '#fff5d1', Math.min(0.65, cState.captureFlash));
        }

        bctx.fillStyle = fillColor;
        bctx.fill(pc.path2D);
      }

      // 5. Photorealistic Continental Hillshade Relief & Topographic Grain over Africa
      bctx.save();
      bctx.clip(combinedAfricaPath);
      bctx.globalCompositeOperation = 'soft-light';
      bctx.drawImage(reliefCanvas, 0, 0, MAP_WORLD_W, MAP_WORLD_H);
      bctx.globalCompositeOperation = 'source-over';
      if (terrainPattern) {
        bctx.fillStyle = terrainPattern;
        bctx.fillRect(0, 0, MAP_WORLD_W, MAP_WORLD_H);
      }
      bctx.restore();

      // 6. Crisp territorial borders
      for (const pc of geom.countries) {
        const def = pc.def;
        const cState = campaign?.countries[def.id];
        const isPlayerOwned =
          campaign && cState ? cState.ownerId === campaign.playerFactionId : false;
        const isSelected = activeSel === def.id;
        const isHovered = p.hoveredCountryId === def.id;
        const isTarget = attackTargets.has(def.id);
        const isExplicitTarget = p.targetCountryId === def.id;

        if (isSelected) {
          bctx.strokeStyle = '#f8d580';
          bctx.lineWidth = 3.0;
        } else if (isTarget || isExplicitTarget) {
          bctx.strokeStyle = 'rgba(255, 126, 72, 0.95)';
          bctx.lineWidth = isExplicitTarget ? 3.2 : 2.3;
        } else if (isPlayerOwned) {
          bctx.strokeStyle = 'rgba(244, 212, 130, 0.78)';
          bctx.lineWidth = 1.8;
        } else if (isHovered) {
          bctx.strokeStyle = 'rgba(245, 232, 200, 0.88)';
          bctx.lineWidth = 2.0;
        } else {
          bctx.strokeStyle = 'rgba(12, 20, 26, 0.76)';
          bctx.lineWidth = 1.0;
        }
        bctx.stroke(pc.path2D);
      }

      // 7. Dashed maritime corridor line (Madagascar <-> Mozambique)
      const mdg = geom.countriesById['MDG'];
      const moz = geom.countriesById['MOZ'];
      if (mdg && moz) {
        bctx.save();
        bctx.setLineDash([7, 7]);
        bctx.strokeStyle = 'rgba(182, 216, 232, 0.42)';
        bctx.lineWidth = 1.6;
        bctx.beginPath();
        bctx.moveTo(mdg.centroid[0] - 18, mdg.centroid[1]);
        bctx.lineTo(moz.centroid[0] + 18, moz.centroid[1] + 8);
        bctx.stroke();
        bctx.restore();
      }
    };

    const computeBaseKey = () => {
      const p = propsRef.current;
      const camp = campaignRef.current;
      const activeSel = p.mode === 'selecting' ? p.playerPreviewId : p.selectedCountryId;
      let ownerHash = '';
      if (camp) {
        for (const pc of geom.countries) {
          const c = camp.countries[pc.def.id];
          ownerHash += `${c.ownerId}:${c.captureFlash > 0.08 ? 1 : 0}`;
        }
      }
      return `${p.mode}|${activeSel ?? ''}|${p.hoveredCountryId ?? ''}|${p.targetCountryId ?? ''}|${ownerHash}`;
    };

    const spawnBurst = (x: number, y: number, color: string, heavy = false, label?: string) => {
      const pool = particlesRef.current;
      // Expanding shockwave ring
      for (let i = 0; i < pool.length; i++) {
        if (!pool[i].active) {
          pool[i] = {
            active: true,
            x,
            y,
            vx: 0,
            vy: 0,
            life: 0,
            maxLife: heavy ? 0.8 : 0.45,
            size: heavy ? 52 : 24,
            color,
            ring: true,
          };
          break;
        }
      }
      const count = heavy ? 22 : 10;
      let spawned = 0;
      for (let i = 0; i < pool.length && spawned < count; i++) {
        if (!pool[i].active) {
          const ang = Math.random() * Math.PI * 2;
          const spd = (heavy ? 50 : 25) + Math.random() * (heavy ? 90 : 45);
          pool[i] = {
            active: true,
            x,
            y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            life: 0,
            maxLife: 0.4 + Math.random() * 0.45,
            size: (heavy ? 3.5 : 2.2) + Math.random() * 3,
            color: spawned % 3 === 0 ? '#fff2c4' : color,
            ring: false,
          };
          spawned++;
        }
      }
      if (label) {
        const tpool = tagsRef.current;
        for (let i = 0; i < tpool.length; i++) {
          if (!tpool[i].active) {
            tpool[i] = {
              active: true,
              x,
              y: y - 16,
              vy: -32,
              life: 0,
              maxLife: 1.35,
              text: label,
              color: '#fff4d4',
            };
            break;
          }
        }
      }
      if (heavy) {
        camRef.current.shake = Math.min(1, camRef.current.shake + 0.55);
      }
    };

    let width = canvas.clientWidth || window.innerWidth;
    let height = canvas.clientHeight || window.innerHeight;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth || window.innerWidth;
      height = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!camRef.current.initialized) {
        fitCamera(width, height, true);
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const screenToWorld = (clientX: number, clientY: number): [number, number] => {
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const cam = camRef.current;
      return [
        (sx - width / 2) / cam.zoom + cam.x,
        (sy - height / 2) / cam.zoom + cam.y,
      ];
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      dragRef.current = {
        active: true,
        moved: false,
        startX: e.clientX,
        startY: e.clientY,
        camStartX: camRef.current.targetX,
        camStartY: camRef.current.targetY,
        lastHit: null,
      };
    };

    const onPointerMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (drag.active) {
        const dx = e.clientX - drag.startX;
        const dy = e.clientY - drag.startY;
        if (Math.hypot(dx, dy) > 6) drag.moved = true;
        if (drag.moved) {
          camRef.current.targetX = drag.camStartX - dx / camRef.current.zoom;
          camRef.current.targetY = drag.camStartY - dy / camRef.current.zoom;
          camRef.current.x = camRef.current.targetX;
          camRef.current.y = camRef.current.targetY;
          return;
        }
      }

      const [wx, wy] = screenToWorld(e.clientX, e.clientY);
      const hit = hitTestCountry(ctx, geom, wx, wy);
      const hitId = hit ? hit.def.id : null;
      if (hitId !== drag.lastHit) {
        drag.lastHit = hitId;
        propsRef.current.onHoverCountry(hitId);
        canvas.style.cursor = hitId ? 'pointer' : drag.active ? 'grabbing' : 'grab';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const drag = dragRef.current;
      const wasMoved = drag.moved;
      drag.active = false;
      canvas.releasePointerCapture?.(e.pointerId);
      canvas.style.cursor = 'grab';
      if (wasMoved) return;

      const [wx, wy] = screenToWorld(e.clientX, e.clientY);
      const hit = hitTestCountry(ctx, geom, wx, wy);
      const p = propsRef.current;
      const campaign = campaignRef.current;

      if (!hit) {
        if (p.mode === 'playing') p.onSelectCountry(null);
        return;
      }

      const clickedId = hit.def.id;
      if (
        p.mode === 'playing' &&
        campaign &&
        p.selectedCountryId &&
        p.selectedCountryId !== clickedId
      ) {
        const selState = campaign.countries[p.selectedCountryId];
        const clickedState = campaign.countries[clickedId];
        const targets = getAttackableTargets(campaign, p.selectedCountryId);
        if (
          selState &&
          selState.ownerId === campaign.playerFactionId &&
          clickedState &&
          clickedState.ownerId !== campaign.playerFactionId &&
          targets.includes(clickedId)
        ) {
          p.onAttackTarget(p.selectedCountryId, clickedId);
          return;
        }
      }
      p.onSelectCountry(clickedId);
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const [wxBefore, wyBefore] = screenToWorld(e.clientX, e.clientY);
      const factor = e.deltaY < 0 ? 1.15 : 0.87;
      const cam = camRef.current;
      cam.targetZoom = Math.max(0.35, Math.min(3.6, cam.targetZoom * factor));
      cam.zoom = cam.targetZoom;
      const [wxAfter, wyAfter] = screenToWorld(e.clientX, e.clientY);
      cam.targetX += wxBefore - wxAfter;
      cam.targetY += wyBefore - wyAfter;
      cam.x = cam.targetX;
      cam.y = cam.targetY;
    };

    const onDblClick = (e: MouseEvent) => {
      const [wx, wy] = screenToWorld(e.clientX, e.clientY);
      const hit = hitTestCountry(ctx, geom, wx, wy);
      if (hit) {
        camRef.current.targetX = hit.centroid[0];
        camRef.current.targetY = hit.centroid[1];
        camRef.current.targetZoom = Math.min(2.2, Math.max(1.25, camRef.current.targetZoom * 1.4));
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('dblclick', onDblClick);

    let rafId = 0;
    let lastTime = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      // Consume queued map explosion bursts
      if (burstQueueRef.current.length > 0) {
        const queued = burstQueueRef.current.splice(0);
        for (const q of queued) {
          const pc = geom.countriesById[q.countryId];
          if (pc) {
            spawnBurst(
              pc.centroid[0] + (Math.random() - 0.5) * 18,
              pc.centroid[1] + (Math.random() - 0.5) * 18,
              q.color,
              q.heavy,
              q.label
            );
          }
        }
      }

      const cam = camRef.current;
      cam.zoom += (cam.targetZoom - cam.zoom) * Math.min(1, dt * 8);
      cam.x += (cam.targetX - cam.x) * Math.min(1, dt * 8);
      cam.y += (cam.targetY - cam.y) * Math.min(1, dt * 8);
      cam.shake = Math.max(0, cam.shake - dt * 2.5);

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
        pt.vx *= 0.94;
        pt.vy *= 0.94;
      }

      const tpool = tagsRef.current;
      for (let i = 0; i < tpool.length; i++) {
        const tg = tpool[i];
        if (!tg.active) continue;
        tg.life += dt;
        if (tg.life >= tg.maxLife) {
          tg.active = false;
          continue;
        }
        tg.y += tg.vy * dt;
        tg.vy *= 0.96;
      }

      // Rebuild cached static world layer ONLY when ownership/selection/hover changes
      const baseKey = computeBaseKey();
      if (baseKey !== lastBaseKey) {
        lastBaseKey = baseKey;
        rebuildBaseLayer();
      }

      // 1. Ocean background gradient (Prussian slate cartographic sea)
      const seaGrad = ctx.createRadialGradient(
        width * 0.45,
        height * 0.45,
        40,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.78
      );
      seaGrad.addColorStop(0, '#132836');
      seaGrad.addColorStop(0.55, '#0c1c28');
      seaGrad.addColorStop(1, '#061017');
      ctx.fillStyle = seaGrad;
      ctx.fillRect(0, 0, width, height);

      // Apply camera transform + shake
      const shakePower = cam.shake * cam.shake * 14;
      const sxOff = (Math.random() - 0.5) * shakePower;
      const syOff = (Math.random() - 0.5) * shakePower;

      ctx.save();
      ctx.translate(width / 2 + sxOff, height / 2 + syOff);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);

      // 2. Single ultra-fast blit of the pre-baked high-detail Africa base map!
      ctx.drawImage(baseCanvas, 0, 0);

      const p = propsRef.current;
      const campaign = campaignRef.current;
      const activeSel = p.mode === 'selecting' ? p.playerPreviewId : p.selectedCountryId;
      const attackTargets =
        campaign &&
        p.mode === 'playing' &&
        p.selectedCountryId &&
        campaign.countries[p.selectedCountryId]?.ownerId === campaign.playerFactionId
          ? new Set(getAttackableTargets(campaign, p.selectedCountryId))
          : new Set<string>();

      // Live subtle pulsing beacon on countries currently under attack
      if (campaign) {
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.008);
        for (const pc of geom.countries) {
          const cState = campaign.countries[pc.def.id];
          if (cState && cState.underAttackTimer > 0) {
            ctx.beginPath();
            ctx.arc(pc.centroid[0], pc.centroid[1], 14 + pulse * 10, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(255, 102, 58, ${0.42 + pulse * 0.4})`;
            ctx.lineWidth = 2.2;
            ctx.stroke();
          }
        }
      }

      // 7. Country labels, capitals & garrison counters (smart density hiding at overview zoom)
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const pc of geom.countries) {
        const def = pc.def;
        const cState = campaign?.countries[def.id];
        const isSelected = activeSel === def.id;
        const isTarget = attackTargets.has(def.id);
        const isTiny = pc.area < 480;
        const isCompact = pc.area < 1250;
        if (
          (isTiny && cam.zoom < 1.35) ||
          (isCompact && cam.zoom < 0.92 && !isTarget)
        ) {
          if (!isSelected && p.hoveredCountryId !== def.id && !(cState && cState.underAttackTimer > 0)) {
            continue;
          }
        }

        const [cx, cy] = pc.centroid;
        const isPlayerOwned = campaign && cState ? cState.ownerId === campaign.playerFactionId : false;

        // Capital marker dot
        ctx.beginPath();
        ctx.arc(cx, cy - (cState ? 8 : 0), isSelected ? 3.8 : 2.3, 0, Math.PI * 2);
        ctx.fillStyle = isSelected ? '#ffe59c' : isTarget ? '#ff7c52' : '#efe8d8';
        ctx.fill();

        const fontSize = Math.max(9.5, Math.min(13.5, (isCompact ? 9.5 : 11.5) / Math.pow(cam.zoom, 0.25)));
        ctx.font = `${isSelected || isPlayerOwned ? '700' : '600'} ${fontSize}px "Barlow Condensed", sans-serif`;
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = 'rgba(8, 14, 20, 0.88)';
        ctx.strokeText(def.shortName.toUpperCase(), cx, cy + (cState ? 3 : 10));
        ctx.fillStyle = isSelected ? '#fff2cc' : isTarget ? '#ffd6c7' : '#f4eedf';
        ctx.fillText(def.shortName.toUpperCase(), cx, cy + (cState ? 3 : 10));

        if (cState && p.mode !== 'selecting') {
          const troopText = `${Math.round(cState.troops)}`;
          ctx.font = `600 ${Math.max(9, fontSize * 0.84)}px "IBM Plex Mono", monospace`;
          ctx.strokeStyle = 'rgba(5, 10, 14, 0.92)';
          ctx.lineWidth = 2.8;
          const badgeY = cy + 16;
          ctx.strokeText(troopText, cx, badgeY);
          ctx.fillStyle = isPlayerOwned ? '#ffe08a' : isTarget ? '#ff9d7a' : '#d8e3ea';
          ctx.fillText(troopText, cx, badgeY);

          if (cState.fortLevel > 0) {
            ctx.fillStyle = '#d4b46a';
            ctx.font = `700 ${Math.max(8, fontSize * 0.72)}px "IBM Plex Mono", monospace`;
            ctx.fillText(`F${cState.fortLevel}`, cx + 19, badgeY);
          }
        }
      }

      // 7b. Live Strategic Command Air Corridors on Landing Page
      if (p.mode === 'landing') {
        const corridors: Array<[string, string, string]> = [
          ['EGY', 'NGA', '#22f3ff'],
          ['NGA', 'ZAF', '#ffd166'],
          ['KEN', 'EGY', '#39ff9e'],
          ['DZA', 'KEN', '#22f3ff'],
          ['ZAF', 'KEN', '#22f3ff'],
          ['MAR', 'NGA', '#ffd166'],
          ['AGO', 'ETH', '#ff6b86'],
          ['COD', 'ZAF', '#39ff9e'],
        ];
        corridors.forEach(([fromId, toId, color], idx) => {
          const from = geom.countriesById[fromId];
          const to = geom.countriesById[toId];
          if (!from || !to) return;
          const [x1, y1] = from.centroid;
          const [x2, y2] = to.centroid;
          const mx = (x1 + x2) / 2;
          const my = (y1 + y2) / 2 - Math.min(70, Math.hypot(x2 - x1, y2 - y1) * 0.22);

          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = color;
          ctx.globalAlpha = 0.4;
          ctx.lineWidth = 1.6;
          ctx.setLineDash([8, 8]);
          ctx.lineDashOffset = -(now * 0.025 + idx * 14);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.quadraticCurveTo(mx, my, x2, y2);
          ctx.stroke();

          // Traveling neon recon pulse
          const t = ((now * 0.00022 + idx * 0.17) % 1);
          const inv = 1 - t;
          const px = inv * inv * x1 + 2 * inv * t * mx + t * t * x2;
          const py = inv * inv * y1 + 2 * inv * t * my + t * t * y2;
          ctx.setLineDash([]);
          ctx.globalAlpha = 0.95;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(px, py, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });
      }

      // 8. Active Assaults — curved brass/crimson vectors, real armored tanks, fighter jets & explosions
      if (campaign) {
        for (const a of campaign.assaults) {
          const from = geom.countriesById[a.fromCountryId];
          const to = geom.countriesById[a.toCountryId];
          if (!from || !to) continue;
          const x1 = from.centroid[0];
          const y1 = from.centroid[1];
          const x2 = to.centroid[0];
          const y2 = to.centroid[1];
          const mx = (x1 + x2) / 2;
          const my = (y1 + y2) / 2 - Math.min(58, Math.hypot(x2 - x1, y2 - y1) * 0.24);

          const isPlayerAtk = a.attackerFactionId === campaign.playerFactionId;
          const atkColor = isPlayerAtk ? '#f2c15a' : '#eb5746';

          // Glowing neon assault corridor trajectory arc
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = isPlayerAtk
            ? 'rgba(34, 243, 255, 0.85)'
            : 'rgba(255, 59, 92, 0.82)';
          ctx.shadowColor = isPlayerAtk ? '#22f3ff' : '#ff3b5c';
          ctx.shadowBlur = 10;
          ctx.lineWidth = 2.6 / Math.sqrt(cam.zoom);
          ctx.setLineDash([8 / cam.zoom, 5 / cam.zoom]);
          ctx.lineDashOffset = -(now * 0.038) / cam.zoom;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.quadraticCurveTo(mx, my, x2, y2);
          ctx.stroke();
          ctx.restore();

          // Ground armored column position along arc
          const t = a.phase === 'marching' ? a.progress : 0.9;
          const inv = 1 - t;
          const px = inv * inv * x1 + 2 * inv * t * mx + t * t * x2;
          const py = inv * inv * y1 + 2 * inv * t * my + t * t * y2;
          const tx = 2 * inv * (mx - x1) + 2 * t * (x2 - mx);
          const ty = 2 * inv * (my - y1) + 2 * t * (y2 - my);
          const angle = Math.atan2(ty, tx);

          // Neon-rimmed armored tank moving along ground arc
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(angle);
          ctx.fillStyle = '#0d151d';
          ctx.fillRect(-10, -7, 20, 3.2);
          ctx.fillRect(-10, 3.8, 20, 3.2);
          ctx.fillStyle = atkColor;
          ctx.strokeStyle = isPlayerAtk ? '#22f3ff' : '#ff3b5c';
          ctx.lineWidth = 1.4;
          ctx.fillRect(-8.5, -4.8, 17, 9.6);
          ctx.strokeRect(-8.5, -4.8, 17, 9.6);
          ctx.fillStyle = '#1b2833';
          ctx.beginPath();
          ctx.arc(-1, 0, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(2, -1.3, 10, 2.6);
          ctx.restore();

          // Overhead neon stealth fighter jet sortie flying across the assault corridor
          if (a.air > 0 || isPlayerAtk) {
            const jt = ((now * 0.00058 + (a.fromCountryId.charCodeAt(0) % 7) * 0.14) % 1);
            const jinv = 1 - jt;
            const jx = jinv * jinv * x1 + 2 * jinv * jt * mx + jt * jt * x2;
            const jy = jinv * jinv * y1 + 2 * jinv * jt * my + jt * jt * y2 - 12;
            const jdx = 2 * jinv * (mx - x1) + 2 * jt * (x2 - mx);
            const jdy = 2 * jinv * (my - y1) + 2 * jt * (y2 - my);
            const jAng = Math.atan2(jdy, jdx);

            ctx.save();
            ctx.translate(jx, jy);
            ctx.rotate(jAng);
            // Twin neon cyan plasma contrails
            const cg = ctx.createLinearGradient(-38, 0, -6, 0);
            cg.addColorStop(0, 'rgba(34,243,255,0)');
            cg.addColorStop(1, isPlayerAtk ? 'rgba(34,243,255,0.82)' : 'rgba(255,100,120,0.72)');
            ctx.strokeStyle = cg;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(-38, -4.5);
            ctx.lineTo(-6, -4.5);
            ctx.moveTo(-38, 4.5);
            ctx.lineTo(-6, 4.5);
            ctx.stroke();
            // Twin plasma afterburner glow
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = isPlayerAtk ? '#22f3ff' : '#ff6b35';
            ctx.beginPath();
            ctx.arc(-9, -1.8, 2.5 + Math.sin(now * 0.06) * 0.7, 0, Math.PI * 2);
            ctx.arc(-9, 1.8, 2.5 + Math.sin(now * 0.06) * 0.7, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalCompositeOperation = 'source-over';
            // Swept-wing stealth jet silhouette
            ctx.fillStyle = '#1b2630';
            ctx.strokeStyle = isPlayerAtk ? '#7df9ff' : '#ff7b8e';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(11, 0);
            ctx.lineTo(-2, -3.2);
            ctx.lineTo(-7.5, -9.5);
            ctx.lineTo(-5, -2.5);
            ctx.lineTo(-9.5, -4.2);
            ctx.lineTo(-8, 0);
            ctx.lineTo(-9.5, 4.2);
            ctx.lineTo(-5, 2.5);
            ctx.lineTo(-7.5, 9.5);
            ctx.lineTo(-2, 3.2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }

          // Multi-layer clash fireball & glowing combat marker
          if (a.phase === 'clash') {
            const flash = 0.5 + 0.5 * Math.sin(now * 0.024);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const fg = ctx.createRadialGradient(x2, y2, 2, x2, y2, 18 + flash * 10);
            fg.addColorStop(0, 'rgba(255, 245, 200, 0.92)');
            fg.addColorStop(0.45, 'rgba(255, 118, 36, 0.55)');
            fg.addColorStop(1, 'rgba(255, 60, 20, 0)');
            ctx.fillStyle = fg;
            ctx.beginPath();
            ctx.arc(x2, y2, 18 + flash * 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            ctx.beginPath();
            ctx.arc(x2, y2, 10 + flash * 6, 0, Math.PI * 2);
            ctx.strokeStyle = isPlayerAtk ? '#ffe08a' : '#ff6f5c';
            ctx.lineWidth = 2;
            ctx.stroke();

            ctx.font = '700 10px "IBM Plex Mono", monospace';
            ctx.fillStyle = '#0c141c';
            ctx.fillRect(px - 17, py - 24, 34, 14);
            ctx.strokeStyle = atkColor;
            ctx.lineWidth = 1;
            ctx.strokeRect(px - 17, py - 24, 34, 14);
            ctx.fillStyle = atkColor;
            ctx.fillText(`${Math.round(a.troops)}`, px, py - 17);
          }
        }
      }

      // 9. Pooled Additive Fire Particles & Shockwave Rings
      for (let i = 0; i < pool.length; i++) {
        const pt = pool[i];
        if (!pt.active) continue;
        const frac = pt.life / pt.maxLife;
        const alpha = Math.max(0, 1 - frac);
        if (pt.ring) {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size * (0.28 + frac * 1.25), 0, Math.PI * 2);
          ctx.strokeStyle = pt.color;
          ctx.globalAlpha = alpha * 0.9;
          ctx.lineWidth = 3.0 * (1 - frac);
          ctx.stroke();
          ctx.globalAlpha = 1;
        } else {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size * (1.15 - frac * 0.45), 0, Math.PI * 2);
          ctx.fillStyle = pt.color;
          ctx.globalAlpha = alpha;
          ctx.fill();
          ctx.restore();
        }
      }

      // 10. Floating capture/damage tags
      ctx.textAlign = 'center';
      ctx.font = '700 12px "Barlow Condensed", sans-serif';
      for (let i = 0; i < tpool.length; i++) {
        const tg = tpool[i];
        if (!tg.active) continue;
        const alpha = Math.max(0, 1 - tg.life / tg.maxLife);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = '#090e14';
        ctx.lineWidth = 3;
        ctx.strokeText(tg.text, tg.x, tg.y);
        ctx.fillStyle = tg.color;
        ctx.fillText(tg.text, tg.x, tg.y);
        ctx.globalAlpha = 1;
      }

      ctx.restore();

      // 11. Subtle compass rose above bottom-left combat feed area
      drawCompassRose(ctx, 48, height - 108, 19);

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('dblclick', onDblClick);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-testid="africa-map-canvas"
      className="block w-full h-full touch-none cursor-grab"
      aria-label="Interactive tactical map of Africa"
    />
  );
}

function drawCompassRose(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(202, 174, 114, 0.36)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(212, 168, 79, 0.65)';
  ctx.beginPath();
  ctx.moveTo(0, -r + 2);
  ctx.lineTo(4, 0);
  ctx.lineTo(-4, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(180, 175, 160, 0.28)';
  ctx.beginPath();
  ctx.moveTo(0, r - 2);
  ctx.lineTo(4, 0);
  ctx.lineTo(-4, 0);
  ctx.closePath();
  ctx.fill();

  ctx.font = '600 9px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(212, 168, 79, 0.72)';
  ctx.fillText('N', 0, -r - 8);
  ctx.restore();
}
