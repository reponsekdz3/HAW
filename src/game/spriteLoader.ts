/**
 * Loads photorealistic top-down vehicle sprites generated for HAW and strips
 * pure solid white exteriors using an edge flood-fill with soft anti-aliased
 * edge feathering, preserving bright metal specular glints and neon accents.
 */

export interface ProcessedSprite {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  /** Calibrated normalized pivot inside the processed image (0..1) */
  pivotX: number;
  pivotY: number;
  ready: boolean;
}

export interface SpriteBank {
  tankHull: ProcessedSprite | null;
  tankTurret: ProcessedSprite | null;
  fighterJet: ProcessedSprite | null;
  enemyTank: ProcessedSprite | null;
}

const SPRITE_URLS = {
  tankHull: '/src/assets/images/tank_hull_player_1798650461976.jpg',
  tankTurret: '/src/assets/images/tank_turret_player_1798650463571.jpg',
  fighterJet: '/src/assets/images/fighter_jet_player_1798650463592.jpg',
  enemyTank: '/src/assets/images/tank_full_enemy_1798650464107.jpg',
} as const;

export const MLRS_PREVIEW_URL = '/src/assets/images/mlrs_truck_player_1798650464102.jpg';

const cache: Partial<Record<keyof typeof SPRITE_URLS, ProcessedSprite>> = {};
const inflight: Partial<Record<keyof typeof SPRITE_URLS, Promise<ProcessedSprite | null>>> = {};

function removeWhiteExteriorFloodFill(
  img: HTMLImageElement,
  targetMax = 384
): HTMLCanvasElement {
  const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
  const w = aspect >= 1 ? targetMax : Math.round(targetMax * aspect);
  const h = aspect >= 1 ? Math.round(targetMax / aspect) : targetMax;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Sample average corner color (pure white in generated sprites)
  const visited = new Uint8Array(w * h);
  const isBg = new Uint8Array(w * h);
  const stack: number[] = [];

  const isNearWhite = (idx: number): boolean => {
    const p = idx * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    // High luminance & very low saturation = white studio background
    return minC >= 224 && maxC - minC <= 26;
  };

  // Seed flood fill from all 4 edges
  for (let x = 0; x < w; x++) {
    const top = x;
    const bot = (h - 1) * w + x;
    if (isNearWhite(top)) { visited[top] = 1; stack.push(top); }
    if (isNearWhite(bot)) { visited[bot] = 1; stack.push(bot); }
  }
  for (let y = 0; y < h; y++) {
    const left = y * w;
    const right = y * w + (w - 1);
    if (!visited[left] && isNearWhite(left)) { visited[left] = 1; stack.push(left); }
    if (!visited[right] && isNearWhite(right)) { visited[right] = 1; stack.push(right); }
  }

  while (stack.length > 0) {
    const cur = stack.pop()!;
    isBg[cur] = 1;
    const cx = cur % w;
    const cy = (cur - cx) / w;

    if (cx > 0) {
      const n = cur - 1;
      if (!visited[n] && isNearWhite(n)) { visited[n] = 1; stack.push(n); }
    }
    if (cx < w - 1) {
      const n = cur + 1;
      if (!visited[n] && isNearWhite(n)) { visited[n] = 1; stack.push(n); }
    }
    if (cy > 0) {
      const n = cur - w;
      if (!visited[n] && isNearWhite(n)) { visited[n] = 1; stack.push(n); }
    }
    if (cy < h - 1) {
      const n = cur + w;
      if (!visited[n] && isNearWhite(n)) { visited[n] = 1; stack.push(n); }
    }
  }

  // Apply transparent exterior + soft 1px anti-aliased edge feathering to remove white halos
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    if (isBg[i]) {
      data[p + 3] = 0;
      continue;
    }
    const cx = i % w;
    const cy = (i - cx) / w;
    const adjBg =
      (cx > 0 && isBg[i - 1]) ||
      (cx < w - 1 && isBg[i + 1]) ||
      (cy > 0 && isBg[i - w]) ||
      (cy < h - 1 && isBg[i + w]);
    if (adjBg) {
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const lum = (r + g + b) / 3;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (lum > 185 && sat < 35) {
        data[p + 3] = Math.round(Math.max(0, (255 - lum) / 70) * 255);
      } else {
        data[p + 3] = 225;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

function loadOne(
  key: keyof typeof SPRITE_URLS,
  pivotX: number,
  pivotY: number,
  maxDim: number
): Promise<ProcessedSprite | null> {
  if (cache[key]) return Promise.resolve(cache[key]!);
  if (inflight[key]) return inflight[key]!;

  const p = new Promise<ProcessedSprite | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const processed = removeWhiteExteriorFloodFill(img, maxDim);
        const sprite: ProcessedSprite = {
          canvas: processed,
          width: processed.width,
          height: processed.height,
          pivotX,
          pivotY,
          ready: true,
        };
        cache[key] = sprite;
        resolve(sprite);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = SPRITE_URLS[key];
  });

  inflight[key] = p;
  return p;
}

export function preloadBattleSprites(
  onUpdate?: (bank: SpriteBank) => void
): SpriteBank {
  const bank: SpriteBank = {
    tankHull: cache.tankHull ?? null,
    tankTurret: cache.tankTurret ?? null,
    fighterJet: cache.fighterJet ?? null,
    enemyTank: cache.enemyTank ?? null,
  };

  const trigger = () => onUpdate?.({ ...bank });

  // Pivots calibrated to the exact turret ring center & fuselage symmetry line
  void loadOne('tankHull', 0.49, 0.50, 320).then((s) => {
    if (s) { bank.tankHull = s; trigger(); }
  });
  void loadOne('tankTurret', 0.37, 0.50, 320).then((s) => {
    if (s) { bank.tankTurret = s; trigger(); }
  });
  void loadOne('fighterJet', 0.48, 0.47, 360).then((s) => {
    if (s) { bank.fighterJet = s; trigger(); }
  });
  void loadOne('enemyTank', 0.48, 0.50, 320).then((s) => {
    if (s) { bank.enemyTank = s; trigger(); }
  });

  return bank;
}

export function getCachedSpriteBank(): SpriteBank {
  return {
    tankHull: cache.tankHull ?? null,
    tankTurret: cache.tankTurret ?? null,
    fighterJet: cache.fighterJet ?? null,
    enemyTank: cache.enemyTank ?? null,
  };
}
