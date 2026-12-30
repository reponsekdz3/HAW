import { useRef, useState } from 'react';
import {
  Database,
  Lightbulb,
  Play,
  Shield,
  Sparkles,
  User,
} from 'lucide-react';
import { COUNTRIES_BY_ID } from '../game/africaData';
import type { CampaignState } from '../game/types';
import { useFirebase } from '../firebase/FirebaseProvider';
import { AfricaMapCanvas, type MapBurstRequest } from './AfricaMapCanvas';
import { CountryReliefPreview } from './CountryReliefPreview';
import { FlagBadge } from './FlagBadge';

interface TitleScreenProps {
  bestScore: number;
  wins: number;
  featuredNationId?: string;
  onStartSelect: () => void;
  onQuickSkirmish: (nationId: string) => void;
  onOpenAuth: () => void;
  onOpenFeedback: () => void;
  onOpenArchive: () => void;
  onOpenAdmin: () => void;
}

export function TitleScreen({
  bestScore,
  wins,
  featuredNationId = 'NGA',
  onStartSelect,
  onQuickSkirmish,
  onOpenAuth,
  onOpenFeedback,
  onOpenArchive,
  onOpenAdmin,
}: TitleScreenProps) {
  const { user, profile, appConfig, isSuperAdmin } = useFirebase();
  const [previewId, setPreviewId] = useState<string>(
    COUNTRIES_BY_ID[featuredNationId] ? featuredNationId : 'NGA'
  );
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const emptyCampaignRef = useRef<CampaignState | null>(null);
  const emptyBurstRef = useRef<MapBurstRequest[]>([]);
  const previewDef = COUNTRIES_BY_ID[previewId] ?? COUNTRIES_BY_ID.NGA;

  const bannerColors =
    appConfig.bannerTone === 'alert'
      ? 'border-[#ff3b5c]/50 bg-[#2a0710]/85 text-[#ffb4c2]'
      : appConfig.bannerTone === 'warning'
      ? 'border-[#ff9d2e]/50 bg-[#281805]/85 text-[#ffd59e]'
      : appConfig.bannerTone === 'info'
      ? 'border-[#22f3ff]/45 bg-[#041827]/85 text-[#9bf5ff]'
      : 'border-[#ffd166]/45 bg-[#201604]/85 text-[#ffe6a3]';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#040c14]">
      {/* Live Interactive Topographic Relief Map of Africa */}
      <div className="absolute inset-0">
        <AfricaMapCanvas
          mode="landing"
          campaignRef={emptyCampaignRef}
          selectedCountryId={previewId}
          targetCountryId={null}
          playerPreviewId={previewId}
          hoveredCountryId={hoveredId}
          burstQueueRef={emptyBurstRef}
          resetViewSignal={0}
          zoomSignal={{ id: 0, delta: 1 }}
          onHoverCountry={setHoveredId}
          onSelectCountry={(id) => {
            if (id) setPreviewId(id);
          }}
          onAttackTarget={() => {}}
        />
      </div>

      {/* Measured left scrim for crisp HAW branding while Africa glows interactively on the right */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#040b14]/94 via-[#040b14]/65 to-[#040b14]/15"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#040b14]/92 to-transparent"
      />

      {/* Top Navigation & Brand Utility Bar */}
      <header className="relative z-20 px-4 sm:px-8 pt-3 sm:pt-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-gradient-to-br from-[#22f3ff] to-[#ffd166] flex items-center justify-center shadow-[0_0_16px_rgba(34,243,255,0.45)]">
            <span className="font-display text-xs font-extrabold text-[#040b14]">H</span>
          </div>
          <div className="leading-tight">
            <div className="font-display text-sm font-bold tracking-[0.14em] text-[#eef7ff]">
              HAW
            </div>
            <div className="text-[10px] font-condensed tracking-[0.16em] uppercase text-[#7df9ff]">
              How Africa Wished
            </div>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            onClick={onOpenFeedback}
            className="war-btn-ghost rounded px-2.5 sm:px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5"
          >
            <Lightbulb className="w-3.5 h-3.5 text-[#ffd166]" />
            <span className="hidden sm:inline">Feedback &amp; Ideas</span>
            <span className="sm:hidden">Ideas</span>
          </button>
          <button
            onClick={onOpenArchive}
            className="war-btn-emp rounded px-2.5 sm:px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5"
          >
            <Database className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">War Archive</span>
            <span className="sm:hidden">Archive</span>
          </button>
          {isSuperAdmin && (
            <button
              onClick={onOpenAdmin}
              className="war-btn-neon-gold rounded px-2.5 sm:px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Admin</span>
            </button>
          )}
          <button
            onClick={onOpenAuth}
            className="war-panel rounded px-2.5 sm:px-3 py-1.5 text-[11px] font-bold text-[#eef7ff] border border-[#22f3ff]/35 hover:border-[#22f3ff] flex items-center gap-1.5"
          >
            <User className="w-3.5 h-3.5 text-[#22f3ff]" />
            <span className="max-w-[110px] truncate">
              {user ? profile?.callsign || user.displayName?.split(' ')[0] || 'Profile' : 'Sign In'}
            </span>
          </button>
        </nav>
      </header>

      {/* Live Super Admin Announcement Banner */}
      {appConfig.bannerEnabled && appConfig.bannerText && (
        <div className="relative z-20 px-4 sm:px-8 mt-2.5 max-w-[760px]">
          <div className={`rounded-md border px-3 py-1.5 text-[11px] flex items-center gap-2 backdrop-blur-sm ${bannerColors}`}>
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate sm:whitespace-normal">{appConfig.bannerText}</span>
          </div>
        </div>
      )}

      {/* Main Content Grid */}
      <main className="relative z-10 h-[calc(100%-88px)] flex flex-col justify-between px-5 sm:px-10 py-6 sm:py-8 pointer-events-none">
        <div className="my-auto max-w-[540px] pointer-events-auto">
          <div className="flex items-center gap-2.5 text-[11px] tracking-[0.2em] text-[#7df9ff] font-condensed uppercase mb-2">
            <span>51 African Nations · Live Relief Map</span>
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

          <svg
            viewBox="0 0 540 156"
            className="w-full max-w-[430px] sm:max-w-[480px] h-auto mb-3 overflow-visible"
            role="img"
            aria-label="HAW — How Africa Wished"
          >
            <defs>
              <linearGradient id="hawGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#7df9ff" />
                <stop offset="52%" stopColor="#ffffff" />
                <stop offset="100%" stopColor="#ffd166" />
              </linearGradient>
              <filter id="hawGlow" x="-15%" y="-20%" width="130%" height="140%">
                <feGaussianBlur stdDeviation="4.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <text
              x="0"
              y="102"
              fill="url(#hawGrad)"
              filter="url(#hawGlow)"
              fontFamily="'Cinzel', Georgia, serif"
              fontSize="102"
              fontWeight="800"
              letterSpacing="12"
            >
              HAW
            </text>
            <text
              x="4"
              y="138"
              fill="#7df9ff"
              fontFamily="'Barlow Condensed', sans-serif"
              fontSize="25"
              fontWeight="700"
              letterSpacing="9"
            >
              HOW AFRICA WISHED
            </text>
            <line x1="2" y1="150" x2="410" y2="150" stroke="#22f3ff" strokeWidth="1.2" strokeOpacity="0.55" />
          </svg>

          <p className="text-xs sm:text-sm leading-relaxed text-[#c6dced] max-w-[48ch] mb-5">
            Command any nation on Africa&apos;s real topographic relief map. Manage oil, minerals,
            agriculture, and military budgets, forge diplomatic alliances, or deploy stealth jets,
            main battle tanks, MLRS rockets, and orbital EMP strikes across any border.
          </p>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3.5 mb-5">
            <button
              data-start="true"
              onClick={onStartSelect}
              className="war-btn-primary rounded px-6 sm:px-8 py-3 text-xs sm:text-sm font-bold tracking-[0.12em] uppercase flex items-center gap-2"
            >
              <Play className="w-4 h-4" />
              <span>Select Country</span>
            </button>
            <button
              onClick={() => onQuickSkirmish(previewId)}
              className="war-btn-neon-gold rounded px-5 py-3 text-xs sm:text-sm font-bold tracking-[0.08em] uppercase"
            >
              Command {previewDef.shortName}
            </button>
          </div>

          {/* Interactive Selected Nation Satellite Relief Preview Card */}
          <div className="war-panel rounded-lg p-3 max-w-[360px] border border-[#22f3ff]/30">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <FlagBadge flag={previewDef.flag} name={previewDef.name} code={previewDef.id} size="md" />
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold text-[#eef7ff] truncate">
                    {previewDef.name}
                  </div>
                  <div className="text-[10px] text-[#8ea9bf] truncate">
                    Click any country on the map · {previewDef.capital}
                  </div>
                </div>
              </div>
              <div className="text-right font-mono-tabular text-[10px] shrink-0">
                <div className="text-[#ffe08a] font-bold">{previewDef.baseTroops} TR</div>
                <div className="text-[#7df9ff]">{previewDef.baseAir} AIR</div>
              </div>
            </div>
            <CountryReliefPreview countryId={previewDef.id} />
          </div>
        </div>

        {/* Bottom quick-hint strip */}
        <div className="text-[10px] sm:text-xs text-[#7e9db5] tracking-wide font-mono-tabular truncate">
          {hoveredId && COUNTRIES_BY_ID[hoveredId]
            ? `Hovering: ${COUNTRIES_BY_ID[hoveredId].name} (${COUNTRIES_BY_ID[hoveredId].capital}) · Click to inspect relief & launch campaign`
            : 'Interactive Map · Pan/Zoom · Click any nation to preview terrain relief · Full mobile touch controls'}
        </div>
      </main>
    </div>
  );
}
