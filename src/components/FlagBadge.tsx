import type { FlagSpec } from '../game/types';

interface FlagBadgeProps {
  flag: FlagSpec;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  code?: string;
}

function starPath(cx: number, cy: number, rOuter: number, rInner: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? rOuter : rInner;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
  }
  return pts.join(' ');
}

export function FlagBadge({ flag, name, size = 'md', code }: FlagBadgeProps) {
  const dims =
    size === 'sm'
      ? { w: 24, h: 16 }
      : size === 'lg'
        ? { w: 54, h: 36 }
        : { w: 36, h: 24 };

  const c0 = flag.colors[0] ?? '#223344';
  const c1 = flag.colors[1] ?? c0;
  const c2 = flag.colors[2] ?? c1;
  const c3 = flag.colors[3] ?? c0;
  const id = code?.toUpperCase() ?? '';

  // Bespoke high-fidelity flags for iconic African nations
  const renderCustom = () => {
    if (id === 'ZAF') {
      return (
        <>
          <rect x="0" y="0" width="36" height="12" fill="#e03c31" />
          <rect x="0" y="12" width="36" height="12" fill="#001489" />
          <polygon points="0,0 16,12 0,24" fill="#111111" />
          <path d="M0,0 L16,12 L36,12 M0,24 L16,12" stroke="#f4f4f2" strokeWidth="7.4" fill="none" />
          <path d="M0,0 L16,12 L36,12 M0,24 L16,12" stroke="#007749" strokeWidth="4.6" fill="none" />
          <path d="M0,2.5 L12.8,12 L0,21.5" stroke="#ffb81c" strokeWidth="1.9" fill="none" />
        </>
      );
    }
    if (id === 'KEN') {
      return (
        <>
          <rect x="0" y="0" width="36" height="6.8" fill="#151515" />
          <rect x="0" y="6.8" width="36" height="1.6" fill="#f4f4f2" />
          <rect x="0" y="8.4" width="36" height="7.2" fill="#bb0000" />
          <rect x="0" y="15.6" width="36" height="1.6" fill="#f4f4f2" />
          <rect x="0" y="17.2" width="36" height="6.8" fill="#006600" />
          <path d="M13,5 L23,19 M23,5 L13,19" stroke="#f4f4f2" strokeWidth="1.2" />
          <ellipse cx="18" cy="12" rx="3.4" ry="6.2" fill="#bb0000" stroke="#151515" strokeWidth="1" />
          <line x1="18" y1="6.2" x2="18" y2="17.8" stroke="#f4f4f2" strokeWidth="1" />
          <circle cx="18" cy="12" r="1.1" fill="#f4f4f2" />
        </>
      );
    }
    if (id === 'EGY') {
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill="#ce1126" />
          <rect x="0" y="8" width="36" height="8" fill="#f4f1ea" />
          <rect x="0" y="16" width="36" height="8" fill="#151515" />
          {/* Golden Eagle of Saladin crest */}
          <path d="M18,9.2 L15,10.2 L15.8,13.4 L18,14.8 L20.2,13.4 L21,10.2 Z" fill="#c09300" />
          <rect x="17.2" y="10.2" width="1.6" height="3" fill="#f4f1ea" />
        </>
      );
    }
    if (id === 'TUN') {
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#e70013" />
          <circle cx="18" cy="12" r="6.2" fill="#f4f4f2" />
          <circle cx="17.6" cy="12" r="4.1" fill="#e70013" />
          <circle cx="18.9" cy="12" r="3.3" fill="#f4f4f2" />
          <polygon points={starPath(19.9, 12, 2.2, 0.9)} fill="#e70013" />
        </>
      );
    }
    if (id === 'DZA') {
      return (
        <>
          <rect x="0" y="0" width="18" height="24" fill="#006233" />
          <rect x="18" y="0" width="18" height="24" fill="#f4f4f2" />
          <circle cx="18" cy="12" r="5.6" fill="#d21034" />
          <circle cx="19.6" cy="12" r="4.5" fill="#f4f4f2" />
          <path d="M18,6.4 A5.6,5.6 0 0,0 18,17.6 A4.5,4.5 0 0,1 18,6.4" fill="#d21034" />
          <polygon points={starPath(20.6, 12, 2.4, 0.95)} fill="#d21034" />
        </>
      );
    }
    if (id === 'MAR') {
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#c1272d" />
          <polygon
            points={starPath(18, 12, 5.2, 2.1)}
            fill="none"
            stroke="#006233"
            strokeWidth="1.25"
          />
        </>
      );
    }
    if (id === 'AGO') {
      return (
        <>
          <rect x="0" y="0" width="36" height="12" fill="#cc092f" />
          <rect x="0" y="12" width="36" height="12" fill="#151515" />
          <path
            d="M14.5,14.8 A4.8,4.8 0 1,0 19.6,7.4"
            fill="none"
            stroke="#ffcb00"
            strokeWidth="1.6"
          />
          <polygon points={starPath(17.8, 11.4, 2.1, 0.85)} fill="#ffcb00" />
          <line x1="14" y1="15.5" x2="21.5" y2="11" stroke="#ffcb00" strokeWidth="1.3" />
        </>
      );
    }
    if (id === 'MOZ') {
      return (
        <>
          <rect x="0" y="0" width="36" height="7.5" fill="#007168" />
          <rect x="0" y="7.5" width="36" height="1" fill="#f4f4f2" />
          <rect x="0" y="8.5" width="36" height="7" fill="#151515" />
          <rect x="0" y="15.5" width="36" height="1" fill="#f4f4f2" />
          <rect x="0" y="16.5" width="36" height="7.5" fill="#fce100" />
          <polygon points="0,0 14,12 0,24" fill="#d21034" />
          <polygon points={starPath(5.4, 12, 3.2, 1.3)} fill="#fce100" />
        </>
      );
    }
    if (id === 'SDN' || id === 'SSD') {
      return id === 'SDN' ? (
        <>
          <rect x="0" y="0" width="36" height="8" fill="#d21034" />
          <rect x="0" y="8" width="36" height="8" fill="#f4f4f2" />
          <rect x="0" y="16" width="36" height="8" fill="#151515" />
          <polygon points="0,0 13,12 0,24" fill="#007229" />
        </>
      ) : (
        <>
          <rect x="0" y="0" width="36" height="7.2" fill="#151515" />
          <rect x="0" y="7.2" width="36" height="1.2" fill="#f4f4f2" />
          <rect x="0" y="8.4" width="36" height="7.2" fill="#da121a" />
          <rect x="0" y="15.6" width="36" height="1.2" fill="#f4f4f2" />
          <rect x="0" y="16.8" width="36" height="7.2" fill="#078930" />
          <polygon points="0,0 14,12 0,24" fill="#0f47af" />
          <polygon points={starPath(5.3, 12, 3.0, 1.2)} fill="#fcdd09" />
        </>
      );
    }
    if (id === 'DJI') {
      return (
        <>
          <rect x="0" y="0" width="36" height="12" fill="#6ab2e7" />
          <rect x="0" y="12" width="36" height="12" fill="#12ad2b" />
          <polygon points="0,0 15,12 0,24" fill="#f4f4f2" />
          <polygon points={starPath(5.8, 12, 3.1, 1.2)} fill="#d7141a" />
        </>
      );
    }
    if (id === 'ERI') {
      return (
        <>
          <rect x="0" y="0" width="36" height="12" fill="#12ad2b" />
          <rect x="0" y="12" width="36" height="12" fill="#4189dd" />
          <polygon points="0,0 36,12 0,24" fill="#ea0437" />
          <circle cx="8" cy="12" r="4.2" fill="none" stroke="#ffc726" strokeWidth="1.2" />
          <line x1="8" y1="8.8" x2="8" y2="15.2" stroke="#ffc726" strokeWidth="1.1" />
        </>
      );
    }
    if (id === 'GNQ') {
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill="#3e9a00" />
          <rect x="0" y="8" width="36" height="8" fill="#f4f4f2" />
          <rect x="0" y="16" width="36" height="8" fill="#e32118" />
          <polygon points="0,0 10,12 0,24" fill="#0073ce" />
          <rect x="16.5" y="10" width="3" height="4" fill="#a8793e" />
        </>
      );
    }
    if (id === 'CAF') {
      return (
        <>
          <rect x="0" y="0" width="36" height="6" fill="#003082" />
          <rect x="0" y="6" width="36" height="6" fill="#f4f4f2" />
          <rect x="0" y="12" width="36" height="6" fill="#289728" />
          <rect x="0" y="18" width="36" height="6" fill="#ffce00" />
          <rect x="15.5" y="0" width="5" height="24" fill="#d21034" />
          <polygon points={starPath(6, 3, 2.2, 0.9)} fill="#ffce00" />
        </>
      );
    }
    if (id === 'LBR') {
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#bf0a30" />
          {[2.2, 6.6, 11, 15.4, 19.8].map((y) => (
            <rect key={y} x="0" y={y} width="36" height="2.2" fill="#f4f4f2" />
          ))}
          <rect x="0" y="0" width="11" height="11" fill="#002868" />
          <polygon points={starPath(5.5, 5.5, 3.2, 1.3)} fill="#f4f4f2" />
        </>
      );
    }
    if (id === 'TGO') {
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#006a4e" />
          <rect x="0" y="4.8" width="36" height="4.8" fill="#ffce00" />
          <rect x="0" y="14.4" width="36" height="4.8" fill="#ffce00" />
          <rect x="0" y="0" width="14.4" height="14.4" fill="#d21034" />
          <polygon points={starPath(7.2, 7.2, 3.6, 1.4)} fill="#f4f4f2" />
        </>
      );
    }
    if (id === 'ZMB') {
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#198a00" />
          <rect x="24" y="10" width="4" height="14" fill="#de2010" />
          <rect x="28" y="10" width="4" height="14" fill="#151515" />
          <rect x="32" y="10" width="4" height="14" fill="#ef7d00" />
          <path d="M25,6 Q30,3.5 35,6" stroke="#ef7d00" strokeWidth="1.5" fill="none" />
        </>
      );
    }
    if (id === 'NAM') {
      return (
        <>
          <polygon points="0,0 36,0 0,24" fill="#003580" />
          <polygon points="36,0 36,24 0,24" fill="#009543" />
          <path d="M0,24 L36,0" stroke="#f4f4f2" strokeWidth="8.5" />
          <path d="M0,24 L36,0" stroke="#d21034" strokeWidth="5.8" />
          <circle cx="8" cy="7.2" r="2.7" fill="#ffce00" />
        </>
      );
    }
    if (id === 'BWA') {
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#75aadb" />
          <rect x="0" y="8.8" width="36" height="6.4" fill="#f4f4f2" />
          <rect x="0" y="10" width="36" height="4" fill="#151515" />
        </>
      );
    }
    return null;
  };

  const custom = renderCustom();

  return (
    <svg
      width={dims.w}
      height={dims.h}
      viewBox="0 0 36 24"
      role="img"
      aria-label={`${name} flag`}
      className="shrink-0 rounded-[2px] border border-[#22f3ff]/30 shadow-[0_1px_6px_rgba(0,0,0,0.45)]"
    >
      {custom ? (
        custom
      ) : (
        <>
          {flag.layout === 'h-tri' && flag.colors.length === 3 && (
            <>
              <rect x="0" y="0" width="36" height="8" fill={c0} />
              <rect x="0" y="8" width="36" height="8" fill={c1} />
              <rect x="0" y="16" width="36" height="8" fill={c2} />
            </>
          )}
          {flag.layout === 'h-tri' && flag.colors.length === 2 && (
            <>
              <rect x="0" y="0" width="36" height="12" fill={c0} />
              <rect x="0" y="12" width="36" height="12" fill={c1} />
            </>
          )}
          {flag.layout === 'v-tri' && flag.colors.length === 3 && (
            <>
              <rect x="0" y="0" width="12" height="24" fill={c0} />
              <rect x="12" y="0" width="12" height="24" fill={c1} />
              <rect x="24" y="0" width="12" height="24" fill={c2} />
            </>
          )}
          {flag.layout === 'v-tri' && flag.colors.length === 2 && (
            <>
              <rect x="0" y="0" width="18" height="24" fill={c0} />
              <rect x="18" y="0" width="18" height="24" fill={c1} />
            </>
          )}
          {flag.layout === 'h-stripes' && (
            <>
              <rect x="0" y="0" width="36" height="6" fill={c0} />
              <rect x="0" y="6" width="36" height="6" fill={c1} />
              <rect x="0" y="12" width="36" height="6" fill={c2} />
              <rect x="0" y="18" width="36" height="6" fill={c3} />
            </>
          )}
          {flag.layout === 'diag' && (
            <>
              <rect x="0" y="0" width="36" height="24" fill={c0} />
              <polygon points="0,24 36,0 36,24" fill={c2} />
              <polygon points="0,24 28,0 36,0 8,24" fill={c1} />
            </>
          )}
          {flag.layout === 'cross' && (
            <>
              <rect x="0" y="0" width="36" height="24" fill={c0} />
              <polygon points="0,0 18,12 0,24" fill={c2} />
              <polygon points="36,0 18,12 36,24" fill={c1} />
              <path d="M0,0 L36,24 M36,0 L0,24" stroke="#f4f1ea" strokeWidth="3.2" />
              <path d="M0,12 L36,12" stroke={flag.accent ?? '#151515'} strokeWidth="2.2" />
            </>
          )}
          {flag.layout === 'canton' && (
            <>
              <rect x="0" y="0" width="14" height="24" fill={c0} />
              <rect x="14" y="0" width="22" height="12" fill={c1} />
              <rect x="14" y="12" width="22" height="12" fill={c2} />
            </>
          )}
          {flag.layout === 'solid' && <rect x="0" y="0" width="36" height="24" fill={c0} />}

          {flag.symbol === 'star' && (
            <polygon points={starPath(18, 12, 4.4, 1.8)} fill={flag.accent ?? '#fcd116'} />
          )}
          {flag.symbol === 'circle' && (
            <circle cx="18" cy="12" r="4" fill={flag.accent ?? '#fcd116'} />
          )}
          {flag.symbol === 'crescent' && (
            <>
              <circle cx="18" cy="12" r="4.8" fill={flag.accent ?? '#f4f4f0'} />
              <circle cx="19.6" cy="12" r="3.9" fill={c1 || c0} />
            </>
          )}
          {flag.symbol === 'diamond' && (
            <polygon points="18,6.5 23.5,12 18,17.5 12.5,12" fill={flag.accent ?? '#fcd116'} />
          )}
          {flag.symbol === 'bar' && (
            <rect x="15.5" y="0" width="5" height="24" fill={flag.accent ?? '#d21034'} />
          )}
        </>
      )}
      {/* Subtle satin cloth bevel sheen */}
      <rect x="0" y="0" width="36" height="24" fill="url(#flagSheen)" opacity="0.16" />
      <defs>
        <linearGradient id="flagSheen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.6" />
          <stop offset="48%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.65" />
        </linearGradient>
      </defs>
    </svg>
  );
}
