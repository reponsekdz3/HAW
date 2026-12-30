import type { EndRunSnapshot } from '../game/types';
import { COUNTRIES_BY_ID } from '../game/africaData';
import { FlagBadge } from './FlagBadge';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

export function PauseModal({ onResume, onRestart, onTitle }: PauseModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Campaign Paused"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/68 p-4"
    >
      <div className="war-panel rounded-md w-full max-w-[380px] p-6 text-center">
        <h2 className="font-display text-3xl font-bold tracking-wider text-[#f3d184] mb-2">
          PAUSED
        </h2>
        <p className="text-sm text-[#b4ab97] mb-6">
          Continental operations are halted.
        </p>
        <div className="flex flex-col gap-2.5">
          <button
            onClick={onResume}
            className="war-btn-primary w-full py-2.5 rounded text-sm font-bold uppercase tracking-wider"
          >
            Resume Command
          </button>
          <button
            onClick={onRestart}
            className="war-btn-ghost w-full py-2.5 rounded text-sm font-semibold"
          >
            Restart Campaign
          </button>
          <button
            onClick={onTitle}
            className="war-btn-ghost w-full py-2.5 rounded text-sm font-semibold text-[#c5bca8]"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}

interface GameOverModalProps {
  snapshot: EndRunSnapshot;
  onPlayAgain: () => void;
  onSelectNation: () => void;
  onOpenArchive?: () => void;
}

export function GameOverModal({
  snapshot,
  onPlayAgain,
  onSelectNation,
  onOpenArchive,
}: GameOverModalProps) {
  const isWin = snapshot.outcome === 'victory';
  const def = COUNTRIES_BY_ID[snapshot.playerNationId];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isWin ? 'Continental Victory' : 'Campaign Defeat'}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/74 p-4"
    >
      <div className="war-panel rounded-md w-full max-w-[440px] p-7 text-center">
        {def && (
          <div className="flex justify-center mb-3">
            <FlagBadge flag={def.flag} name={def.name} code={def.id} size="lg" />
          </div>
        )}
        <h2
          className={`font-display text-3xl font-bold tracking-wider mb-1 ${
            isWin ? 'text-[#f3cf78]' : 'text-[#ef7062]'
          }`}
        >
          {isWin ? 'VICTORY' : 'DEFEAT'}
        </h2>
        <div className="text-xs tracking-[0.16em] uppercase text-[#a69f8f] font-condensed mb-5">
          {snapshot.playerNationName} · {snapshot.rank}
        </div>

        <div className="grid grid-cols-3 gap-2.5 py-3.5 border-y border-[#efe8d8]/12 mb-6">
          <div>
            <div className="text-[10px] font-condensed tracking-wider text-[#9c9684]">
              TERRITORIES
            </div>
            <div className="font-mono-tabular text-lg font-semibold text-[#efe8d8]">
              {snapshot.territoriesHeld}/{snapshot.totalTerritories}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-condensed tracking-wider text-[#9c9684]">
              BATTLES WON
            </div>
            <div className="font-mono-tabular text-lg font-semibold text-[#5fd39f]">
              {snapshot.battlesWon}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-condensed tracking-wider text-[#9c9684]">
              SCORE / BEST
            </div>
            <div className="font-mono-tabular text-lg font-semibold text-[#f0c767]">
              {snapshot.score}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            data-start="true"
            onClick={onPlayAgain}
            className="war-btn-primary flex-1 py-2.5 rounded text-sm font-bold uppercase tracking-wider"
          >
            Play Again
          </button>
          <button
            onClick={onSelectNation}
            className="war-btn-ghost flex-1 py-2.5 rounded text-sm font-semibold"
          >
            Change Nation
          </button>
        </div>
        {onOpenArchive && (
          <button
            onClick={onOpenArchive}
            className="war-btn-emp w-full mt-2.5 py-2 rounded text-xs font-bold uppercase tracking-wider"
          >
            Open War Damage Archive
          </button>
        )}
      </div>
    </div>
  );
}
