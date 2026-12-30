import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Cloud,
  Database,
  Flame,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldAlert,
  Skull,
  X,
} from 'lucide-react';
import { COUNTRIES_BY_ID } from '../game/africaData';
import type { CampaignState } from '../game/types';
import { useFirebase } from '../firebase/FirebaseProvider';
import {
  loadWarArchive,
  type WarArchiveBundle,
} from '../firebase/warLogService';
import { FlagBadge } from './FlagBadge';

interface WarArchiveModalProps {
  campaign: CampaignState | null;
  onClose: () => void;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}h ${m % 60}m ${s % 60}s`;
  if (m > 0) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

export function WarArchiveModal({ campaign, onClose }: WarArchiveModalProps) {
  const { user, authBusy, authError, dbConnected, signInWithGoogle, signOutUser } =
    useFirebase();
  const [tab, setTab] = useState<'countries' | 'activities' | 'battles'>('countries');
  const [archive, setArchive] = useState<WarArchiveBundle | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  const fetchCloudArchive = async () => {
    if (!user) return;
    setLoading(true);
    setLoadErr(null);
    try {
      const data = await loadWarArchive();
      setArchive(data);
    } catch (err) {
      setLoadErr(err instanceof Error ? err.message : 'Could not load cloud records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      void fetchCloudArchive();
    } else {
      setArchive(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  // Live local country damage sorted by civilian casualties / damage %
  const localDamagedCountries = campaign
    ? Object.values(campaign.countries)
        .filter((c) => c.timesAttacked > 0 || c.damagePct > 0 || c.civilianCasualties > 0)
        .sort((a, b) => b.civilianCasualties - a.civilianCasualties || b.damagePct - a.damagePct)
    : [];

  const cloudCountries = archive?.countryDamage ?? [];
  const showCloud = Boolean(user && archive);

  const totalCiv = showCloud
    ? archive!.countryDamage.reduce((s, c) => s + c.civilianCasualties, 0)
    : campaign?.totalCivilianCasualties ?? 0;
  const totalMil = showCloud
    ? archive!.countryDamage.reduce((s, c) => s + c.militaryLosses, 0)
    : campaign?.totalMilitaryKills ?? 0;
  const totalStructures = showCloud
    ? archive!.countryDamage.reduce((s, c) => s + c.structuresDestroyed, 0)
    : campaign?.totalStructuresDestroyed ?? 0;
  const totalTime = showCloud
    ? archive!.countryDamage.reduce((s, c) => s + c.timeUnderFireSec, 0)
    : campaign?.elapsedSeconds ?? 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="War Damage Archive & Firebase Records"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 backdrop-blur-sm p-3 sm:p-6"
    >
      <div className="war-panel rounded-lg w-full max-w-[920px] max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[#22f3ff]/20">
          <div>
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[#22f3ff]" />
              <h2 className="font-display text-xl sm:text-2xl font-bold tracking-wider text-[#22f3ff] neon-text-cyan">
                HAW WAR ARCHIVE
              </h2>
            </div>
            <p className="text-xs text-[#9cb8cd]">
              Recorded country damage activities, civilian casualties, battle duration, and strike logs
            </p>
          </div>

          <div className="flex items-center gap-2">
            {user ? (
              <>
                <div className="hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded bg-[#071625] border border-[#39ff9e]/35 text-[11px] text-[#b4ffd8]">
                  <Cloud className="w-3.5 h-3.5 text-[#39ff9e]" />
                  <span className="truncate max-w-[140px]">
                    {user.displayName || user.email || 'Synced'}
                  </span>
                </div>
                <button
                  onClick={() => void fetchCloudArchive()}
                  disabled={loading}
                  className="war-btn-ghost rounded p-2 text-[#7df9ff]"
                  title="Refresh Firebase archive"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  onClick={() => void signOutUser()}
                  disabled={authBusy}
                  className="war-btn-ghost rounded px-2.5 py-1.5 text-xs flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <button
                onClick={() => void signInWithGoogle()}
                disabled={authBusy}
                className="war-btn-primary rounded px-3.5 py-2 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{authBusy ? 'Connecting...' : 'Sync with Firebase'}</span>
              </button>
            )}
            <button
              onClick={onClose}
              aria-label="Close war archive"
              className="war-btn-ghost rounded p-2"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Auth / status notice */}
        {(authError || loadErr) && (
          <div className="px-5 py-2 bg-[#ff3b5c]/15 border-b border-[#ff3b5c]/40 text-xs text-[#ffb8c4] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="truncate">{authError || loadErr}</span>
          </div>
        )}
        {!user && (
          <div className="px-5 py-2 bg-[#22f3ff]/10 border-b border-[#22f3ff]/20 text-[11px] text-[#a7efff] flex items-center justify-between gap-2">
            <span>
              Showing live session damage records. Sign in with Google to permanently save and retrieve all records in Firebase Firestore.
            </span>
            <span className="font-mono-tabular text-[#39ff9e] shrink-0">
              {dbConnected ? 'DB READY' : 'LOCAL'}
            </span>
          </div>
        )}

        {/* Top KPI Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-5 py-3.5 border-b border-[#22f3ff]/15 bg-[#040e18]/70">
          <div className="rounded p-2.5 bg-[#071523] border border-[#ff3b5c]/30">
            <div className="flex items-center gap-1.5 text-[10px] font-condensed tracking-[0.14em] text-[#ff8aa0]">
              <Skull className="w-3.5 h-3.5" />
              <span>CIVILIANS KILLED</span>
            </div>
            <div className="font-mono-tabular text-xl font-bold text-[#ff5c77]">
              {totalCiv.toLocaleString()}
            </div>
          </div>
          <div className="rounded p-2.5 bg-[#071523] border border-[#ffd166]/30">
            <div className="flex items-center gap-1.5 text-[10px] font-condensed tracking-[0.14em] text-[#ffe08a]">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>MILITARY LOSSES</span>
            </div>
            <div className="font-mono-tabular text-xl font-bold text-[#ffd166]">
              {totalMil.toLocaleString()}
            </div>
          </div>
          <div className="rounded p-2.5 bg-[#071523] border border-[#ff8833]/30">
            <div className="flex items-center gap-1.5 text-[10px] font-condensed tracking-[0.14em] text-[#ffb580]">
              <Flame className="w-3.5 h-3.5" />
              <span>STRUCTURES HIT</span>
            </div>
            <div className="font-mono-tabular text-xl font-bold text-[#ff9b42]">
              {totalStructures.toLocaleString()}
            </div>
          </div>
          <div className="rounded p-2.5 bg-[#071523] border border-[#22f3ff]/30">
            <div className="flex items-center gap-1.5 text-[10px] font-condensed tracking-[0.14em] text-[#7df9ff]">
              <Clock className="w-3.5 h-3.5" />
              <span>TIME UNDER FIRE</span>
            </div>
            <div className="font-mono-tabular text-xl font-bold text-[#22f3ff]">
              {formatDuration(totalTime)}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1.5 px-5 pt-3 border-b border-[#22f3ff]/15">
          {([
            ['countries', 'Damaged Countries'],
            ['activities', 'Damaged Activities Log'],
            ['battles', 'Battles & Strikes'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-3.5 py-2 text-xs font-semibold uppercase tracking-wider border-b-2 transition-colors ${
                tab === key
                  ? 'border-[#22f3ff] text-[#22f3ff]'
                  : 'border-transparent text-[#8faabf] hover:text-[#eaf7ff]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="war-scroll overflow-y-auto flex-1 p-5 space-y-2.5">
          {tab === 'countries' && (
            <>
              {(showCloud ? cloudCountries : localDamagedCountries).length === 0 ? (
                <div className="text-center py-10 text-xs text-[#8faabf]">
                  No country damage recorded yet. Launch an invasion, air strike, or long-range missile strike to begin logging casualties and damage.
                </div>
              ) : (
                (showCloud ? cloudCountries : localDamagedCountries).map((row) => {
                  const id = 'countryId' in row ? row.countryId : row.id;
                  const def = COUNTRIES_BY_ID[id];
                  const name = def?.name ?? ('countryName' in row ? row.countryName : id);
                  return (
                    <div
                      key={id}
                      className="rounded-md p-3 bg-[#05121f]/90 border border-[#22f3ff]/15 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-[180px]">
                        {def && <FlagBadge flag={def.flag} name={def.name} code={def.id} size="md" />}
                        <div>
                          <div className="font-display text-sm font-bold text-[#eaf7ff]">
                            {name}
                          </div>
                          <div className="text-[11px] text-[#8ea9bf] max-w-[300px] truncate">
                            {row.lastActivity}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-3 text-right font-mono-tabular text-xs">
                        <div>
                          <div className="text-[9px] text-[#7df9ff]">DAMAGE</div>
                          <div className="font-bold text-[#ff9b42]">{row.damagePct.toFixed(1)}%</div>
                        </div>
                        <div>
                          <div className="text-[9px] text-[#ff8aa0]">CIVILIANS</div>
                          <div className="font-bold text-[#ff5c77]">
                            {row.civilianCasualties.toLocaleString()}
                          </div>
                        </div>
                        <div>
                          <div className="text-[9px] text-[#ffe08a]">MIL / STR</div>
                          <div className="font-bold text-[#eaf7ff]">
                            {row.militaryLosses}/{row.structuresDestroyed}
                          </div>
                        </div>
                        <div>
                          <div className="text-[9px] text-[#7df9ff]">TIME</div>
                          <div className="font-bold text-[#39ff9e]">
                            {formatDuration(row.timeUnderFireSec)}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}

          {tab === 'activities' && (
            <>
              {(showCloud ? archive!.logs : campaign?.damageFeed ?? []).length === 0 ? (
                <div className="text-center py-10 text-xs text-[#8faabf]">
                  No damaged activities logged yet.
                </div>
              ) : (
                (showCloud ? archive!.logs : campaign?.damageFeed ?? []).map((log) => {
                  const def = COUNTRIES_BY_ID[log.countryId];
                  return (
                    <div
                      key={log.id}
                      className="rounded px-3.5 py-2.5 bg-[#05121f]/85 border border-[#22f3ff]/12 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {def && <FlagBadge flag={def.flag} name={def.name} code={def.id} size="sm" />}
                        <div className="min-w-0">
                          <div className="text-xs text-[#eaf7ff] truncate">{log.summary}</div>
                          <div className="text-[10px] font-condensed tracking-wider uppercase text-[#7df9ff]">
                            {log.activityType.replace('_', ' ')} · T+{formatDuration(log.elapsedSec)}
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono-tabular shrink-0">
                        <div className="text-xs font-bold text-[#ff5c77]">
                          -{log.civilianCasualties} civ.
                        </div>
                        <div className="text-[10px] text-[#ff9b42]">
                          +{log.damageDelta.toFixed(1)}% dmg
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}

          {tab === 'battles' && (
            <>
              {!showCloud || archive!.records.length === 0 ? (
                <div className="text-center py-10 text-xs text-[#8faabf]">
                  {user
                    ? 'Complete a tactical battle or long-range strike to save a full record to Firebase.'
                    : 'Sign in with Google to view your saved Firebase battle history across sessions.'}
                </div>
              ) : (
                archive!.records.map((rec) => {
                  const atk = COUNTRIES_BY_ID[rec.attackerId];
                  const def = COUNTRIES_BY_ID[rec.defenderId];
                  return (
                    <div
                      key={rec.id}
                      className="rounded-md p-3 bg-[#05121f]/90 border border-[#22f3ff]/15 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {atk && <FlagBadge flag={atk.flag} name={atk.name} code={atk.id} size="sm" />}
                          <span className="text-xs font-bold text-[#eaf7ff]">
                            {rec.attackerName} vs {rec.defenderName}
                          </span>
                          {def && <FlagBadge flag={def.flag} name={def.name} code={def.id} size="sm" />}
                          <span className="px-2 py-0.5 rounded bg-[#22f3ff]/12 text-[#7df9ff] text-[10px] uppercase font-condensed tracking-wider">
                            {rec.operationType.replace('_', ' ')}
                          </span>
                        </div>
                        <span
                          className={`text-[11px] font-bold uppercase ${
                            rec.outcome === 'victory'
                              ? 'text-[#39ff9e]'
                              : rec.outcome === 'defeat'
                                ? 'text-[#ff5c77]'
                                : 'text-[#ffd166]'
                          }`}
                        >
                          {rec.outcome} · {formatDuration(rec.timeTakenSec)}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] font-mono-tabular text-[#9cb8cd]">
                        <div>
                          Civ Killed:{' '}
                          <span className="text-[#ff5c77] font-bold">{rec.civilianCasualties}</span>
                        </div>
                        <div>
                          Mil Kills:{' '}
                          <span className="text-[#ffd166] font-bold">{rec.militaryKills}</span>
                        </div>
                        <div>
                          Structures:{' '}
                          <span className="text-[#ff9b42] font-bold">{rec.structuresDestroyed}</span>
                        </div>
                        <div>
                          Craters:{' '}
                          <span className="text-[#eaf7ff] font-bold">{rec.cratersCreated}</span>
                        </div>
                        <div>
                          Damage:{' '}
                          <span className="text-[#22f3ff] font-bold">{rec.damagePct.toFixed(1)}%</span>
                        </div>
                      </div>
                      {rec.activities.length > 0 && (
                        <div className="text-[11px] text-[#8ea9bf] border-t border-[#22f3ff]/10 pt-1.5">
                          {rec.activities.slice(0, 3).join(' · ')}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
