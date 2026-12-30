import type { FlagSpec } from '../game/types';

interface FlagBadgeProps {
  flag: FlagSpec;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}

export function FlagBadge({ flag, name, size = 'md' }: FlagBadgeProps) {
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

  return (
    <svg
      width={dims.w}
      height={dims.h}
      viewBox="0 0 36 24"
      role="img"
      aria-label={`${name} flag`}
      className="shrink-0 rounded-[2px] border border-[#efe8d8]/25 shadow-sm"
    >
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
        <polygon
          points="18,8 19.3,11.6 23,11.6 20,13.7 21.1,17.2 18,15.1 14.9,17.2 16,13.7 13,11.6 16.7,11.6"
          fill={flag.accent ?? '#fcd116'}
        />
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
    </svg>
  );
}
