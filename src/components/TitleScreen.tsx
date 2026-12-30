import { TITLE_ART_URL } from '../game/types';

interface TitleScreenProps {
  bestScore: number;
  wins: number;
  onStartSelect: () => void;
  onQuickSkirmish: () => void;
}

export function TitleScreen({
  bestScore,
  wins,
  onStartSelect,
  onQuickSkirmish,
}: TitleScreenProps) {
  return (
    <div className="relative w-full h-full overflow-hidden bg-[#040911]">
      {/* Generated full-bleed cinematic HAW neon war-room key art */}
      <img
        src={TITLE_ART_URL}
        alt="HAW tactical command room overlooking a glowing holographic map of Africa with stealth jets and tanks"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-center"
      />

      {/* Measured left-side scrim so title lockup is razor-sharp while Africa hologram blazes on the right */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-[#040911]/95 via-[#040911]/62 to-transparent"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#040911]/90 to-transparent"
      />

      {/* Left-third HAW Neon Title Lockup & Actions */}
      <main className="relative z-10 h-full flex flex-col justify-between px-8 py-10 sm:px-14 sm:py-12 max-w-[740px]">
        <div className="flex items-center gap-3 text-xs tracking-[0.22em] text-[#7df9ff] font-condensed uppercase">
          <span>Continental Neon Grand Strategy</span>
          {bestScore > 0 && (
            <>
              <span aria-hidden="true" className="text-[#4a6a80]">·</span>
              <span className="font-mono-tabular text-[#ffe08a]">Best {bestScore}</span>
            </>
          )}
          {wins > 0 && (
            <>
              <span aria-hidden="true" className="text-[#4a6a80]">·</span>
              <span className="font-mono-tabular text-[#39ff9e]">{wins} Wins</span>
            </>
          )}
        </div>

        <div>
          {/* Bespoke Glowing Neon SVG Title Emblem: HAW — How Africa Wished */}
          <svg
            viewBox="0 0 540 168"
            className="w-full max-w-[500px] h-auto mb-5 overflow-visible"
            role="img"
            aria-label="HAW — How Africa Wished"
          >
            <defs>
              <linearGradient id="hawGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#7df9ff" />
                <stop offset="55%" stopColor="#ffffff" />
                <stop offset="100%" stopColor="#ffd166" />
              </linearGradient>
              <filter id="hawGlow" x="-15%" y="-20%" width="130%" height="140%">
                <feGaussianBlur stdDeviation="5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <g fill="none" stroke="#22f3ff" strokeWidth="1.8" opacity="0.9">
              <line x1="2" y1="16" x2="86" y2="16" />
              <polygon points="94,16 102,11 110,16 102,21" fill="#22f3ff" />
              <line x1="118" y1="16" x2="290" y2="16" stroke="#ffd166" strokeOpacity="0.55" />
            </g>
            <text
              x="0"
              y="108"
              fill="url(#hawGrad)"
              filter="url(#hawGlow)"
              fontFamily="'Cinzel', Georgia, serif"
              fontSize="104"
              fontWeight="800"
              letterSpacing="14"
            >
              HAW
            </text>
            <text
              x="4"
              y="144"
              fill="#7df9ff"
              fontFamily="'Barlow Condensed', sans-serif"
              fontSize="26"
              fontWeight="700"
              letterSpacing="9.5"
            >
              HOW AFRICA WISHED
            </text>
            <line x1="2" y1="158" x2="430" y2="158" stroke="#22f3ff" strokeWidth="1.2" strokeOpacity="0.55" />
          </svg>

          <p className="text-[15px] leading-relaxed text-[#c6dced] max-w-[44ch] mb-8">
            Lead any African nation with next-gen stealth fighter jets, rail-cannon main battle tanks,
            active energy shields, and orbital EMP strikes across a live continental war map.
          </p>

          <div className="flex flex-wrap items-center gap-3.5">
            <button
              data-start="true"
              onClick={onStartSelect}
              className="war-btn-primary rounded px-8 py-3.5 text-sm font-bold tracking-[0.14em] uppercase whitespace-nowrap shrink-0"
            >
              Select Country
            </button>
            <button
              onClick={onQuickSkirmish}
              className="war-btn-neon-gold rounded px-6 py-3.5 text-sm font-bold tracking-[0.08em] uppercase whitespace-nowrap shrink-0"
            >
              Quick Start
            </button>
          </div>
        </div>

        {/* Single-line neon control hint */}
        <div className="text-xs text-[#7e9db5] tracking-wide font-mono-tabular whitespace-nowrap">
          WASD Move · LMB/Space Fire · F MG · E Strike · V Shield/Flares · G Orbital EMP · Q Vehicle
        </div>
      </main>
    </div>
  );
}
