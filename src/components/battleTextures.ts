import { ARENA_H, ARENA_W } from '../game/simulation';
import type { SpriteBank } from '../game/spriteLoader';
import type {
  BiomeType,
  DestructibleStructure,
  EmpBeamEffect,
  TacticalArenaState,
  TacticalUnit,
  TerrainProp,
  TerrainScar,
} from '../game/types';

export interface ArmorTextures {
  friendlyCamo: CanvasPattern | null;
  enemyCamo: CanvasPattern | null;
  steelPlate: CanvasPattern | null;
}

function makeNoiseTile(
  base: string,
  blotchA: string,
  blotchB: string,
  accent: string
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  if (!g) return c;

  g.fillStyle = base;
  g.fillRect(0, 0, 64, 64);

  // Organic military camo blotches
  g.fillStyle = blotchA;
  const shapesA = [
    [6, 8, 22, 12],
    [34, 24, 24, 14],
    [8, 42, 20, 14],
    [40, 2, 18, 12],
  ];
  for (const [x, y, w, h] of shapesA) {
    g.beginPath();
    g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0.35, 0, Math.PI * 2);
    g.fill();
  }

  g.fillStyle = blotchB;
  const shapesB = [
    [22, 6, 16, 12],
    [4, 26, 18, 11],
    [30, 44, 24, 13],
    [52, 18, 16, 14],
  ];
  for (const [x, y, w, h] of shapesB) {
    g.beginPath();
    g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, -0.4, 0, Math.PI * 2);
    g.fill();
  }

  // Subtle brushed metal grain & rivet micro-speckles
  g.fillStyle = accent;
  for (let i = 0; i < 42; i++) {
    const px = (i * 19) % 64;
    const py = (i * 37) % 64;
    g.fillRect(px, py, 2, 1);
  }
  return c;
}

export function createArmorTextures(
  ctx: CanvasRenderingContext2D,
  biome: BiomeType
): ArmorTextures {
  const friendlyTile =
    biome === 'sahara'
      ? makeNoiseTile('#766c51', '#5a523c', '#8c8062', 'rgba(255,245,215,0.12)')
      : biome === 'jungle'
      ? makeNoiseTile('#3a4f38', '#263626', '#4f6246', 'rgba(220,245,210,0.1)')
      : makeNoiseTile('#4f5940', '#38412d', '#686f4f', 'rgba(240,240,210,0.12)');

  const enemyTile = makeNoiseTile(
    '#4d4640',
    '#322c28',
    '#664c40',
    'rgba(255,205,180,0.1)'
  );

  const steelTile = makeNoiseTile(
    '#3a4248',
    '#2a3036',
    '#4c565e',
    'rgba(255,255,255,0.12)'
  );

  return {
    friendlyCamo: ctx.createPattern(friendlyTile, 'repeat'),
    enemyCamo: ctx.createPattern(enemyTile, 'repeat'),
    steelPlate: ctx.createPattern(steelTile, 'repeat'),
  };
}

/**
 * Permanently paints craters, soot streaks, tank ruts, rubble, and blown tree stumps
 * onto the offscreen terrain canvas so land destruction accumulates with zero per-frame lag.
 */
export function stampTerrainScar(
  tCtx: CanvasRenderingContext2D,
  scar: TerrainScar
): void {
  const { x, y, radius, kind } = scar;
  tCtx.save();
  tCtx.translate(x, y);

  if (kind === 'track') {
    tCtx.rotate(scar.angle ?? 0);
    const w = scar.width ?? 26;
    const a = scar.alpha ?? 0.24;
    tCtx.fillStyle = `rgba(22, 16, 10, ${a})`;
    tCtx.fillRect(-5, -w / 2, 10, 4.5);
    tCtx.fillRect(-5, w / 2 - 4.5, 10, 4.5);
    // Individual cleat ridges
    tCtx.fillStyle = `rgba(60, 44, 28, ${a * 0.7})`;
    tCtx.fillRect(-1, -w / 2, 2, 4.5);
    tCtx.fillRect(-1, w / 2 - 4.5, 2, 4.5);
  } else if (kind === 'crater' || kind === 'scorch') {
    // 3D sunlit raised earthen blast berm + radial ejecta rays
    if (kind === 'crater') {
      const bermShadow = tCtx.createRadialGradient(
        radius * 0.18,
        radius * 0.18,
        radius * 0.45,
        0,
        0,
        radius * 1.48
      );
      bermShadow.addColorStop(0, 'rgba(110, 82, 54, 0.7)');
      bermShadow.addColorStop(0.55, 'rgba(60, 42, 26, 0.56)');
      bermShadow.addColorStop(1, 'rgba(20, 14, 9, 0)');
      tCtx.fillStyle = bermShadow;
      tCtx.beginPath();
      tCtx.arc(0, 0, radius * 1.48, 0, Math.PI * 2);
      tCtx.fill();

      // Sunlit NW rim highlight for realistic ground depth
      tCtx.strokeStyle = 'rgba(196, 158, 108, 0.38)';
      tCtx.lineWidth = Math.max(2, radius * 0.14);
      tCtx.beginPath();
      tCtx.arc(-radius * 0.08, -radius * 0.08, radius * 0.96, Math.PI * 0.78, Math.PI * 1.72);
      tCtx.stroke();
    }

    // Radial black soot blast rays & debris streaks
    tCtx.strokeStyle = 'rgba(14, 10, 7, 0.54)';
    const rays = kind === 'crater' ? 18 : 10;
    for (let i = 0; i < rays; i++) {
      const ang = (i / rays) * Math.PI * 2 + Math.sin(x + i) * 0.25;
      const len = radius * (0.95 + ((i * 7) % 5) * 0.22);
      tCtx.lineWidth = kind === 'crater' ? 2.8 + (i % 2) * 1.2 : 1.9;
      tCtx.beginPath();
      tCtx.moveTo(Math.cos(ang) * radius * 0.16, Math.sin(ang) * radius * 0.16);
      tCtx.lineTo(Math.cos(ang) * len, Math.sin(ang) * len);
      tCtx.stroke();
    }

    // Deep charred crater pit bowl
    const pit = tCtx.createRadialGradient(-radius * 0.14, -radius * 0.14, 2, 0, 0, radius);
    pit.addColorStop(0, 'rgba(6, 4, 3, 0.96)');
    pit.addColorStop(0.58, 'rgba(26, 18, 12, 0.84)');
    pit.addColorStop(0.82, 'rgba(54, 34, 20, 0.55)');
    pit.addColorStop(1, 'rgba(36, 26, 18, 0)');
    tCtx.fillStyle = pit;
    tCtx.beginPath();
    tCtx.arc(0, 0, radius, 0, Math.PI * 2);
    tCtx.fill();

    // Subtle ember fracture lines inside heavy craters
    if (kind === 'crater') {
      tCtx.strokeStyle = 'rgba(255, 118, 36, 0.48)';
      tCtx.lineWidth = 1.2;
      for (let i = 0; i < 4; i++) {
        const a = i * 1.55 + Math.sin(y) * 0.4;
        tCtx.beginPath();
        tCtx.moveTo(0, 0);
        tCtx.lineTo(Math.cos(a) * radius * 0.38, Math.sin(a) * radius * 0.38);
        tCtx.lineTo(Math.cos(a + 0.3) * radius * 0.62, Math.sin(a + 0.3) * radius * 0.62);
        tCtx.stroke();
      }
    }
  } else if (kind === 'rubble') {
    const count = Math.min(18, Math.max(6, Math.round(radius * 0.28)));
    for (let i = 0; i < count; i++) {
      const ang = ((i * 2.399) + x * 0.05) % (Math.PI * 2);
      const dist = radius * (0.3 + (((i * 13) % 10) / 12));
      const rx = Math.cos(ang) * dist;
      const ry = Math.sin(ang) * dist;
      const sz = 2 + (i % 3) * 1.6;
      tCtx.fillStyle = i % 3 === 0 ? '#5c4e3d' : i % 3 === 1 ? '#29221b' : '#7a6852';
      tCtx.beginPath();
      tCtx.rect(rx - sz / 2, ry - sz / 2, sz, sz * 0.8);
      tCtx.fill();
    }
  } else if (kind === 'plasma') {
    const pg = tCtx.createRadialGradient(0, 0, radius * 0.12, 0, 0, radius);
    pg.addColorStop(0, 'rgba(6, 18, 28, 0.88)');
    pg.addColorStop(0.55, 'rgba(18, 128, 165, 0.5)');
    pg.addColorStop(0.84, 'rgba(34, 243, 255, 0.42)');
    pg.addColorStop(1, 'rgba(34, 243, 255, 0)');
    tCtx.fillStyle = pg;
    tCtx.beginPath();
    tCtx.arc(0, 0, radius, 0, Math.PI * 2);
    tCtx.fill();

    tCtx.strokeStyle = 'rgba(105, 246, 255, 0.65)';
    tCtx.lineWidth = 1.6;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.sin(x) * 0.3;
      tCtx.beginPath();
      tCtx.moveTo(Math.cos(a) * radius * 0.22, Math.sin(a) * radius * 0.22);
      tCtx.lineTo(Math.cos(a + 0.16) * radius * 0.65, Math.sin(a + 0.16) * radius * 0.65);
      tCtx.lineTo(Math.cos(a - 0.08) * radius * 0.96, Math.sin(a - 0.08) * radius * 0.96);
      tCtx.stroke();
    }
  } else if (kind === 'stump') {
    tCtx.fillStyle = 'rgba(16, 12, 8, 0.65)';
    tCtx.beginPath();
    tCtx.arc(0, 0, radius * 0.95, 0, Math.PI * 2);
    tCtx.fill();
    tCtx.fillStyle = '#4f3620';
    tCtx.strokeStyle = '#1c120a';
    tCtx.lineWidth = 1.5;
    tCtx.beginPath();
    tCtx.arc(0, 0, 5.5, 0, Math.PI * 2);
    tCtx.fill();
    tCtx.stroke();
    tCtx.strokeStyle = '#24180f';
    tCtx.lineWidth = 2;
    tCtx.beginPath();
    tCtx.moveTo(0, 0);
    tCtx.lineTo(radius * 0.9, -radius * 0.35);
    tCtx.moveTo(0, 0);
    tCtx.lineTo(-radius * 0.7, radius * 0.5);
    tCtx.stroke();
  }

  tCtx.restore();
}

export function drawRealTank(
  ctx: CanvasRenderingContext2D,
  hullAngle: number,
  turretAngle: number,
  accentColor: string,
  camoPattern: CanvasPattern | null,
  recoil: number,
  muzzleFlash: number,
  flash: boolean,
  overdrive: boolean,
  antennaSwing: number,
  stridePhase: number,
  scale: number,
  isHero: boolean,
  side: 'player' | 'enemy' = 'player',
  sprites?: SpriteBank | null
): void {
  ctx.save();
  ctx.scale(scale, scale);

  // Subtle neon ground underglow
  const neonColor = side === 'enemy' ? 'rgba(255, 59, 92, 0.32)' : overdrive ? 'rgba(255, 220, 100, 0.52)' : 'rgba(34, 243, 255, 0.34)';
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const ug = ctx.createRadialGradient(0, 0, 8, 0, 0, isHero ? 42 : 34);
  ug.addColorStop(0, neonColor);
  ug.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ug;
  ctx.beginPath();
  ctx.arc(0, 0, isHero ? 42 : 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Dual volumetric headlights sweeping ahead of hull
  ctx.save();
  ctx.rotate(hullAngle);
  ctx.globalCompositeOperation = 'lighter';
  const hlColor = side === 'enemy' ? 'rgba(255, 95, 110, 0.14)' : 'rgba(130, 248, 255, 0.16)';
  for (const hy of [-12, 12]) {
    const hg = ctx.createLinearGradient(22, hy, 88, hy);
    hg.addColorStop(0, hlColor);
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(22, hy - 2.5);
    ctx.lineTo(88, hy - 14);
    ctx.lineTo(88, hy + 14);
    ctx.lineTo(22, hy + 2.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Hero glowing neon tactical command ring
  if (isHero) {
    ctx.strokeStyle = overdrive ? '#ffe57a' : 'rgba(34, 243, 255, 0.85)';
    ctx.lineWidth = overdrive ? 2.8 : 1.8;
    ctx.setLineDash(overdrive ? [] : [10, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // HIGH-RES SPRITE-BACKED ENEMY TANK
  if (side === 'enemy' && sprites?.enemyTank?.ready) {
    const sp = sprites.enemyTank;
    const dw = 68;
    const dh = 68;
    const rec = -recoil * 5;
    // Shadow
    ctx.save();
    ctx.translate(4, 6);
    ctx.rotate(turretAngle);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.roundRect(-28, -19, 56, 38, 5);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.rotate(turretAngle);
    ctx.translate(rec, 0);
    if (flash) ctx.filter = 'brightness(2.1)';
    ctx.drawImage(sp.canvas, -sp.pivotX * dw, -sp.pivotY * dh, dw, dh);
    ctx.filter = 'none';
    if (muzzleFlash > 0.2) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255, 110, 80, ${muzzleFlash})`;
      ctx.beginPath();
      ctx.moveTo(34, 0);
      ctx.lineTo(58, -11 * muzzleFlash);
      ctx.lineTo(68, 0);
      ctx.lineTo(58, 11 * muzzleFlash);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  // HIGH-RES SPRITE-BACKED PLAYER MBT (Separately rotated Hull + Turret!)
  if (side === 'player' && sprites?.tankHull?.ready && sprites?.tankTurret?.ready) {
    const hullSp = sprites.tankHull;
    const turSp = sprites.tankTurret;
    const hw = 68;
    const hh = 68;
    const tw = 74;
    const th = 74;
    const rec = -recoil * 6;

    // Ground contact shadow
    ctx.save();
    ctx.translate(4, 6);
    ctx.rotate(hullAngle);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.roundRect(-30, -21, 60, 42, 6);
    ctx.fill();
    ctx.restore();

    // Hull layer
    ctx.save();
    ctx.rotate(hullAngle);
    if (flash) ctx.filter = 'brightness(2.1)';
    ctx.drawImage(hullSp.canvas, -hullSp.pivotX * hw, -hullSp.pivotY * hh, hw, hh);
    ctx.filter = 'none';
    ctx.restore();

    // Independently rotated Turret layer
    ctx.save();
    ctx.rotate(turretAngle);
    ctx.translate(rec, 0);
    if (flash) ctx.filter = 'brightness(2.1)';
    ctx.drawImage(turSp.canvas, -turSp.pivotX * tw, -turSp.pivotY * th, tw, th);
    ctx.filter = 'none';

    // Blazing cyan-gold rail cannon muzzle flash cone
    if (muzzleFlash > 0.2) {
      ctx.globalCompositeOperation = 'lighter';
      const mg = ctx.createLinearGradient(40, 0, 86, 0);
      mg.addColorStop(0, `rgba(255, 255, 255, ${muzzleFlash})`);
      mg.addColorStop(0.35, `rgba(34, 243, 255, ${muzzleFlash * 0.9})`);
      mg.addColorStop(1, 'rgba(34, 243, 255, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.moveTo(42, 0);
      ctx.lineTo(76, -15 * muzzleFlash);
      ctx.lineTo(88, 0);
      ctx.lineTo(76, 15 * muzzleFlash);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.restore();
    return;
  }

  // Contact shadow (fallback procedural tank while sprites load)
  ctx.save();
  ctx.translate(4, 6);
  ctx.rotate(hullAngle);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.roundRect(-27, -18, 54, 36, 4);
  ctx.fill();
  ctx.restore();

  // HULL
  ctx.save();
  ctx.rotate(hullAngle);

  // Dual wide articulated caterpillar rubber tracks with animated cleats
  const trackShift = (stridePhase * 3) % 6;
  for (const ty of [-18.5, 10.5]) {
    ctx.fillStyle = '#181a19';
    ctx.strokeStyle = '#090a0a';
    ctx.lineWidth = 1.2;
    ctx.fillRect(-25, ty, 50, 8);
    ctx.strokeRect(-25, ty, 50, 8);
    ctx.fillStyle = '#333633';
    for (let tx = -24 + trackShift; tx < 24; tx += 6) {
      ctx.fillRect(tx, ty + 1, 2.2, 6);
    }
    // Exposed steel roadwheel rim glints
    ctx.fillStyle = '#5c605c';
    ctx.fillRect(-24, ty + 3, 2, 2);
    ctx.fillRect(22, ty + 3, 2, 2);
  }

  // Textured armored hull chassis
  ctx.fillStyle = flash ? '#fff6dc' : camoPattern ?? '#4f5940';
  ctx.strokeStyle = '#101412';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(23, -10.5);
  ctx.lineTo(18, -12.5);
  ctx.lineTo(-22, -12.5);
  ctx.lineTo(-24, -9);
  ctx.lineTo(-24, 9);
  ctx.lineTo(-22, 12.5);
  ctx.lineTo(18, 12.5);
  ctx.lineTo(23, 10.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sloped frontal glacis specular highlight
  const glacis = ctx.createLinearGradient(8, -11, 23, 11);
  glacis.addColorStop(0, 'rgba(255,250,235,0.22)');
  glacis.addColorStop(0.5, 'rgba(255,250,235,0.05)');
  glacis.addColorStop(1, 'rgba(0,0,0,0.32)');
  ctx.fillStyle = glacis;
  ctx.fillRect(10, -11, 12, 22);

  // Rear engine deck louver vents & exhaust grilles
  ctx.fillStyle = '#1c201e';
  for (let gx = -21; gx <= -12; gx += 3) {
    ctx.fillRect(gx, -8, 1.8, 16);
  }
  // Dual rear external fuel drums
  ctx.fillStyle = '#2d332d';
  ctx.strokeStyle = '#0d100e';
  ctx.lineWidth = 1;
  ctx.fillRect(-26, -7, 3.5, 5.5);
  ctx.strokeRect(-26, -7, 3.5, 5.5);
  ctx.fillRect(-26, 1.5, 3.5, 5.5);
  ctx.strokeRect(-26, 1.5, 3.5, 5.5);

  // Side reactive armor (ERA) skirt blocks + nation stripe
  ctx.fillStyle = accentColor;
  ctx.fillRect(-2, -12.5, 6, 2.5);
  ctx.fillRect(-2, 10, 6, 2.5);
  ctx.fillStyle = '#29302b';
  for (const bx of [-16, -9, 6, 13]) {
    ctx.fillRect(bx, -13.2, 5.2, 2.4);
    ctx.fillRect(bx, 10.8, 5.2, 2.4);
  }
  ctx.restore();

  // TURRET (Independently rotated to target / cursor!)
  ctx.save();
  ctx.rotate(turretAngle);
  const rec = -recoil * 6;

  // Heavy 120mm smoothbore barrel + thermal sleeve + bore evacuator
  ctx.fillStyle = '#1f2422';
  ctx.strokeStyle = '#0b0e0d';
  ctx.lineWidth = 1.4;
  ctx.fillRect(8 + rec, -3.1, 29, 6.2);
  ctx.strokeRect(8 + rec, -3.1, 29, 6.2);
  // Bore evacuator bulge
  ctx.fillStyle = '#363d3a';
  ctx.fillRect(19 + rec, -4.1, 8, 8.2);
  ctx.strokeRect(19 + rec, -4.1, 8, 8.2);
  // Barrel top specular highlight
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(9 + rec, -2.2, 27, 1.2);
  // Coax .50 cal heavy machine gun barrel beside main gun
  ctx.fillStyle = '#141615';
  ctx.fillRect(10, 4.3, 15, 2.2);

  // Angular composite-armor turret (M1A2 / T-90 hybrid silhouette)
  ctx.fillStyle = flash ? '#fff' : camoPattern ?? '#3e4736';
  ctx.strokeStyle = isHero ? '#f3cf78' : '#101412';
  ctx.lineWidth = isHero ? 1.8 : 1.5;
  ctx.beginPath();
  ctx.moveTo(15, -5.5);
  ctx.lineTo(6, -11.5);
  ctx.lineTo(-14, -10.5);
  ctx.lineTo(-17, -6.5);
  ctx.lineTo(-17, 6.5);
  ctx.lineTo(-14, 10.5);
  ctx.lineTo(6, 11.5);
  ctx.lineTo(15, 5.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Turret roof directional highlight + bustler rack
  const tGrad = ctx.createLinearGradient(-15, -10, 12, 10);
  tGrad.addColorStop(0, 'rgba(255,250,235,0.22)');
  tGrad.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = tGrad;
  ctx.fill();

  // Smoke grenade discharger pods on turret cheeks
  ctx.fillStyle = '#1e2220';
  ctx.fillRect(5, -12, 4, 2.2);
  ctx.fillRect(5, 9.8, 4, 2.2);

  // Commander cupola hatch + gunner sight housing
  ctx.fillStyle = '#252b28';
  ctx.strokeStyle = '#0e1110';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(-4, -3.5, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#384540';
  ctx.fillRect(4, -5.5, 4.5, 3.2);
  ctx.fillStyle = '#73d4ff'; // optics glint
  ctx.fillRect(7.5, -5, 1.3, 2.2);

  // Nation identification turret roof emblem bar
  ctx.fillStyle = accentColor;
  ctx.fillRect(-13, -4.5, 3.5, 9);

  // Swaying whip radio antenna
  ctx.strokeStyle = 'rgba(215, 220, 210, 0.72)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-13, -7);
  ctx.quadraticCurveTo(-18 - antennaSwing * 8, -10, -24 - antennaSwing * 14, -12);
  ctx.stroke();

  // Blazing directional muzzle blast cone on cannon fire
  if (muzzleFlash > 0.2) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255, 232, 160, ${muzzleFlash})`;
    ctx.beginPath();
    ctx.moveTo(36 + rec, 0);
    ctx.lineTo(62 + rec, -12 * muzzleFlash);
    ctx.lineTo(74 + rec, 0);
    ctx.lineTo(62 + rec, 12 * muzzleFlash);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
  ctx.restore();
}

export function drawRealMLRS(
  ctx: CanvasRenderingContext2D,
  hullAngle: number,
  turretAngle: number,
  accentColor: string,
  camoPattern: CanvasPattern | null,
  muzzleFlash: number,
  flash: boolean,
  scale = 1.0
): void {
  ctx.save();
  ctx.scale(scale, scale);

  // Neon ground underglow & headlights
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const ug = ctx.createRadialGradient(0, 0, 8, 0, 0, 42);
  ug.addColorStop(0, 'rgba(34, 243, 255, 0.3)');
  ug.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ug;
  ctx.beginPath();
  ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.rotate(hullAngle);
  ctx.globalCompositeOperation = 'lighter';
  for (const hy of [-9, 9]) {
    const hg = ctx.createLinearGradient(24, hy, 82, hy);
    hg.addColorStop(0, 'rgba(130, 248, 255, 0.2)');
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(24, hy - 2); ctx.lineTo(82, hy - 12); ctx.lineTo(82, hy + 12); ctx.lineTo(24, hy + 2); ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Command ring
  ctx.strokeStyle = 'rgba(34, 243, 255, 0.7)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([8, 5]);
  ctx.beginPath();
  ctx.arc(0, 0, 36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Shadow
  ctx.save();
  ctx.translate(4, 6);
  ctx.rotate(hullAngle);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath();
  ctx.roundRect(-28, -16, 56, 32, 4);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.rotate(hullAngle);
  // 6 heavy off-road armored rubber tires with tread bands
  for (const wx of [-22, -5, 13]) {
    ctx.fillStyle = '#111417';
    ctx.fillRect(wx, -17, 10, 4.8);
    ctx.fillRect(wx, 12.2, 10, 4.8);
    ctx.fillStyle = '#333b42';
    ctx.fillRect(wx + 2, -17, 2, 4.8);
    ctx.fillRect(wx + 6, -17, 2, 4.8);
    ctx.fillRect(wx + 2, 12.2, 2, 4.8);
    ctx.fillRect(wx + 6, 12.2, 2, 4.8);
  }
  // Hydraulic rear stabilizer jacks
  ctx.fillStyle = '#2b343d';
  ctx.fillRect(-28, -14, 4, 28);
  // Armored composite chassis
  ctx.fillStyle = flash ? '#fff6dc' : camoPattern ?? '#232c36';
  ctx.strokeStyle = '#0e141c';
  ctx.lineWidth = 1.8;
  ctx.fillRect(-26, -13, 52, 26);
  ctx.strokeRect(-26, -13, 52, 26);
  // Electric cyan neon skirt strips
  ctx.fillStyle = '#22f3ff';
  ctx.fillRect(-24, -13.2, 48, 1.5);
  ctx.fillRect(-24, 11.7, 48, 1.5);
  // Armored cab + iridescent cyan windshield
  ctx.fillStyle = '#1f2b36';
  ctx.fillRect(10, -11.5, 15, 23);
  ctx.strokeRect(10, -11.5, 15, 23);
  ctx.fillStyle = '#1ad1ff';
  ctx.fillRect(17, -9, 5, 18);
  ctx.fillStyle = accentColor;
  ctx.fillRect(8.5, -13, 3.2, 26);
  ctx.restore();

  // Swiveling dual-bank 12-tube precision missile pod
  ctx.save();
  ctx.rotate(turretAngle);
  ctx.fillStyle = '#1b2229';
  ctx.strokeStyle = '#ff9d3b';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-20, -12, 29, 24, 2);
  ctx.fill();
  ctx.stroke();
  // Top armor rib & cyan rail edge
  ctx.fillStyle = '#33404c';
  ctx.fillRect(-18, -1.5, 24, 3);
  ctx.fillStyle = '#22f3ff';
  ctx.fillRect(-19, -11.5, 26, 1.2);
  ctx.fillRect(-19, 10.3, 26, 1.2);
  for (const ry of [-8, -3.5, 3.5, 8]) {
    ctx.fillStyle = '#0c0f12';
    ctx.fillRect(4, ry - 1.8, 7.5, 3.6);
    ctx.fillStyle = '#ff6b35';
    ctx.fillRect(9.5, ry - 1.2, 2.2, 2.4);
  }
  if (muzzleFlash > 0.22) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const fg = ctx.createRadialGradient(-22, 0, 2, -22, 0, 22 * muzzleFlash);
    fg.addColorStop(0, `rgba(255, 248, 200, ${muzzleFlash})`);
    fg.addColorStop(0.5, `rgba(255, 140, 40, ${muzzleFlash * 0.8})`);
    fg.addColorStop(1, 'rgba(255, 70, 20, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(-22, 0, 22 * muzzleFlash, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  ctx.restore();
}

export function drawNeonShieldDome(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  now: number,
  remainingPct: number
): void {
  const fade = Math.min(1, remainingPct * 2.2);
  ctx.save();
  ctx.translate(x, y);
  ctx.globalCompositeOperation = 'lighter';
  const pulse = 0.78 + Math.sin(now * 0.018) * 0.22;

  // Translucent cyan plasma dome fill
  const g = ctx.createRadialGradient(0, 0, radius * 0.18, 0, 0, radius * 1.06);
  g.addColorStop(0, `rgba(34, 243, 255, ${0.1 * fade})`);
  g.addColorStop(0.62, `rgba(34, 243, 255, ${0.28 * pulse * fade})`);
  g.addColorStop(0.92, `rgba(125, 249, 255, ${0.78 * pulse * fade})`);
  g.addColorStop(1, 'rgba(34, 243, 255, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.06, 0, Math.PI * 2);
  ctx.fill();

  // Inner subtle hex lattice wireframe
  ctx.save();
  ctx.rotate(now * 0.0014);
  ctx.strokeStyle = `rgba(140, 252, 255, ${0.42 * pulse * fade})`;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const px = Math.cos(a) * radius * 0.84;
    const py = Math.sin(a) * radius * 0.84;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  // Outer rotating segmented shield barrier ring
  ctx.save();
  ctx.rotate(-now * 0.0028);
  ctx.strokeStyle = `rgba(180, 254, 255, ${0.95 * pulse * fade})`;
  ctx.lineWidth = 3.0;
  ctx.setLineDash([16, 9]);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Crisp bright outer halo rim
  ctx.strokeStyle = `rgba(34, 243, 255, ${0.65 * fade})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, radius + 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawEmpBeam(
  ctx: CanvasRenderingContext2D,
  beam: EmpBeamEffect,
  now: number
): void {
  const frac = beam.life / beam.maxLife;
  const alpha = Math.max(0, 1 - frac);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Sky-splitting vertical cyan-white orbital ion pillar
  const colW = 28 + (1 - frac) * 58;
  const lg = ctx.createLinearGradient(beam.x - colW, 0, beam.x + colW, 0);
  lg.addColorStop(0, 'rgba(34, 243, 255, 0)');
  lg.addColorStop(0.32, `rgba(34, 243, 255, ${alpha * 0.55})`);
  lg.addColorStop(0.5, `rgba(255, 255, 255, ${alpha * 0.95})`);
  lg.addColorStop(0.68, `rgba(34, 243, 255, ${alpha * 0.55})`);
  lg.addColorStop(1, 'rgba(34, 243, 255, 0)');
  ctx.fillStyle = lg;
  ctx.fillRect(beam.x - colW, 0, colW * 2, beam.y);

  // Expanding supersonic plasma shockwave rings
  ctx.strokeStyle = `rgba(125, 249, 255, ${alpha * 0.95})`;
  ctx.lineWidth = 5 * (1 - frac * 0.6);
  ctx.beginPath();
  ctx.arc(beam.x, beam.y, beam.radius * (0.2 + frac * 0.95), 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.8})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(beam.x, beam.y, beam.radius * (0.1 + frac * 0.62), 0, Math.PI * 2);
  ctx.stroke();

  // Jagged chain-lightning bolts jumping to every EMP-stunned target!
  ctx.strokeStyle = `rgba(170, 252, 255, ${alpha})`;
  ctx.lineWidth = 2.2;
  for (const t of beam.chainTargets) {
    const midX = (beam.x + t.x) / 2 + Math.sin(now * 0.08 + t.x) * 18;
    const midY = (beam.y + t.y) / 2 + Math.cos(now * 0.09 + t.y) * 18;
    ctx.beginPath();
    ctx.moveTo(beam.x, beam.y);
    ctx.lineTo(midX, midY);
    ctx.lineTo(t.x, t.y);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawRealSoldierSquad(
  ctx: CanvasRenderingContext2D,
  u: TacticalUnit,
  baseColor: string
): void {
  const flash = u.hitFlash > 0.15;
  const phase = u.stridePhase ?? 0;
  const crouched = Boolean(u.crouched);
  const role = u.role ?? 'rifle';
  const moving = Math.hypot(u.vx, u.vy) > 10;
  const isAlly = u.side === 'player';
  const neonTrim = isAlly ? '#22f3ff' : '#ff3b5c';

  // Staggered 3-soldier tactical fireteam wedge (scaled 1.24x for crisp real-soldier presence!)
  const soldiers = [
    { ox: 8.5, oy: 0, lead: true },
    { ox: -9, oy: -11.5, lead: false },
    { ox: -9, oy: 11.5, lead: false },
  ];

  ctx.save();
  ctx.scale(1.18, 1.18);

  for (let i = 0; i < soldiers.length; i++) {
    const s = soldiers[i];
    const legSwing = moving ? Math.sin(phase + i * 2.1) * 4.1 : 0;
    const bodyBob = moving ? Math.sin(phase * 2 + i) * 0.45 : 0;

    ctx.save();
    ctx.translate(s.ox, s.oy + bodyBob);

    // Subtle grounded contact shadow
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.ellipse(2, 3.6, crouched ? 7.4 : 6.4, crouched ? 4.8 : 4.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Animated tactical boots/legs striding underneath
    if (!crouched) {
      ctx.fillStyle = '#181a18';
      ctx.beginPath();
      ctx.ellipse(legSwing, -3.1, 2.9, 1.55, 0, 0, Math.PI * 2);
      ctx.ellipse(-legSwing, 3.1, 2.9, 1.55, 0, 0, Math.PI * 2);
      ctx.fill();
      // Knee pad trim
      ctx.fillStyle = '#3c433e';
      ctx.fillRect(legSwing + 0.5, -3.6, 1.4, 1.1);
      ctx.fillRect(-legSwing + 0.5, 2.5, 1.4, 1.1);
    }

    // Tactical rucksack + radio whip antenna on squad leader
    ctx.fillStyle = '#30362e';
    ctx.strokeStyle = '#0d100e';
    ctx.lineWidth = 0.9;
    ctx.fillRect(-7.8, -3.9, 4.2, 7.8);
    ctx.strokeRect(-7.8, -3.9, 4.2, 7.8);
    if (s.lead) {
      ctx.strokeStyle = neonTrim;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-6.2, -2.5);
      ctx.lineTo(-10.5, -4.8 + Math.sin(phase) * 0.9);
      ctx.stroke();
    }

    // Articulated shoulders, arms & plate-carrier vest
    ctx.fillStyle = flash ? '#fff6dc' : baseColor;
    ctx.strokeStyle = '#0b100e';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.ellipse(0, 0, crouched ? 5.2 : 4.5, crouched ? 6.9 : 6.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Shoulder pads & chest armor rig
    ctx.fillStyle = isAlly ? '#283e3c' : '#3d2424';
    ctx.fillRect(-2.1, -4.6, 3.4, 9.2);
    // Arms gripping forward weapon
    ctx.strokeStyle = flash ? '#fff' : baseColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0.8, 4.8);
    ctx.lineTo(5.8, 2.6);
    ctx.moveTo(0.5, -4.2);
    ctx.lineTo(4.2, 0.9);
    ctx.stroke();

    // Role-specific detailed weapon silhouette
    if (role === 'at' && s.lead) {
      // Shoulder-fired RPG-7 launcher + glowing warhead
      ctx.fillStyle = '#3a3f34';
      ctx.fillRect(-8.5, 2.3, 21.5, 3.3);
      ctx.fillStyle = '#222620';
      ctx.fillRect(-10.5, 1.8, 3.2, 4.3); // exhaust bell
      ctx.fillStyle = '#ff5722';
      ctx.beginPath();
      ctx.moveTo(16.8, 3.9);
      ctx.lineTo(12, 1.0);
      ctx.lineTo(12, 6.8);
      ctx.closePath();
      ctx.fill();
    } else if (role === 'mg' && s.lead) {
      // Heavy SAW/PKM bipod MG w/ ammo drum
      ctx.fillStyle = '#222625';
      ctx.fillRect(1.5, 3.2, 3.8, 2.8);
      ctx.strokeStyle = '#181c1a';
      ctx.lineWidth = 2.9;
      ctx.beginPath();
      ctx.moveTo(-2, 2.2);
      ctx.lineTo(16.2, 2.2);
      ctx.stroke();
      ctx.strokeStyle = '#8b999a';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(12.2, 2.2);
      ctx.lineTo(14.6, 5.2);
      ctx.moveTo(12.2, 2.2);
      ctx.lineTo(14.6, -0.8);
      ctx.stroke();
    } else {
      // Modern assault rifle w/ optic & magazine
      ctx.strokeStyle = '#161b18';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(-1.5, 2.2);
      ctx.lineTo(13.2, 1.9);
      ctx.stroke();
      ctx.fillStyle = '#3a4649';
      ctx.fillRect(3.2, 1.1, 3.2, 1.4); // holographic sight
    }

    // Combat Kevlar helmet + visor/NVG faction glint
    ctx.fillStyle = flash ? '#ffffff' : isAlly ? '#394f47' : '#4a3232';
    ctx.strokeStyle = '#090e0c';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(0.4, 0, 4.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Glowing tactical visor / NVG strip across helmet front
    ctx.strokeStyle = neonTrim;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.arc(1.1, 0, 3.2, -0.68, 0.68);
    ctx.stroke();
    // Sunlit top helmet specular glint
    ctx.fillStyle = 'rgba(255,250,232,0.34)';
    ctx.beginPath();
    ctx.arc(1.4, -1.3, 1.35, 0, Math.PI * 2);
    ctx.fill();

    // Directional muzzle flash flame cone!
    if ((u.muzzleFlash ?? 0) > 0.25 && (s.lead || i === 1)) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const tipX = role === 'at' ? 17 : role === 'mg' ? 17 : 13.8;
      const coneLen = role === 'at' ? 16 : role === 'mg' ? 13 : 9.5;
      const mg = ctx.createRadialGradient(tipX, 2, 0.5, tipX + coneLen * 0.4, 2, coneLen);
      mg.addColorStop(0, '#ffffff');
      mg.addColorStop(0.35, role === 'at' ? '#ff8f2e' : '#ffe38a');
      mg.addColorStop(1, 'rgba(255, 110, 20, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.moveTo(tipX - 1, 2);
      ctx.lineTo(tipX + coneLen, -3.2);
      ctx.lineTo(tipX + coneLen, 7.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }
  ctx.restore();
}

export function drawStructure(
  ctx: CanvasRenderingContext2D,
  s: DestructibleStructure,
  accentColor: string,
  now: number
): void {
  ctx.save();
  ctx.translate(s.x, s.y);

  if (s.destroyed) {
    // Smoking blasted ruin
    ctx.fillStyle = '#1c1815';
    ctx.strokeStyle = '#0d0a08';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, s.radius * 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38302a';
    ctx.fillRect(-10, -8, 12, 9);
    ctx.fillRect(3, 1, 9, 8);
    // Flickering residual flame
    const f = 0.7 + Math.sin(now * 0.015 + s.id) * 0.3;
    ctx.fillStyle = `rgba(255, 118, 28, ${f * 0.85})`;
    ctx.beginPath();
    ctx.arc(0, -2, 7 * f, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Contact shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(4, 6, s.radius * 1.1, s.radius * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();

  const flash = s.hitFlash > 0.2;

  if (s.kind === 'bunker') {
    // Sandbag outer perimeter ring with individual tan bags
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.save();
      ctx.translate(Math.cos(a) * (s.radius - 3), Math.sin(a) * (s.radius - 3));
      ctx.rotate(a + Math.PI / 2);
      ctx.fillStyle = i % 2 === 0 ? '#8c7a56' : '#736345';
      ctx.beginPath();
      ctx.roundRect(-5, -3, 10, 6, 3);
      ctx.fill();
      ctx.restore();
    }
    // Reinforced concrete roof slab with bevel lighting
    const roofGrad = ctx.createLinearGradient(-18, -18, 18, 18);
    roofGrad.addColorStop(0, flash ? '#fff4d6' : '#6c6d65');
    roofGrad.addColorStop(1, flash ? '#ffe2b0' : '#3a3d39');
    ctx.fillStyle = roofGrad;
    ctx.strokeStyle = 'rgba(18, 20, 18, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-18, -18, 36, 36, 5);
    ctx.fill();
    ctx.stroke();
    // Firing slit facing enemy
    ctx.fillStyle = '#0e1110';
    ctx.fillRect(s.side === 'player' ? 11 : -17, -10, 6, 20);
    // Low-vis nation roof stripe
    ctx.fillStyle = accentColor;
    ctx.globalAlpha = 0.82;
    ctx.fillRect(-7, -7, 14, 14);
    ctx.globalAlpha = 1;
  } else if (s.kind === 'radar') {
    // Octagonal concrete pad + steel truss bracing
    ctx.fillStyle = '#383b38';
    ctx.strokeStyle = '#181c1a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, s.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(140, 150, 145, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-14, -14); ctx.lineTo(14, 14);
    ctx.moveTo(14, -14); ctx.lineTo(-14, 14);
    ctx.stroke();
    // Rotating parabolic radar dish sweep
    ctx.save();
    ctx.rotate(now * 0.0022 + s.id);
    ctx.strokeStyle = flash ? '#fff' : '#d2d8d6';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, s.radius - 6, -0.78, 0.78);
    ctx.stroke();
    ctx.strokeStyle = '#607068';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(s.radius - 6, 0);
    ctx.stroke();
    ctx.fillStyle = s.side === 'player' ? '#4de09d' : '#ff6852';
    ctx.beginPath();
    ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    // Volatile Fuel Depot — shaded containment berm + 3D cylindrical tanks & pipes
    ctx.fillStyle = 'rgba(38, 33, 28, 0.9)';
    ctx.strokeStyle = '#5c5246';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-22, -20, 44, 40, 4);
    ctx.fill();
    ctx.stroke();
    // Connecting steel manifold pipes
    ctx.strokeStyle = '#6a655e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-10, -14); ctx.lineTo(-10, 14);
    ctx.moveTo(10, -14); ctx.lineTo(10, 14);
    ctx.stroke();
    for (const ty of [-9, 9]) {
      const tankGrad = ctx.createLinearGradient(0, ty - 6.5, 0, ty + 6.5);
      if (flash) {
        tankGrad.addColorStop(0, '#fff7dc');
        tankGrad.addColorStop(1, '#ffb86c');
      } else {
        tankGrad.addColorStop(0, '#b5aea0');
        tankGrad.addColorStop(0.32, '#dcd6c8');
        tankGrad.addColorStop(0.72, '#8b8477');
        tankGrad.addColorStop(1, '#4a453d');
      }
      ctx.fillStyle = tankGrad;
      ctx.strokeStyle = 'rgba(20, 16, 12, 0.8)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-18, ty - 6, 36, 12, 5.5);
      ctx.fill();
      ctx.stroke();
      // Shaded crimson flammable hazard band
      const bandGrad = ctx.createLinearGradient(0, ty - 6, 0, ty + 6);
      bandGrad.addColorStop(0, '#b83226');
      bandGrad.addColorStop(0.35, '#e04f3e');
      bandGrad.addColorStop(1, '#6b1b14');
      ctx.fillStyle = bandGrad;
      ctx.fillRect(-5, ty - 6, 10, 12);
    }
  }

  // HP bar when damaged
  if (s.hp < s.maxHp) {
    const bw = s.radius * 1.9;
    ctx.fillStyle = 'rgba(0,0,0,0.8)';
    ctx.fillRect(-bw / 2, -s.radius - 10, bw, 4);
    ctx.fillStyle = s.side === 'player' ? '#58c996' : '#f0624f';
    ctx.fillRect(-bw / 2, -s.radius - 10, bw * Math.max(0, s.hp / s.maxHp), 4);
  }
  ctx.restore();
}

export function drawTerrainProp(
  ctx: CanvasRenderingContext2D,
  p: TerrainProp,
  biome: BiomeType
): void {
  if (p.destroyed) return;
  ctx.save();
  ctx.translate(p.x, p.y);

  // Soft directional contact shadow melted into soil
  const sg = ctx.createRadialGradient(5, 6, 2, 5, 6, p.radius * 1.35);
  sg.addColorStop(0, 'rgba(0,0,0,0.42)');
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.ellipse(5, 6, p.radius * 1.35, p.radius * 0.95, 0.2, 0, Math.PI * 2);
  ctx.fill();

  if (p.kind === 'tree') {
    const baseDark = biome === 'jungle' ? 'rgba(20, 44, 24, 0.92)' : biome === 'sahara' ? 'rgba(54, 66, 36, 0.88)' : 'rgba(42, 54, 26, 0.88)';
    const midLeaf = biome === 'jungle' ? 'rgba(44, 82, 40, 0.9)' : biome === 'sahara' ? 'rgba(84, 96, 52, 0.88)' : 'rgba(68, 82, 38, 0.9)';
    const sunTip = biome === 'jungle' ? 'rgba(82, 122, 62, 0.72)' : biome === 'sahara' ? 'rgba(130, 134, 72, 0.7)' : 'rgba(116, 122, 58, 0.72)';

    // Irregular overlapping radial leaf canopy puffs (no cartoon black stroke!)
    for (let i = 0; i < 6; i++) {
      const a = p.angle + i * 1.05;
      const dist = p.radius * (i === 0 ? 0.08 : 0.44);
      const cx = Math.cos(a) * dist;
      const cy = Math.sin(a) * dist;
      const cr = p.radius * (i === 0 ? 0.75 : 0.56);
      const g = ctx.createRadialGradient(cx - 3, cy - 3, 1, cx, cy, cr);
      g.addColorStop(0, i < 3 ? sunTip : midLeaf);
      g.addColorStop(0.65, midLeaf);
      g.addColorStop(1, baseDark);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fine speckled leaf highlights
    ctx.fillStyle = 'rgba(182, 186, 108, 0.34)';
    for (let k = 0; k < 10; k++) {
      const ang = p.angle + k * 2.1;
      const rr = p.radius * (0.2 + ((k * 7) % 10) * 0.055);
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * rr - 2, Math.sin(ang) * rr - 2, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Realistic weathered layered boulder outcrop + tiny scree pebbles
    ctx.rotate(p.angle);
    const rg = ctx.createLinearGradient(-p.radius, -p.radius, p.radius, p.radius);
    if (biome === 'sahara') {
      rg.addColorStop(0, '#b59469');
      rg.addColorStop(0.55, '#7e6344');
      rg.addColorStop(1, '#443423');
    } else {
      rg.addColorStop(0, '#8d816f');
      rg.addColorStop(0.52, '#5e5648');
      rg.addColorStop(1, '#2f2b23');
    }
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(-p.radius * 0.92, -p.radius * 0.25);
    ctx.lineTo(-p.radius * 0.38, -p.radius * 0.85);
    ctx.lineTo(p.radius * 0.72, -p.radius * 0.48);
    ctx.lineTo(p.radius * 0.92, p.radius * 0.38);
    ctx.lineTo(p.radius * 0.1, p.radius * 0.82);
    ctx.lineTo(-p.radius * 0.76, p.radius * 0.52);
    ctx.closePath();
    ctx.fill();

    // Sunlit top ridge facet
    ctx.fillStyle = 'rgba(248, 232, 198, 0.2)';
    ctx.beginPath();
    ctx.moveTo(-p.radius * 0.7, -p.radius * 0.18);
    ctx.lineTo(-p.radius * 0.32, -p.radius * 0.76);
    ctx.lineTo(p.radius * 0.52, -p.radius * 0.4);
    ctx.lineTo(-p.radius * 0.12, p.radius * 0.05);
    ctx.closePath();
    ctx.fill();

    // Tiny surrounding scree gravel
    ctx.fillStyle = 'rgba(72, 62, 48, 0.75)';
    ctx.fillRect(p.radius * 0.78, p.radius * 0.58, 3.2, 2.4);
    ctx.fillRect(-p.radius * 1.0, p.radius * 0.2, 2.8, 2.2);
  }
  ctx.restore();
}

export function drawRadarScope(
  ctx: CanvasRenderingContext2D,
  arena: TacticalArenaState,
  cx: number,
  cy: number,
  radius: number,
  now: number
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Outer cyan neon bezel
  ctx.fillStyle = 'rgba(4, 14, 22, 0.92)';
  ctx.strokeStyle = '#22f3ff';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, radius + 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.clip();

  // Concentric range rings & tactical crosshairs
  ctx.strokeStyle = 'rgba(34, 243, 255, 0.24)';
  ctx.lineWidth = 1;
  for (const rFrac of [0.35, 0.7]) {
    ctx.beginPath();
    ctx.arc(0, 0, radius * rFrac, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-radius, 0);
  ctx.lineTo(radius, 0);
  ctx.moveTo(0, -radius);
  ctx.lineTo(0, radius);
  ctx.stroke();

  // Rotating electric cyan-emerald PPI sweep beam
  const sweepAng = (now * 0.0028) % (Math.PI * 2);
  const sweepGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, radius);
  sweepGrad.addColorStop(0, 'rgba(34, 243, 255, 0.42)');
  sweepGrad.addColorStop(1, 'rgba(57, 255, 158, 0.09)');
  ctx.fillStyle = sweepGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, radius, sweepAng - 0.62, sweepAng);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(125, 249, 255, 0.88)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(sweepAng) * radius, Math.sin(sweepAng) * radius);
  ctx.stroke();

  const mapX = (wx: number) => ((wx / ARENA_W) - 0.5) * radius * 1.72;
  const mapY = (wy: number) => ((wy / ARENA_H) - 0.5) * radius * 1.24;

  // Destructible structures (tiny squares)
  for (const s of arena.structures) {
    if (s.destroyed) continue;
    ctx.fillStyle = s.side === 'player' ? '#4de09d' : '#ff6852';
    ctx.fillRect(mapX(s.x) - 2.5, mapY(s.y) - 2.5, 5, 5);
  }

  // Bases
  ctx.fillStyle = '#56e8a4';
  ctx.fillRect(mapX(92) - 3.5, mapY(ARENA_H / 2) - 3.5, 7, 7);
  ctx.fillStyle = '#ff5442';
  ctx.fillRect(mapX(ARENA_W - 92) - 3.5, mapY(ARENA_H / 2) - 3.5, 7, 7);

  // Units blips
  for (const u of arena.units) {
    if (u.koTimer > 0) continue;
    ctx.fillStyle = u.side === 'player' ? '#70ffb8' : '#ff5f4c';
    ctx.beginPath();
    ctx.arc(mapX(u.x), mapY(u.y), u.kind === 'tank' ? 3 : 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Enemy jets / incoming cruise missiles (flashing red triangles!)
  const blink = Math.floor(now / 140) % 2 === 0;
  for (const j of arena.jets) {
    ctx.fillStyle = j.side === 'player' ? '#f5d27a' : blink ? '#ff3824' : '#ffaa44';
    const jx = mapX(j.x);
    const jy = mapY(j.y);
    ctx.beginPath();
    ctx.moveTo(jx, jy - 5);
    ctx.lineTo(jx + 4.5, jy + 3.5);
    ctx.lineTo(jx - 4.5, jy + 3.5);
    ctx.closePath();
    ctx.fill();
  }

  // Player hero glowing gold chevron
  const hx = mapX(arena.hero.x);
  const hy = mapY(arena.hero.y);
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(arena.hero.heading);
  ctx.fillStyle = '#ffe57a';
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -4);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.restore();

  // Crisp cardinal ticks
  ctx.font = '700 9px "Barlow Condensed", sans-serif';
  ctx.fillStyle = '#b4e4c4';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', 0, -radius + 9);
  ctx.fillText('S', 0, radius - 9);
  ctx.fillText('W', -radius + 9, 0);
  ctx.fillText('E', radius - 9, 0);
  ctx.restore();
}
