import { useCallback, useEffect, useState } from 'react';
import {
  Lightbulb,
  MessageSquare,
  RefreshCw,
  Send,
  Shield,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { useFirebase } from '../firebase/FirebaseProvider';
import {
  createFeedbackPost,
  deleteFeedbackPost,
  listFeedbackPosts,
  toggleFeedbackUpvote,
  type FeedbackCategory,
  type FeedbackPostDoc,
} from '../firebase/platformService';

interface FeedbackModalProps {
  onClose: () => void;
  onOpenAuth: () => void;
}

const CATEGORIES: Array<{ id: FeedbackCategory; label: string }> = [
  { id: 'feature', label: 'Idea' },
  { id: 'balance', label: 'Balance' },
  { id: 'bug', label: 'Bug' },
  { id: 'strategy', label: 'Strategy' },
  { id: 'praise', label: 'Praise' },
];

export function FeedbackModal({ onClose, onOpenAuth }: FeedbackModalProps) {
  const { user, profile, isSuperAdmin } = useFirebase();
  const [posts, setPosts] = useState<FeedbackPostDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCat, setFilterCat] = useState<'all' | FeedbackCategory>('all');
  const [showForm, setShowForm] = useState(false);

  const [category, setCategory] = useState<FeedbackCategory>('feature');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedbackErr, setFeedbackErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const items = await listFeedbackPosts();
    setPosts(items);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    if (title.trim().length < 3 || message.trim().length < 5) {
      setFeedbackErr('Please enter a short title and message.');
      return;
    }
    setSubmitting(true);
    setFeedbackErr(null);
    try {
      await createFeedbackPost({
        authorName: profile?.fullName || user.displayName || 'Commander',
        authorCallsign: profile?.callsign || 'HAW-PILOT',
        authorCountry: profile?.countryOrigin || 'Africa',
        category,
        title,
        message,
      });
      setTitle('');
      setMessage('');
      setShowForm(false);
      await load();
    } catch (err) {
      setFeedbackErr(err instanceof Error ? err.message : 'Unable to submit feedback.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpvote = async (post: FeedbackPostDoc) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    try {
      await toggleFeedbackUpvote(post);
      await load();
    } catch (err) {
      setFeedbackErr(err instanceof Error ? err.message : 'Unable to update vote.');
    }
  };

  const handleDelete = async (postId: string) => {
    try {
      await deleteFeedbackPost(postId);
      await load();
    } catch (err) {
      setFeedbackErr(err instanceof Error ? err.message : 'Unable to delete post.');
    }
  };

  const visible =
    filterCat === 'all' ? posts : posts.filter((p) => p.category === filterCat);

  const statusTone = (status: FeedbackPostDoc['status']) => {
    if (status === 'shipped') return 'bg-[#39ff9e]/18 text-[#7fffc1] border-[#39ff9e]/45';
    if (status === 'planned') return 'bg-[#ffd166]/18 text-[#ffe296] border-[#ffd166]/45';
    if (status === 'archived') return 'bg-white/10 text-[#9aa8b4] border-white/20';
    return 'bg-[#22f3ff]/12 text-[#80f5ff] border-[#22f3ff]/35';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Community Feedback and Idea Share"
    >
      <div className="war-panel rounded-lg w-full max-w-[780px] max-h-[90vh] flex flex-col overflow-hidden border border-[#22f3ff]/35">
        <div className="px-5 py-4 border-b border-[#22f3ff]/20 flex flex-wrap items-center justify-between gap-3 bg-[#040e1a]/80">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-md bg-[#ffd166]/15 border border-[#ffd166]/45 flex items-center justify-center text-[#ffd166]">
              <Lightbulb className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#eef7ff] leading-tight">
                Feedback &amp; Idea Share
              </h2>
              <p className="text-[11px] text-[#7ea1bc]">
                Shape the future of HAW — propose features, balance tweaks, or war strategies
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => void load()}
              aria-label="Refresh feedback"
              className="war-btn-ghost rounded p-2"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => (user ? setShowForm((v) => !v) : onOpenAuth())}
              className="war-btn-primary rounded px-3.5 py-2 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{showForm ? 'Cancel' : user ? 'Share Idea' : 'Sign In to Post'}</span>
            </button>
            <button
              onClick={onClose}
              aria-label="Close feedback modal"
              className="p-1.5 rounded text-[#8ea9bf] hover:text-white hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Category filter bar */}
        <div className="px-5 py-2.5 border-b border-[#22f3ff]/12 flex items-center gap-1.5 overflow-x-auto bg-[#05101d]/70">
          <button
            onClick={() => setFilterCat('all')}
            className={`px-3 py-1 rounded text-[11px] font-bold uppercase whitespace-nowrap ${
              filterCat === 'all'
                ? 'bg-[#22f3ff]/20 text-[#22f3ff] border border-[#22f3ff]/50'
                : 'text-[#8ea9bf] border border-transparent hover:text-white'
            }`}
          >
            All ({posts.length})
          </button>
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => setFilterCat(c.id)}
              className={`px-3 py-1 rounded text-[11px] font-bold uppercase whitespace-nowrap ${
                filterCat === c.id
                  ? 'bg-[#22f3ff]/20 text-[#22f3ff] border border-[#22f3ff]/50'
                  : 'text-[#8ea9bf] border border-transparent hover:text-white'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="war-scroll overflow-y-auto flex-1 p-5 space-y-4">
          {feedbackErr && (
            <div className="rounded border border-[#ff3b5c]/50 bg-[#ff3b5c]/12 px-3 py-2 text-xs text-[#ffb1bf]">
              {feedbackErr}
            </div>
          )}

          {showForm && (
            <form
              onSubmit={handleSubmit}
              className="rounded-md bg-[#041426] border border-[#22f3ff]/35 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                {CATEGORIES.map((c) => (
                  <button
                    type="button"
                    key={c.id}
                    onClick={() => setCategory(c.id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase border ${
                      category === c.id
                        ? 'bg-[#ffd166]/20 border-[#ffd166] text-[#ffe294]'
                        : 'bg-black/30 border-white/10 text-[#8ea9bf]'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                required
                minLength={3}
                maxLength={100}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Idea or feedback title (e.g. Add Naval Carriers in Red Sea)"
                className="w-full px-3 py-2 rounded bg-[#020912] border border-[#22f3ff]/25 text-sm text-[#eef7ff] focus:outline-none focus:border-[#22f3ff]"
              />
              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={800}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Explain your idea, bug report, or feedback clearly..."
                className="w-full px-3 py-2 rounded bg-[#020912] border border-[#22f3ff]/25 text-sm text-[#eef7ff] focus:outline-none focus:border-[#22f3ff]"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="war-btn-primary rounded px-5 py-2 text-xs font-bold uppercase tracking-wider disabled:opacity-60"
                >
                  {submitting ? 'Posting...' : 'Publish to Community'}
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="py-12 text-center text-sm text-[#8ea9bf]">Loading community ideas...</div>
          ) : visible.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <MessageSquare className="w-8 h-8 text-[#426680] mx-auto" />
              <div className="text-sm text-[#a8c4da]">No ideas posted yet in this category.</div>
              <div className="text-xs text-[#6f90a8]">
                Be the first commander to share feedback or a feature request.
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {visible.map((post) => {
                const upvoted = user ? post.upvotedBy.includes(user.uid) : false;
                const canDelete = isSuperAdmin || (user && user.uid === post.authorId);
                return (
                  <article
                    key={post.id}
                    className="rounded-md bg-[#041120]/90 border border-[#22f3ff]/18 p-4 flex gap-3.5"
                  >
                    <button
                      onClick={() => void handleUpvote(post)}
                      className={`shrink-0 w-12 h-14 rounded-md border flex flex-col items-center justify-center gap-0.5 transition-colors ${
                        upvoted
                          ? 'bg-[#22f3ff]/20 border-[#22f3ff] text-[#22f3ff]'
                          : 'bg-black/35 border-[#22f3ff]/20 text-[#9ab9d1] hover:border-[#22f3ff]/55'
                      }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span className="font-mono-tabular text-xs font-bold">{post.upvotes}</span>
                    </button>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 justify-between">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="font-bold text-sm text-[#eef7ff]">{post.title}</h3>
                          <span className="px-1.5 py-0.5 rounded bg-white/8 text-[10px] font-bold uppercase text-[#9cc2dc]">
                            {post.category}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold uppercase ${statusTone(post.status)}`}>
                            {post.status}
                          </span>
                        </div>
                        {canDelete && (
                          <button
                            onClick={() => void handleDelete(post.id)}
                            aria-label="Delete feedback"
                            className="p-1 text-[#7ea1bc] hover:text-[#ff5d78]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <p className="text-xs leading-relaxed text-[#bdd4e6] whitespace-pre-wrap">
                        {post.message}
                      </p>

                      <div className="text-[11px] text-[#7ea1bc]">
                        By <span className="text-[#eaf7ff] font-semibold">{post.authorName}</span> (
                        {post.authorCallsign}) · {post.authorCountry}
                      </div>

                      {post.adminReply && (
                        <div className="mt-2 rounded bg-[#ffd166]/10 border border-[#ffd166]/35 px-3 py-2 text-xs text-[#ffe7a8]">
                          <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#ffd166] mb-0.5">
                            <Shield className="w-3 h-3" />
                            <span>Super Admin Response</span>
                          </div>
                          {post.adminReply}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
