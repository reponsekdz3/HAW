import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  MessageSquare,
  RefreshCw,
  Save,
  Shield,
  Sliders,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AFRICA_COUNTRIES, COUNTRIES_BY_ID } from '../game/africaData';
import { useFirebase } from '../firebase/FirebaseProvider';
import {
  deleteFeedbackPost,
  listAllProfiles,
  listFeedbackPosts,
  loadAdminWarOversight,
  saveAppConfig,
  SUPER_ADMIN_EMAIL,
  updateFeedbackAdmin,
  type AdminWarOversight,
  type AppConfigDoc,
  type FeedbackPostDoc,
  type FeedbackStatus,
  type UserProfileDoc,
} from '../firebase/platformService';
import { FlagBadge } from './FlagBadge';

interface ManagementModalProps {
  onClose: () => void;
}

type AdminTab = 'overview' | 'users' | 'feedback' | 'oversight';

export function ManagementModal({ onClose }: ManagementModalProps) {
  const { user, isSuperAdmin, appConfig, refreshAppConfig, signInWithGoogle } = useFirebase();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);
  const [profiles, setProfiles] = useState<UserProfileDoc[]>([]);
  const [feedback, setFeedback] = useState<FeedbackPostDoc[]>([]);
  const [oversight, setOversight] = useState<AdminWarOversight>({
    campaigns: [],
    countryDamage: [],
    warRecords: [],
  });

  // Live config form state
  const [cfg, setCfg] = useState<Omit<AppConfigDoc, 'updatedAt'>>({
    bannerText: appConfig.bannerText,
    bannerTone: appConfig.bannerTone,
    bannerEnabled: appConfig.bannerEnabled,
    economyMultiplier: appConfig.economyMultiplier,
    resourceMultiplier: appConfig.resourceMultiplier,
    featuredNationId: appConfig.featuredNationId,
    maintenanceNote: appConfig.maintenanceNote,
    updatedBy: SUPER_ADMIN_EMAIL,
  });
  const [replyDrafts, setReplyDrafts] = useState<Record<string, { status: FeedbackStatus; reply: string }>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoading(true);
    setErrMsg(null);
    try {
      const [uList, fbList, war] = await Promise.all([
        listAllProfiles(),
        listFeedbackPosts(),
        loadAdminWarOversight(),
      ]);
      setProfiles(uList);
      setFeedback(fbList);
      setOversight(war);
      const drafts: Record<string, { status: FeedbackStatus; reply: string }> = {};
      for (const f of fbList) {
        drafts[f.id] = { status: f.status, reply: f.adminReply };
      }
      setReplyDrafts(drafts);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to load admin data.');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    setCfg({
      bannerText: appConfig.bannerText,
      bannerTone: appConfig.bannerTone,
      bannerEnabled: appConfig.bannerEnabled,
      economyMultiplier: appConfig.economyMultiplier,
      resourceMultiplier: appConfig.resourceMultiplier,
      featuredNationId: appConfig.featuredNationId,
      maintenanceNote: appConfig.maintenanceNote,
      updatedBy: user?.email ?? SUPER_ADMIN_EMAIL,
    });
  }, [appConfig, user?.email]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setErrMsg(null);
    try {
      await saveAppConfig({ ...cfg, updatedBy: user?.email ?? SUPER_ADMIN_EMAIL });
      await refreshAppConfig();
      setNotice('Live app configuration & announcement broadcast saved.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to save app config.');
    }
  };

  const handleSaveFeedback = async (id: string) => {
    const d = replyDrafts[id];
    if (!d) return;
    setNotice(null);
    try {
      await updateFeedbackAdmin(id, d.status, d.reply);
      setNotice('Feedback response saved.');
      await loadAll();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to update feedback.');
    }
  };

  const handleDeleteFeedback = async (id: string) => {
    try {
      await deleteFeedbackPost(id);
      setNotice('Feedback removed.');
      await loadAll();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to delete feedback.');
    }
  };

  const totalCiv = oversight.countryDamage.reduce((s, d) => s + (d.civilianCasualties || 0), 0);
  const totalStructures = oversight.countryDamage.reduce((s, d) => s + (d.structuresDestroyed || 0), 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="HAW Super Admin Management Console"
    >
      <div className="war-panel rounded-lg w-full max-w-[960px] max-h-[92vh] flex flex-col overflow-hidden border border-[#ffd166]/40">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#ffd166]/25 flex items-center justify-between gap-3 bg-[#100d06]/90">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-md bg-[#ffd166]/18 border border-[#ffd166]/55 flex items-center justify-center text-[#ffd166] shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-[#ffe8ad] leading-tight truncate">
                HAW Management Console
              </h2>
              <p className="text-[11px] text-[#c7b383] truncate">
                Super Admin Control Center · Live Config, Commanders, Feedback &amp; War Oversight
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isSuperAdmin && (
              <button
                onClick={() => void loadAll()}
                className="war-btn-ghost rounded p-2"
                aria-label="Refresh admin data"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}
            <button
              onClick={onClose}
              aria-label="Close management console"
              className="p-1.5 rounded text-[#c7b383] hover:text-white hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {!isSuperAdmin ? (
          <div className="p-8 text-center space-y-4">
            <Shield className="w-12 h-12 text-[#ffd166]/70 mx-auto" />
            <h3 className="font-display text-xl font-bold text-[#eef7ff]">
              Super Admin Verification Required
            </h3>
            <p className="text-sm text-[#98b4ca] max-w-md mx-auto">
              App Management is strictly protected by Firebase Security Rules and requires signing in with Google using the authorized administrator account ({SUPER_ADMIN_EMAIL}).
            </p>
            {user && (
              <div className="text-xs text-[#ff9db0]">
                Currently signed in as {user.email} (Commander access only).
              </div>
            )}
            <button
              onClick={() => void signInWithGoogle()}
              className="war-btn-neon-gold rounded px-6 py-2.5 text-xs font-bold uppercase tracking-wider"
            >
              Sign In with Google as Super Admin
            </button>
          </div>
        ) : (
          <>
            {/* Navigation tabs */}
            <div className="px-5 py-2 border-b border-[#ffd166]/15 flex items-center gap-1.5 overflow-x-auto bg-[#080d14]/90">
              {(
                [
                  { id: 'overview', label: 'Config & Overview', icon: Sliders },
                  { id: 'users', label: `Commanders (${profiles.length})`, icon: Users },
                  { id: 'feedback', label: `Feedback (${feedback.length})`, icon: MessageSquare },
                  { id: 'oversight', label: `War Oversight (${oversight.warRecords.length})`, icon: Activity },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`px-3.5 py-2 rounded text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap ${
                    tab === id
                      ? 'bg-[#ffd166]/20 text-[#ffe49e] border border-[#ffd166]/55'
                      : 'text-[#9ab4c8] hover:text-white border border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="war-scroll overflow-y-auto flex-1 p-5 space-y-4">
              {errMsg && (
                <div className="rounded border border-[#ff3b5c]/50 bg-[#ff3b5c]/12 px-3 py-2 text-xs text-[#ffb1bf]">
                  {errMsg}
                </div>
              )}
              {notice && (
                <div className="rounded border border-[#39ff9e]/45 bg-[#39ff9e]/10 px-3 py-2 text-xs text-[#9effce] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{notice}</span>
                </div>
              )}

              {/* OVERVIEW & LIVE CONFIG */}
              {tab === 'overview' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-md bg-[#041222] border border-[#22f3ff]/20 p-3.5">
                      <div className="text-[10px] text-[#7ea1bc] font-condensed uppercase">Commanders</div>
                      <div className="font-mono-tabular text-2xl font-bold text-[#7df9ff]">{profiles.length}</div>
                    </div>
                    <div className="rounded-md bg-[#041222] border border-[#ffd166]/25 p-3.5">
                      <div className="text-[10px] text-[#c7b383] font-condensed uppercase">Open Feedback</div>
                      <div className="font-mono-tabular text-2xl font-bold text-[#ffd166]">
                        {feedback.filter((f) => f.status === 'open').length}
                      </div>
                    </div>
                    <div className="rounded-md bg-[#041222] border border-[#39ff9e]/20 p-3.5">
                      <div className="text-[10px] text-[#74bd99] font-condensed uppercase">Campaigns</div>
                      <div className="font-mono-tabular text-2xl font-bold text-[#39ff9e]">
                        {oversight.campaigns.length}
                      </div>
                    </div>
                    <div className="rounded-md bg-[#041222] border border-[#ff3b5c]/25 p-3.5">
                      <div className="text-[10px] text-[#ff9db0] font-condensed uppercase">Civilians Recorded</div>
                      <div className="font-mono-tabular text-2xl font-bold text-[#ff6b86]">
                        {totalCiv.toLocaleString()}
                      </div>
                    </div>
                  </div>

                  <form
                    onSubmit={handleSaveConfig}
                    className="rounded-md bg-[#051120] border border-[#ffd166]/30 p-4 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-base font-bold text-[#ffe294]">
                        Live Broadcast Banner &amp; Economy Tuning
                      </h3>
                      <label className="flex items-center gap-2 text-xs text-[#d6e7f4] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cfg.bannerEnabled}
                          onChange={(e) => setCfg((c) => ({ ...c, bannerEnabled: e.target.checked }))}
                          className="accent-[#ffd166]"
                        />
                        <span>Show Banner Live</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                          Announcement Text
                        </label>
                        <input
                          type="text"
                          maxLength={220}
                          value={cfg.bannerText}
                          onChange={(e) => setCfg((c) => ({ ...c, bannerText: e.target.value }))}
                          className="w-full px-3 py-2 rounded bg-[#020912] border border-[#ffd166]/25 text-sm text-[#eef7ff]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                          Banner Tone
                        </label>
                        <select
                          value={cfg.bannerTone}
                          onChange={(e) =>
                            setCfg((c) => ({ ...c, bannerTone: e.target.value as AppConfigDoc['bannerTone'] }))
                          }
                          className="w-full px-3 py-2 rounded bg-[#020912] border border-[#ffd166]/25 text-sm text-[#eef7ff]"
                        >
                          <option value="event">Event (Gold)</option>
                          <option value="info">Info (Cyan)</option>
                          <option value="warning">Warning (Amber)</option>
                          <option value="alert">Alert (Crimson)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                          Economy Multiplier ({cfg.economyMultiplier.toFixed(1)}x)
                        </label>
                        <input
                          type="range"
                          min={0.5}
                          max={3.0}
                          step={0.1}
                          value={cfg.economyMultiplier}
                          onChange={(e) =>
                            setCfg((c) => ({ ...c, economyMultiplier: Number(e.target.value) }))
                          }
                          className="w-full accent-[#ffd166]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                          Resource Yield ({cfg.resourceMultiplier.toFixed(1)}x)
                        </label>
                        <input
                          type="range"
                          min={0.5}
                          max={3.0}
                          step={0.1}
                          value={cfg.resourceMultiplier}
                          onChange={(e) =>
                            setCfg((c) => ({ ...c, resourceMultiplier: Number(e.target.value) }))
                          }
                          className="w-full accent-[#39ff9e]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                          Featured Nation
                        </label>
                        <select
                          value={cfg.featuredNationId}
                          onChange={(e) => setCfg((c) => ({ ...c, featuredNationId: e.target.value }))}
                          className="w-full px-3 py-2 rounded bg-[#020912] border border-[#ffd166]/25 text-sm text-[#eef7ff]"
                        >
                          {AFRICA_COUNTRIES.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.id})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-[#9dc0da] mb-1">
                        Maintenance / Operations Note (Optional)
                      </label>
                      <input
                        type="text"
                        maxLength={220}
                        value={cfg.maintenanceNote}
                        onChange={(e) => setCfg((c) => ({ ...c, maintenanceNote: e.target.value }))}
                        placeholder="Leave blank when running normally"
                        className="w-full px-3 py-2 rounded bg-[#020912] border border-[#ffd166]/25 text-sm text-[#eef7ff]"
                      />
                    </div>

                    <button
                      type="submit"
                      className="war-btn-neon-gold rounded px-5 py-2.5 text-xs font-bold uppercase tracking-wider flex items-center gap-2"
                    >
                      <Save className="w-4 h-4" />
                      <span>Publish Live Configuration</span>
                    </button>
                  </form>
                </div>
              )}

              {/* COMMANDERS LIST */}
              {tab === 'users' && (
                <div className="space-y-2.5">
                  {profiles.length === 0 ? (
                    <div className="py-10 text-center text-sm text-[#8ea9bf]">No registered commander profiles yet.</div>
                  ) : (
                    profiles.map((p) => (
                      <div
                        key={p.uid}
                        className="rounded-md bg-[#041222] border border-[#22f3ff]/18 p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm text-[#eef7ff]">{p.fullName}</span>
                            <span className="text-xs font-mono-tabular text-[#7df9ff]">@{p.callsign}</span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                p.role === 'super_admin'
                                  ? 'bg-[#ffd166]/20 text-[#ffe294] border border-[#ffd166]/55'
                                  : 'bg-white/10 text-[#9fc2dc]'
                              }`}
                            >
                              {p.role}
                            </span>
                          </div>
                          <div className="text-xs text-[#8ea9bf]">{p.email}</div>
                          {p.bio && <div className="text-[11px] text-[#a7c2d8] mt-1">{p.bio}</div>}
                        </div>
                        <div className="text-right text-[11px] text-[#9cc2dc]">
                          <div>
                            {p.city ? `${p.city}, ` : ''}
                            {p.countryOrigin}
                          </div>
                          <div className="uppercase font-mono-tabular text-[#ffd166]">
                            Unit: {p.preferredWeapon}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* FEEDBACK MODERATION */}
              {tab === 'feedback' && (
                <div className="space-y-3">
                  {feedback.length === 0 ? (
                    <div className="py-10 text-center text-sm text-[#8ea9bf]">No feedback posts yet.</div>
                  ) : (
                    feedback.map((f) => {
                      const d = replyDrafts[f.id] ?? { status: f.status, reply: f.adminReply };
                      return (
                        <div key={f.id} className="rounded-md bg-[#041222] border border-[#22f3ff]/18 p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-bold text-sm text-[#eef7ff]">{f.title}</div>
                              <div className="text-[11px] text-[#7ea1bc]">
                                {f.authorName} ({f.authorCallsign}) · {f.authorCountry} · {f.category.toUpperCase()} · {f.upvotes} votes
                              </div>
                            </div>
                            <button
                              onClick={() => void handleDeleteFeedback(f.id)}
                              className="p-1.5 text-[#ff7b8e] hover:bg-[#ff3b5c]/15 rounded"
                              aria-label="Delete post"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                          <p className="text-xs text-[#c2d8ea]">{f.message}</p>
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1">
                            <select
                              value={d.status}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({
                                  ...prev,
                                  [f.id]: { ...d, status: e.target.value as FeedbackStatus },
                                }))
                              }
                              className="px-2.5 py-1.5 rounded bg-[#020912] border border-[#ffd166]/30 text-xs text-[#eef7ff]"
                            >
                              <option value="open">Open</option>
                              <option value="planned">Planned</option>
                              <option value="shipped">Shipped</option>
                              <option value="archived">Archived</option>
                            </select>
                            <input
                              type="text"
                              value={d.reply}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({
                                  ...prev,
                                  [f.id]: { ...d, reply: e.target.value },
                                }))
                              }
                              placeholder="Official Super Admin reply..."
                              className="sm:col-span-2 px-2.5 py-1.5 rounded bg-[#020912] border border-[#22f3ff]/25 text-xs text-[#eef7ff]"
                            />
                            <button
                              onClick={() => void handleSaveFeedback(f.id)}
                              className="war-btn-neon-gold rounded px-3 py-1.5 text-xs font-bold uppercase"
                            >
                              Save Reply
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* GLOBAL WAR OVERSIGHT */}
              {tab === 'oversight' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-center">
                    <div className="rounded bg-[#041222] border border-white/10 p-3">
                      <div className="text-[10px] text-[#7ea1bc] uppercase">Structures Destroyed</div>
                      <div className="font-mono-tabular text-lg font-bold text-[#ffd166]">
                        {totalStructures.toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded bg-[#041222] border border-white/10 p-3">
                      <div className="text-[10px] text-[#7ea1bc] uppercase">Recorded Battles</div>
                      <div className="font-mono-tabular text-lg font-bold text-[#7df9ff]">
                        {oversight.warRecords.length}
                      </div>
                    </div>
                    <div className="rounded bg-[#041222] border border-white/10 p-3 col-span-2 sm:col-span-1">
                      <div className="text-[10px] text-[#7ea1bc] uppercase">Countries Hit</div>
                      <div className="font-mono-tabular text-lg font-bold text-[#ff7b8e]">
                        {oversight.countryDamage.length}
                      </div>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {oversight.countryDamage.slice(0, 18).map((c) => {
                      const def = COUNTRIES_BY_ID[c.countryId];
                      return (
                        <div
                          key={c.id}
                          className="rounded bg-[#041222] border border-[#22f3ff]/15 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {def && <FlagBadge flag={def.flag} name={def.name} code={def.id} size="sm" />}
                            <span className="font-semibold text-[#eef7ff] truncate">{c.countryName}</span>
                          </div>
                          <div className="font-mono-tabular flex items-center gap-3 shrink-0 text-[11px]">
                            <span className="text-[#ff859a]">{c.civilianCasualties.toLocaleString()} civ</span>
                            <span className="text-[#ffd166]">{c.damagePct.toFixed(0)}% dmg</span>
                            <span className="text-[#7df9ff]">{Math.round(c.timeUnderFireSec)}s</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
