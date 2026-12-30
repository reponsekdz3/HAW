import { useEffect, useMemo, useRef, useState } from 'react';
import { AFRICA_COUNTRIES, COUNTRIES_BY_ID } from '../game/africaData';
import {
  calculateWinOdds,
  getAttackableTargets,
} from '../game/simulation';
import { preloadBattleSprites, type SpriteBank } from '../game/spriteLoader';
import type {
  ActiveAssault,
  CampaignState,
  DifficultyLevel,
  SubRegion,
} from '../game/types';
import { UPGRADE_COSTS, WEAPON_LOADOUTS, type PlayerWeaponId } from '../game/types';
import { drawRealMLRS } from './battleTextures';
import { FlagBadge } from './FlagBadge';

interface CountryInspectorProps {
  mode: 'selecting' | 'playing';
  campaign: CampaignState | null;
  selectedId: string | null;
  difficulty: DifficultyLevel;
  selectedWeapon: PlayerWeaponId;
  onSelectWeapon: (weapon: PlayerWeaponId) => void;
  onChangeDifficulty: (d: DifficultyLevel) => void;
  onSelectNation: (id: string) => void;
  onStartCampaign: (nationId: string) => void;
  onAttack: (fromId: string, toId: string) => void;
  onUpgrade: (countryId: string, kind: 'fort' | 'factory' | 'airbase' | 'reinforce') => void;
  onAirstrike: (targetCountryId: string) => void;
  onEnterBattle: (assault: ActiveAssault) => void;
}

function WeaponSilhouette({ id, active }: { id: PlayerWeaponId; active: boolean }) {
  const cRef = useRef<HTMLCanvasElement | null>(null);
  const [bank, setBank] = useState<SpriteBank>(() => preloadBattleSprites((b) => setBank(b)));

  useEffect(() => {
    const c = cRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const w = c.width;
    const h = c.height;
    ctx.clearRect(0, 0, w, h);

    if (active) {
      const g = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w * 0.45);
      g.addColorStop(0, 'rgba(34, 243, 255, 0.28)');
      g.addColorStop(1, 'rgba(34, 243, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    if (id === 'jet' && bank.fighterJet) {
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.drawImage(bank.fighterJet.canvas, -34, -34, 68, 68);
      ctx.restore();
      return;
    }

    if (id === 'tank' && bank.tankHull && bank.tankTurret) {
      ctx.save();
      ctx.translate(w / 2 - 4, h / 2);
      const dw = 66;
      const dh = 66;
      ctx.drawImage(
        bank.tankHull.canvas,
        -bank.tankHull.pivotX * dw,
        -bank.tankHull.pivotY * dh,
        dw,
        dh
      );
      ctx.drawImage(
        bank.tankTurret.canvas,
        -bank.tankTurret.pivotX * dw * 1.02,
        -bank.tankTurret.pivotY * dh * 1.02,
        dw * 1.02,
        dh * 1.02
      );
      ctx.restore();
      return;
    }

    // Crisp fallback silhouette (and neon top-down MLRS preview)
    ctx.save();
    ctx.translate(w / 2, h / 2);
    if (id === 'mlrs') {
      drawRealMLRS(ctx, 0, -0.05, active ? '#22f3ff' : '#ffd166', null, active ? 0.35 : 0, false, 0.72);
      ctx.restore();
      return;
    } else if (id === 'jet') {
      ctx.fillStyle = '#223344';
      ctx.strokeStyle = active ? '#22f3ff' : '#6a8ba6';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(28, 0); ctx.lineTo(-14, -22); ctx.lineTo(-10, 0); ctx.lineTo(-14, 22); ctx.closePath();
      ctx.fill(); ctx.stroke();
    } else {
      ctx.fillStyle = '#22332d';
      ctx.strokeStyle = active ? '#22f3ff' : '#6a8ba6';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-24, -14, 48, 28); ctx.strokeRect(-24, -14, 48, 28);
      ctx.fillRect(2, -3, 28, 6);
    }
    ctx.restore();
  }, [id, active, bank]);

  return (
    <div className="relative w-full h-11 rounded overflow-hidden bg-[#040c16] border border-[#22f3ff]/15 flex items-center justify-center">
      <canvas ref={cRef} width={112} height={56} className="w-full h-full object-contain" />
    </div>
  );
}

const REGIONS: Array<'All' | SubRegion> = [
  'All',
  'North Africa',
  'West Africa',
  'Central Africa',
  'East Africa',
  'Southern Africa',
];

export function CountryInspector({
  mode,
  campaign,
  selectedId,
  difficulty,
  selectedWeapon,
  onSelectWeapon,
  onChangeDifficulty,
  onSelectNation,
  onStartCampaign,
  onAttack,
  onUpgrade,
  onAirstrike,
  onEnterBattle,
}: CountryInspectorProps) {
  const [regionFilter, setRegionFilter] = useState<'All' | SubRegion>('All');
  const [search, setSearch] = useState('');

  const filteredNations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return AFRICA_COUNTRIES.filter((c) => {
      if (regionFilter !== 'All' && c.region !== regionFilter) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.capital.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    }).sort((a, b) => b.baseTroops - a.baseTroops);
  }, [regionFilter, search]);

  const activeDef = selectedId ? COUNTRIES_BY_ID[selectedId] : AFRICA_COUNTRIES[0];

  if (mode === 'selecting') {
    const activeWeapon =
      WEAPON_LOADOUTS.find((w) => w.id === selectedWeapon) ?? WEAPON_LOADOUTS[0];
    return (
      <aside className="pointer-events-auto war-panel rounded-md w-full max-w-[366px] max-h-[calc(100vh-112px)] flex flex-col overflow-hidden">
        {/* Selected Nation Hero Preview */}
        <div className="p-3.5 border-b border-[#22f3ff]/20">
          <div className="flex items-center gap-3 mb-2.5">
            <FlagBadge flag={activeDef.flag} name={activeDef.name} size="lg" />
            <div className="min-w-0">
              <h2 className="font-display text-xl font-bold leading-tight text-[#eef7ff] truncate">
                {activeDef.name}
              </h2>
              <div className="text-xs text-[#8ea9bf]">
                {activeDef.capital} · {activeDef.region}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 text-center py-2 border-y border-[#22f3ff]/15 mb-2.5">
            <div>
              <div className="text-[10px] text-[#7ea1bc] font-condensed tracking-wider">TROOPS</div>
              <div className="font-mono-tabular text-sm font-semibold text-[#eef7ff]">{activeDef.baseTroops}</div>
            </div>
            <div>
              <div className="text-[10px] text-[#7ea1bc] font-condensed tracking-wider">ARMOR</div>
              <div className="font-mono-tabular text-sm font-semibold text-[#ffe08a]">{activeDef.baseArmor}</div>
            </div>
            <div>
              <div className="text-[10px] text-[#7ea1bc] font-condensed tracking-wider">AIR</div>
              <div className="font-mono-tabular text-sm font-semibold text-[#7df9ff]">{activeDef.baseAir}</div>
            </div>
            <div>
              <div className="text-[10px] text-[#7ea1bc] font-condensed tracking-wider">ECON</div>
              <div className="font-mono-tabular text-sm font-semibold text-[#39ff9e]">{activeDef.economy}</div>
            </div>
          </div>

          {/* Choose Your Weapon / Vehicle Selector */}
          <div className="mb-2.5">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-condensed tracking-[0.14em] uppercase text-[#7df9ff]">
                Choose Your Weapon
              </span>
              <span className="text-[10px] text-[#ffe08a] truncate ml-2">
                {activeWeapon.specialLabel}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Choose your weapon">
              {WEAPON_LOADOUTS.map((w) => {
                const isSel = w.id === selectedWeapon;
                const shortName =
                  w.id === 'jet' ? 'Fighter Jet' : w.id === 'tank' ? 'Battle Tank' : 'Rocket MLRS';
                return (
                  <button
                    key={w.id}
                    type="button"
                    role="radio"
                    aria-checked={isSel}
                    data-weapon={w.id}
                    onClick={() => onSelectWeapon(w.id)}
                    className={`rounded p-1.5 text-center border transition-all ${
                      isSel
                        ? 'bg-[#22f3ff]/16 border-[#22f3ff] text-[#d8fbff] shadow-[0_0_14px_rgba(34,243,255,0.3)]'
                        : 'bg-[#071320]/80 border-[#22f3ff]/20 text-[#9db8ce] hover:border-[#22f3ff]/55 hover:text-[#eef7ff]'
                    }`}
                  >
                    <WeaponSilhouette id={w.id} active={isSel} />
                    <div className="text-[11px] font-bold leading-tight mt-1 whitespace-nowrap">
                      {shortName}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Difficulty segmented selector */}
          <div className="flex items-center gap-1 p-1 rounded bg-black/35 mb-2.5">
            {(['standard', 'commander', 'brutal'] as DifficultyLevel[]).map((lvl) => (
              <button
                key={lvl}
                onClick={() => onChangeDifficulty(lvl)}
                className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors capitalize whitespace-nowrap ${
                  difficulty === lvl
                    ? 'bg-[#c9a04e] text-[#141008] font-bold'
                    : 'text-[#bfb7a4] hover:text-[#f4eedf]'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          <button
            data-start="true"
            onClick={() => onStartCampaign(activeDef.id)}
            className="war-btn-primary w-full py-2.5 rounded text-sm font-bold tracking-[0.1em] uppercase"
          >
            Command {activeDef.shortName}
          </button>
        </div>

        {/* Filter & Nation List */}
        <div className="p-3 border-b border-[#efe8d8]/10">
          <label htmlFor="nation-search" className="sr-only">
            Search African nation
          </label>
          <input
            id="nation-search"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search nation or capital..."
            className="w-full px-3 py-1.5 rounded bg-black/40 border border-[#efe8d8]/15 text-xs text-[#efe8d8] placeholder-[#7f796b] focus:outline-none focus:border-[#d4a84f] mb-2"
          />
          <div className="flex gap-1 overflow-x-auto pb-1">
            {REGIONS.map((r) => (
              <button
                key={r}
                onClick={() => setRegionFilter(r)}
                className={`px-2 py-1 text-[11px] rounded whitespace-nowrap shrink-0 transition-colors ${
                  regionFilter === r
                    ? 'bg-[#d4a84f]/25 text-[#f3d485] border border-[#d4a84f]/60'
                    : 'text-[#a69f8f] hover:text-[#efe8d8] border border-transparent'
                }`}
              >
                {r === 'All' ? 'All' : r.replace(' Africa', '')}
              </button>
            ))}
          </div>
        </div>

        <div className="war-scroll overflow-y-auto flex-1 p-2 space-y-1">
          {filteredNations.map((c) => {
            const isSel = c.id === activeDef.id;
            return (
              <button
                key={c.id}
                onClick={() => onSelectNation(c.id)}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded text-left transition-colors ${
                  isSel
                    ? 'bg-[#d4a84f]/20 border border-[#d4a84f]/60'
                    : 'hover:bg-white/5 border border-transparent'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FlagBadge flag={c.flag} name={c.name} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#efe8d8] truncate">{c.name}</div>
                    <div className="text-[11px] text-[#8f897a] truncate">{c.region}</div>
                  </div>
                </div>
                <span className="font-mono-tabular text-xs font-semibold text-[#d4b46c] shrink-0">
                  {c.baseTroops}
                </span>
              </button>
            );
          })}
        </div>
      </aside>
    );
  }

  // ACTIVE CAMPAIGN INSPECTOR
  if (!campaign || !selectedId) return null;
  const cState = campaign.countries[selectedId];
  const def = COUNTRIES_BY_ID[selectedId];
  if (!cState || !def) return null;

  const owner = campaign.factions[cState.ownerId];
  const isPlayerOwned = cState.ownerId === campaign.playerFactionId;
  const playerTreasury = campaign.factions[campaign.playerFactionId]?.treasury ?? 0;
  const attackableTargets = isPlayerOwned ? getAttackableTargets(campaign, selectedId) : [];

  const activeBattleOnSelected = campaign.assaults.find(
    (a) =>
      a.isPlayerInvolved &&
      (a.toCountryId === selectedId || a.fromCountryId === selectedId)
  );

  const fortCost =
    cState.fortLevel < UPGRADE_COSTS.fort.length
      ? UPGRADE_COSTS.fort[cState.fortLevel]
      : null;
  const factoryCost =
    cState.factoryLevel < UPGRADE_COSTS.factory.length
      ? UPGRADE_COSTS.factory[cState.factoryLevel]
      : null;
  const airbaseCost =
    cState.airbaseLevel < UPGRADE_COSTS.airbase.length
      ? UPGRADE_COSTS.airbase[cState.airbaseLevel]
      : null;

  return (
    <aside className="pointer-events-auto war-panel rounded-md w-full max-w-[330px] max-h-[calc(100vh-124px)] flex flex-col overflow-hidden">
      <div className="p-4 border-b border-[#efe8d8]/12">
        <div className="flex items-center gap-3 mb-2.5">
          <FlagBadge flag={def.flag} name={def.name} size="md" />
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-bold text-[#f4eedf] leading-tight truncate">
              {def.name}
            </h2>
            <div className="text-xs text-[#a69f8f] truncate">
              {isPlayerOwned ? 'Your Territory' : `Held by ${owner?.name ?? cState.ownerId}`} ·{' '}
              {def.biome}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2 text-center py-2 border-y border-[#efe8d8]/10">
          <div>
            <div className="text-[10px] text-[#9c9684] font-condensed">TROOPS</div>
            <div className="font-mono-tabular text-sm font-semibold text-[#efe8d8]">
              {Math.round(cState.troops)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#9c9684] font-condensed">ARMOR</div>
            <div className="font-mono-tabular text-sm font-semibold text-[#e7bf6c]">
              {Math.round(cState.armor)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#9c9684] font-condensed">AIR</div>
            <div className="font-mono-tabular text-sm font-semibold text-[#8fc7e8]">
              {Math.round(cState.air)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#9c9684] font-condensed">FORT</div>
            <div className="font-mono-tabular text-sm font-semibold text-[#b8c4b0]">
              Lv.{cState.fortLevel}
            </div>
          </div>
        </div>
      </div>

      <div className="war-scroll overflow-y-auto p-3.5 space-y-3">
        {/* Manual Tactical Battle Entry when active clash involves player */}
        {activeBattleOnSelected && (
          <button
            onClick={() => onEnterBattle(activeBattleOnSelected)}
            className="war-btn-danger w-full py-2.5 rounded text-xs font-bold tracking-[0.1em] uppercase"
          >
            Command Battle Live
          </button>
        )}

        {/* OWNED COUNTRY ACTIONS */}
        {isPlayerOwned && (
          <>
            <div>
              <div className="text-[11px] font-condensed tracking-[0.14em] text-[#b4ab97] mb-1.5 uppercase">
                Build & Reinforce
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => onUpgrade(selectedId, 'reinforce')}
                  disabled={playerTreasury < UPGRADE_COSTS.reinforce}
                  className="war-btn-ghost rounded px-2.5 py-2 text-left"
                >
                  <div className="text-xs font-semibold">Reinforce</div>
                  <div className="font-mono-tabular text-[11px] text-[#d4a84f]">
                    ${UPGRADE_COSTS.reinforce} · +24
                  </div>
                </button>
                <button
                  onClick={() => onUpgrade(selectedId, 'fort')}
                  disabled={fortCost === null || playerTreasury < fortCost}
                  className="war-btn-ghost rounded px-2.5 py-2 text-left"
                >
                  <div className="text-xs font-semibold">Fortify</div>
                  <div className="font-mono-tabular text-[11px] text-[#d4a84f]">
                    {fortCost === null ? 'Maxed' : `$${fortCost} · Lv.${cState.fortLevel + 1}`}
                  </div>
                </button>
                <button
                  onClick={() => onUpgrade(selectedId, 'factory')}
                  disabled={factoryCost === null || playerTreasury < factoryCost}
                  className="war-btn-ghost rounded px-2.5 py-2 text-left"
                >
                  <div className="text-xs font-semibold">Armor Plant</div>
                  <div className="font-mono-tabular text-[11px] text-[#d4a84f]">
                    {factoryCost === null
                      ? 'Maxed'
                      : `$${factoryCost} · Lv.${cState.factoryLevel + 1}`}
                  </div>
                </button>
                <button
                  onClick={() => onUpgrade(selectedId, 'airbase')}
                  disabled={airbaseCost === null || playerTreasury < airbaseCost}
                  className="war-btn-ghost rounded px-2.5 py-2 text-left"
                >
                  <div className="text-xs font-semibold">Airbase</div>
                  <div className="font-mono-tabular text-[11px] text-[#d4a84f]">
                    {airbaseCost === null
                      ? 'Maxed'
                      : `$${airbaseCost} · Lv.${cState.airbaseLevel + 1}`}
                  </div>
                </button>
              </div>
            </div>

            <div>
              <div className="text-[11px] font-condensed tracking-[0.14em] text-[#b4ab97] mb-1.5 uppercase">
                Border Targets ({attackableTargets.length})
              </div>
              {attackableTargets.length === 0 ? (
                <div className="text-xs text-[#8f897a] py-2">
                  All surrounding borders are under your control.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {attackableTargets.map((tId) => {
                    const tDef = COUNTRIES_BY_ID[tId];
                    const tState = campaign.countries[tId];
                    const odds = Math.round(calculateWinOdds(campaign, selectedId, tId) * 100);
                    return (
                      <div
                        key={tId}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded bg-black/30 border border-[#efe8d8]/10"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FlagBadge flag={tDef.flag} name={tDef.name} size="sm" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#efe8d8] truncate">
                              {tDef.shortName}
                            </div>
                            <div className="font-mono-tabular text-[11px] text-[#a69f8f]">
                              {Math.round(tState.troops)} def ·{' '}
                              <span
                                className={
                                  odds >= 55 ? 'text-[#5fd39f]' : odds >= 42 ? 'text-[#e7bf6c]' : 'text-[#f2786a]'
                                }
                              >
                                {odds}%
                              </span>
                            </div>
                          </div>
                        </div>
                        <button
                          onClick={() => onAttack(selectedId, tId)}
                          disabled={cState.troops < 12}
                          className="war-btn-danger rounded px-2.5 py-1 text-[11px] font-bold uppercase whitespace-nowrap shrink-0"
                        >
                          Attack
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* ENEMY COUNTRY ACTIONS */}
        {!isPlayerOwned && (
          <div className="space-y-2">
            <button
              onClick={() => onAirstrike(selectedId)}
              disabled={
                campaign.airstrikeCooldown > 0 ||
                playerTreasury < UPGRADE_COSTS.airstrike
              }
              className="war-btn-primary w-full py-2.5 rounded text-xs font-bold uppercase tracking-wider"
            >
              {campaign.airstrikeCooldown > 0
                ? `Air Strike Ready in ${campaign.airstrikeCooldown.toFixed(1)}s`
                : `Order Air Strike ($${UPGRADE_COSTS.airstrike})`}
            </button>
            <p className="text-xs text-[#9c9684] leading-relaxed">
              Select one of your bordering territories and click {def.shortName} to launch a
              ground invasion.
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
