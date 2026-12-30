import { useEffect, useRef } from 'react';
import { Mountain } from 'lucide-react';
import { getCountryRelief, getCountryResources } from '../game/resourcesAndDiplomacy';
import { getAfricaMapGeometry } from '../game/mapGeometry';

interface CountryReliefPreviewProps {
  countryId: string;
}

/**
 * Renders a photorealistic procedural elevation/hillshade relief map clipped to
 * the exact geographic border polygon of the selected African country.
 */
export function CountryReliefPreview({ countryId }: CountryReliefPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const relief = getCountryRelief(countryId);
  const res = getCountryResources(countryId);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Dark satellite bathymetry background
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 8, w * 0.5, h * 0.5, w * 0.65);
    bg.addColorStop(0, '#10293e');
    bg.addColorStop(1, '#040b14');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle radar lat/lon grid
    ctx.strokeStyle = 'rgba(34, 243, 255, 0.1)';
    ctx.lineWidth = 0.7;
    for (let x = 20; x < w; x += 26) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 16; y < h; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const geom = getAfricaMapGeometry();
    const pc = geom.countriesById[countryId];
    if (!pc) return;

    const [[x0, y0], [x1, y1]] = pc.bounds;
    const bw = Math.max(10, x1 - x0);
    const bh = Math.max(10, y1 - y0);
    const scale = Math.min((w - 28) / bw, (h - 22) / bh);
    const ox = w / 2 - ((x0 + x1) / 2) * scale;
    const oy = h / 2 - ((y0 + y1) / 2) * scale;

    const [lowHex, midHex, highHex] = relief.reliefPalette;
    const parseHex = (hx: string): [number, number, number] => {
      const n = parseInt(hx.replace('#', ''), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };
    const cLow = parseHex(lowHex);
    const cMid = parseHex(midHex);
    const cHigh = parseHex(highHex);

    // Offscreen hillshade DEM texture for crisp topographic relief inside the country
    const dem = document.createElement('canvas');
    dem.width = 160;
    dem.height = 96;
    const dctx = dem.getContext('2d');
    if (dctx) {
      const img = dctx.createImageData(dem.width, dem.height);
      const sd = relief.seed * 0.001;
      const elevAt = (px: number, py: number) => {
        const nx = px * 0.045 + sd;
        const ny = py * 0.045 - sd * 0.7;
        const r1 = Math.sin(nx * 1.4 + Math.cos(ny * 1.2)) * 0.45;
        const r2 = Math.sin(nx * 3.1 - ny * 2.5 + sd) * 0.25;
        const r3 = Math.cos(nx * 6.4 + ny * 5.7) * 0.14;
        const ridge = 1 - Math.abs(Math.sin(nx * 1.9 + ny * 1.6 + sd));
        return Math.max(0, Math.min(1, 0.42 + r1 * 0.4 + r2 * 0.35 + r3 * 0.3 + ridge * 0.22));
      };
      for (let py = 0; py < dem.height; py++) {
        for (let px = 0; px < dem.width; px++) {
          const e = elevAt(px, py);
          const ex = elevAt(px + 1, py);
          const ey = elevAt(px, py + 1);
          // NW solar directional hillshade (Azimuth 315°)
          const slopeX = (e - ex) * 5.8;
          const slopeY = (e - ey) * 5.8;
          const shade = Math.max(0.45, Math.min(1.42, 0.92 + slopeX * 0.68 + slopeY * 0.56));
          let r = 0, g = 0, b = 0;
          if (e < 0.52) {
            const t = e / 0.52;
            r = cLow[0] + (cMid[0] - cLow[0]) * t;
            g = cLow[1] + (cMid[1] - cLow[1]) * t;
            b = cLow[2] + (cMid[2] - cLow[2]) * t;
          } else {
            const t = (e - 0.52) / 0.48;
            r = cMid[0] + (cHigh[0] - cMid[0]) * t;
            g = cMid[1] + (cHigh[1] - cMid[1]) * t;
            b = cMid[2] + (cHigh[2] - cMid[2]) * t;
          }
          // Subtle snow/quartz highlight on high peaks (>3000m)
          if (relief.elevationM > 3200 && e > 0.86) {
            r = r * 0.55 + 242 * 0.45;
            g = g * 0.55 + 246 * 0.45;
            b = b * 0.55 + 250 * 0.45;
          }
          const idx = (py * dem.width + px) * 4;
          img.data[idx] = Math.min(255, Math.max(0, Math.round(r * shade)));
          img.data[idx + 1] = Math.min(255, Math.max(0, Math.round(g * shade)));
          img.data[idx + 2] = Math.min(255, Math.max(0, Math.round(b * shade)));
          img.data[idx + 3] = 255;
        }
      }
      dctx.putImageData(img, 0, 0);
    }

    // Soft coastal/border drop shadow
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#0d1b26';
    ctx.fill(pc.path2D);
    ctx.restore();

    // Clip photorealistic hillshade DEM directly to exact country polygon!
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    ctx.clip(pc.path2D);
    ctx.drawImage(dem, x0 - 4, y0 - 4, bw + 8, bh + 8);

    // Topographic contour lines overlay
    ctx.strokeStyle = 'rgba(255, 245, 210, 0.22)';
    ctx.lineWidth = Math.max(0.6, 0.8 / scale);
    const [cx, cy] = pc.centroid;
    for (let ring = 1; ring <= 4; ring++) {
      ctx.beginPath();
      ctx.ellipse(
        cx - bw * 0.08 + (ring % 2) * 3,
        cy + bh * 0.04,
        bw * 0.09 * ring,
        bh * 0.075 * ring,
        (relief.seed % 3) * 0.4,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }
    ctx.restore();

    // Crisp neon country perimeter stroke
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    ctx.strokeStyle = '#22f3ff';
    ctx.shadowColor = '#22f3ff';
    ctx.shadowBlur = 8;
    ctx.lineWidth = Math.max(1.2, 2.0 / scale);
    ctx.stroke(pc.path2D);

    // Highest peak beacon dot
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(pc.centroid[0], pc.centroid[1], Math.max(2.2, 3.6 / scale), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }, [countryId, relief]);

  return (
    <div className="rounded-md overflow-hidden border border-[#22f3ff]/25 bg-[#040c16] mb-2.5">
      <div className="relative h-[86px] w-full">
        <canvas
          ref={canvasRef}
          width={320}
          height={96}
          className="w-full h-full object-cover"
          aria-label={`Satellite topographic relief map of ${countryId}`}
        />
        <div className="absolute top-1.5 left-2 flex items-center gap-1 bg-black/60 backdrop-blur-xs rounded px-1.5 py-0.5 text-[9px] font-mono-tabular text-[#ffd166]">
          <Mountain className="w-2.5 h-2.5" />
          <span>{relief.peakName} · {relief.elevationM.toLocaleString()}m</span>
        </div>
        <div className="absolute bottom-1 right-2 text-[9px] font-mono-tabular text-[#8eeeff]/90 bg-black/55 rounded px-1.5 py-0.5">
          {relief.terrainLabel}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-px bg-[#22f3ff]/12 text-[10px] font-mono-tabular">
        <div className="bg-[#051120] px-2 py-1 flex items-center justify-between">
          <span className="text-[#94b1c7]">OIL</span>
          <span className="text-[#ffb86b] font-bold">+{res.oil}</span>
        </div>
        <div className="bg-[#051120] px-2 py-1 flex items-center justify-between">
          <span className="text-[#94b1c7]">MIN</span>
          <span className="text-[#7df9ff] font-bold">+{res.minerals}</span>
        </div>
        <div className="bg-[#051120] px-2 py-1 flex items-center justify-between">
          <span className="text-[#94b1c7]">AGR</span>
          <span className="text-[#39ff9e] font-bold">+{res.agriculture}</span>
        </div>
      </div>
    </div>
  );
}
