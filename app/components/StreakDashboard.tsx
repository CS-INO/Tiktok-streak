"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  Pencil,
  Plus,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Undo2,
  X,
} from "lucide-react";
import {
  DEFAULT_STREAK_MESSAGE,
  Friend,
  copyTextToClipboard,
  createFriendId,
  getFriendsServerSnapshot,
  getFriendsSnapshot,
  getStreakStatus,
  sortFriendsByUrgency,
  subscribeFriends,
  writeFriendsStore,
} from "@/app/lib/streaks";
import {
  BackupModal,
  BeforeInstallPromptEvent,
  FriendFormModal,
  InstallGuideModal,
} from "@/app/components/StreakModals";

type FilterTab = "all" | "due" | "safe";

interface ToastState {
  id: number;
  text: string;
  openUrl?: string;
  undoFriendId?: string;
  undoPreviousLastSentAt?: number | null;
}

const INSTALL_BANNER_DISMISSED_KEY = "tiktok_streak_install_dismissed_v1";
const noopSubscribe = () => () => {};
const bannerListeners = new Set<() => void>();

function subscribeBanner(listener: () => void) {
  bannerListeners.add(listener);
  return () => {
    bannerListeners.delete(listener);
  };
}

function getBannerDismissedSnapshot(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return localStorage.getItem(INSTALL_BANNER_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

function getIsIOSSnapshot(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function getIsStandaloneSnapshot(): boolean {
  if (typeof window === "undefined") return true;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function StreakDashboard() {
  const friends = useSyncExternalStore(
    subscribeFriends,
    getFriendsSnapshot,
    getFriendsServerSnapshot
  );
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );
  const isIOS = useSyncExternalStore(
    noopSubscribe,
    getIsIOSSnapshot,
    () => false
  );
  const isStandalone = useSyncExternalStore(
    noopSubscribe,
    getIsStandaloneSnapshot,
    () => true
  );
  const bannerDismissed = useSyncExternalStore(
    subscribeBanner,
    getBannerDismissedSnapshot,
    () => true
  );

  const [now, setNow] = useState<number>(0);
  const [filter, setFilter] = useState<FilterTab>("all");

  // Modals
  const [friendModalOpen, setFriendModalOpen] = useState(false);
  const [editingFriend, setEditingFriend] = useState<Friend | null>(null);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);

  // PWA Install prompt (Android Chrome)
  const deferredInstallPrompt = useRef<BeforeInstallPromptEvent | null>(null);
  const [canPromptInstall, setCanPromptInstall] = useState(false);

  // Toast
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (
      text: string,
      options?: {
        openUrl?: string;
        undo?: { friendId: string; previousLastSentAt: number | null };
      }
    ) => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      const nextToast: ToastState = {
        id: Date.now(),
        text,
        openUrl: options?.openUrl,
        undoFriendId: options?.undo?.friendId,
        undoPreviousLastSentAt: options?.undo?.previousLastSentAt,
      };
      setToast(nextToast);
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 5000);
    },
    []
  );

  // Register Service Worker & listen for Android beforeinstallprompt
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => {});
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      deferredInstallPrompt.current = e as BeforeInstallPromptEvent;
      setCanPromptInstall(true);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Live 24h countdown ticker + immediate refresh on returning from TikTok
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const rafId = requestAnimationFrame(tick);
    const interval = setInterval(tick, 15000);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        tick();
      }
    };
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelAnimationFrame(rafId);
      clearInterval(interval);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  const sortedFriends = useMemo(
    () => sortFriendsByUrgency(friends, now),
    [friends, now]
  );

  const summary = useMemo(() => {
    let safeCount = 0;
    let expiringSoonCount = 0;
    for (const f of friends) {
      const status = getStreakStatus(f, now);
      if (status.isSafe) {
        safeCount++;
        if (status.isExpiringSoon) expiringSoonCount++;
      }
    }
    const total = friends.length;
    const dueCount = total - safeCount;
    const pct = total > 0 ? Math.round((safeCount / total) * 100) : 0;
    return { total, safeCount, dueCount, expiringSoonCount, pct };
  }, [friends, now]);

  const visibleFriends = useMemo(() => {
    if (filter === "all") return sortedFriends;
    return sortedFriends.filter((f) => {
      const safe = getStreakStatus(f, now).isSafe;
      return filter === "safe" ? safe : !safe;
    });
  }, [sortedFriends, filter, now]);

  const handleOpenAdd = () => {
    setEditingFriend(null);
    setFriendModalOpen(true);
  };

  const handleOpenEdit = (friend: Friend) => {
    setEditingFriend(friend);
    setFriendModalOpen(true);
  };

  const handleSaveFriend = ({
    username,
    message,
  }: {
    username: string;
    message: string;
  }) => {
    if (editingFriend) {
      writeFriendsStore((prev) =>
        prev.map((f) =>
          f.id === editingFriend.id ? { ...f, username, message } : f
        )
      );
      showToast(`Updated @${username}`);
    } else {
      const newFriend: Friend = {
        id: createFriendId(),
        username,
        message: message || DEFAULT_STREAK_MESSAGE,
        lastSentAt: null,
        createdAt: Date.now(),
      };
      writeFriendsStore((prev) => [newFriend, ...prev]);
      showToast(`Added @${username}`);
    }
    setFriendModalOpen(false);
    setEditingFriend(null);
  };

  const handleResetTimer = (id: string) => {
    writeFriendsStore((prev) =>
      prev.map((f) => (f.id === id ? { ...f, lastSentAt: null } : f))
    );
    showToast("Marked as due now");
  };

  const handleDeleteFriend = (id: string) => {
    const target = friends.find((f) => f.id === id);
    writeFriendsStore((prev) => prev.filter((f) => f.id !== id));
    if (target) {
      showToast(`Removed @${target.username}`);
    }
  };

  const handleSendStreak = (friend: Friend) => {
    const sentAt = Date.now();
    const previousLastSentAt = friend.lastSentAt;
    const msg = friend.message || DEFAULT_STREAK_MESSAGE;
    const tiktokUrl = `https://www.tiktok.com/@${encodeURIComponent(friend.username)}`;

    // Copy BEFORE opening external tab/app so the document still has focus
    const copyPromise = copyTextToClipboard(msg);

    // Update timer state immediately
    writeFriendsStore((prev) =>
      prev.map((f) => (f.id === friend.id ? { ...f, lastSentAt: sentAt } : f))
    );
    setNow(sentAt);

    // Open TikTok synchronously inside user gesture so iOS Safari universal link isn't blocked
    const opened = window.open(tiktokUrl, "_blank", "noopener,noreferrer");

    void copyPromise.then((copied) => {
      showToast(
        copied
          ? `Copied "${msg}" — paste in @${friend.username}'s TikTok DM`
          : `Tap Open to go to @${friend.username} (message: "${msg}")`,
        {
          openUrl: opened ? undefined : tiktokUrl,
          undo: {
            friendId: friend.id,
            previousLastSentAt,
          },
        }
      );
    });
  };

  const handleUndoSend = () => {
    if (!toast?.undoFriendId) return;
    const { undoFriendId, undoPreviousLastSentAt } = toast;
    writeFriendsStore((prev) =>
      prev.map((f) =>
        f.id === undoFriendId
          ? { ...f, lastSentAt: undoPreviousLastSentAt ?? null }
          : f
      )
    );
    setToast(null);
  };

  const handleImportBackup = (
    imported: Friend[],
    mode: "replace" | "merge"
  ) => {
    if (mode === "replace") {
      writeFriendsStore(imported);
    } else {
      writeFriendsStore((prev) => {
        const byUsername = new Map<string, Friend>();
        for (const f of prev) {
          byUsername.set(f.username.toLowerCase(), f);
        }
        for (const imp of imported) {
          const key = imp.username.toLowerCase();
          const existing = byUsername.get(key);
          if (!existing) {
            byUsername.set(key, imp);
          } else {
            // Keep whichever has the more recent streak send timestamp
            const keepImportedTime =
              (imp.lastSentAt ?? 0) > (existing.lastSentAt ?? 0);
            byUsername.set(key, {
              ...existing,
              message: imp.message || existing.message,
              lastSentAt: keepImportedTime ? imp.lastSentAt : existing.lastSentAt,
            });
          }
        }
        return Array.from(byUsername.values());
      });
    }
  };

  const handleTriggerNativeInstall = async () => {
    const promptEvent = deferredInstallPrompt.current;
    if (!promptEvent) return;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === "accepted") {
      setInstallModalOpen(false);
      setCanPromptInstall(false);
      deferredInstallPrompt.current = null;
    }
  };

  const handleDismissInstallBanner = () => {
    try {
      localStorage.setItem(INSTALL_BANNER_DISMISSED_KEY, "1");
    } catch {
      // ignore
    }
    for (const listener of bannerListeners) {
      listener();
    }
  };

  const ready = hydrated && now > 0;

  return (
    <div className="min-h-dvh w-full bg-[#09090b] text-zinc-50">
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(6rem,env(safe-area-inset-bottom))]">
        {/* Header */}
        <header className="flex items-center justify-between gap-2 pb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#fe2c55] to-[#ff5e7e] shadow-lg shadow-[#fe2c55]/25">
              <Flame className="h-5 w-5 text-white fill-white" />
              <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-[#25f4ee] ring-2 ring-[#09090b]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight text-white truncate">
                StreakSaver
              </h1>
              <p className="text-xs text-zinc-400 truncate">
                1-Tap TikTok Streak Launcher
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isStandalone && (
              <button
                type="button"
                onClick={() => setInstallModalOpen(true)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-white active:scale-95 transition"
                aria-label="Add to Home Screen guide"
                title="Install App"
              >
                <Smartphone className="h-4.5 w-4.5 text-[#25f4ee]" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setBackupModalOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-white active:scale-95 transition"
              aria-label="Backup and Restore JSON"
              title="Backup / Restore"
            >
              <Archive className="h-4.5 w-4.5" />
            </button>
            <button
              type="button"
              onClick={handleOpenAdd}
              className="flex h-10 items-center gap-1.5 rounded-xl bg-[#fe2c55] px-3.5 text-sm font-semibold text-white shadow-md shadow-[#fe2c55]/25 hover:bg-[#ff3b62] active:scale-95 transition"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Add</span>
            </button>
          </div>
        </header>

        {/* Dismissible Add to Home Screen Banner */}
        {hydrated && !isStandalone && !bannerDismissed && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/90 px-3.5 py-2.5">
            <button
              type="button"
              onClick={() => setInstallModalOpen(true)}
              className="flex flex-1 items-center gap-2.5 text-left min-w-0"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#25f4ee]/10 text-[#25f4ee]">
                <Smartphone className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">
                  Add to Home Screen
                </p>
                <p className="text-[11px] text-zinc-400 truncate">
                  {isIOS
                    ? "Tap Share → Add to Home Screen in Safari"
                    : "Install for 1-tap access from your phone"}
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={handleDismissInstallBanner}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-300"
              aria-label="Dismiss install banner"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Summary Card */}
        <section className="mb-4 rounded-2xl border border-zinc-800/90 bg-zinc-900/75 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                24-Hour Status
              </p>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="text-2xl font-bold tabular-nums text-white">
                  {ready ? `${summary.safeCount}/${summary.total}` : "—"}
                </span>
                <span className="text-sm font-medium text-zinc-400">Safe</span>
              </div>
            </div>

            {ready && summary.total > 0 && (
              <div
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                  summary.dueCount === 0
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/25"
                    : "bg-[#fe2c55]/15 text-[#ff6b86] border border-[#fe2c55]/30"
                }`}
              >
                {summary.dueCount === 0 ? (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5" />
                    All Streaks Safe
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {summary.dueCount} Due Now
                  </>
                )}
              </div>
            )}
          </div>

          {/* Progress Bar */}
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                summary.dueCount === 0 && summary.total > 0
                  ? "bg-emerald-400"
                  : "bg-gradient-to-r from-[#fe2c55] to-[#25f4ee]"
              }`}
              style={{ width: `${ready ? summary.pct : 0}%` }}
            />
          </div>

          {ready && summary.expiringSoonCount > 0 && (
            <p className="mt-2 text-[11px] text-amber-300/90 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              {summary.expiringSoonCount}{" "}
              {summary.expiringSoonCount === 1 ? "streak has" : "streaks have"} under
              4 hours remaining.
            </p>
          )}
        </section>

        {/* Filter Pills */}
        {ready && friends.length > 0 && (
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-zinc-900 p-1 border border-zinc-800">
              {(
                [
                  { id: "all", label: `All (${summary.total})` },
                  { id: "due", label: `Due (${summary.dueCount})` },
                  { id: "safe", label: `Safe (${summary.safeCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    filter === tab.id
                      ? "bg-zinc-800 text-white"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-zinc-500">
              Sorted by urgency
            </span>
          </div>
        )}

        {/* Main Friend List */}
        <main className="flex-1 space-y-3">
          {!ready ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-24 animate-pulse rounded-2xl border border-zinc-800/80 bg-zinc-900/50"
                />
              ))}
            </div>
          ) : friends.length === 0 ? (
            <div className="mt-4 rounded-3xl border border-dashed border-zinc-800 bg-zinc-900/40 p-6 text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#fe2c55]/15 text-[#fe2c55]">
                <Sparkles className="h-7 w-7" />
              </div>
              <h2 className="text-base font-semibold text-white">
                No TikTok friends added yet
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                Add your streak partners below. Tapping{" "}
                <span className="text-white font-medium">Send</span> copies their
                streak message, starts the 24h countdown, and opens their TikTok
                profile.
              </p>
              <button
                type="button"
                onClick={handleOpenAdd}
                className="mt-5 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#fe2c55] px-5 text-sm font-semibold text-white shadow-lg shadow-[#fe2c55]/25 hover:bg-[#ff3b62] active:scale-95 transition"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                Add Your First Friend
              </button>
            </div>
          ) : visibleFriends.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 text-center">
              <p className="text-sm font-medium text-zinc-300">
                {filter === "due"
                  ? "No due streaks right now! 🔥"
                  : "No safe streaks yet — tap Send on a due friend."}
              </p>
              <button
                type="button"
                onClick={() => setFilter("all")}
                className="mt-2 text-xs font-medium text-[#25f4ee] hover:underline"
              >
                Show all friends
              </button>
            </div>
          ) : (
            visibleFriends.map((friend) => {
              const status = getStreakStatus(friend, now);
              const isUrgent = !status.isSafe;
              const isWarning = status.isSafe && status.isExpiringSoon;

              return (
                <article
                  key={friend.id}
                  className={`relative overflow-hidden rounded-2xl border p-3.5 transition ${
                    isUrgent
                      ? "border-[#fe2c55]/45 bg-zinc-900 shadow-lg shadow-[#fe2c55]/5"
                      : isWarning
                        ? "border-amber-500/35 bg-zinc-900/90"
                        : "border-zinc-800 bg-zinc-900/65"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2.5">
                    {/* Left Info */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-base font-semibold text-white">
                          @{friend.username}
                        </span>
                        {isUrgent ? (
                          <span className="shrink-0 rounded-full bg-[#fe2c55]/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#ff6b86]">
                            {status.isNeverSent ? "New" : "Due"}
                          </span>
                        ) : isWarning ? (
                          <span className="shrink-0 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-300">
                            Soon
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            Safe
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex items-center gap-2 text-xs">
                        <span
                          className={`font-medium tabular-nums ${
                            isUrgent
                              ? "text-rose-300"
                              : isWarning
                                ? "text-amber-300"
                                : "text-zinc-400"
                          }`}
                        >
                          {status.label}
                        </span>
                        <span className="text-zinc-700">•</span>
                        <span className="truncate rounded-md bg-zinc-950 border border-zinc-800 px-1.5 py-0.5 text-[11px] text-zinc-300 max-w-[140px]">
                          {friend.message || DEFAULT_STREAK_MESSAGE}
                        </span>
                      </div>
                    </div>

                    {/* Right Actions */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(friend)}
                        className="flex h-11 w-10 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white active:scale-95 transition"
                        aria-label={`Edit @${friend.username}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSendStreak(friend)}
                        className={`flex h-11 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold active:scale-95 transition ${
                          isUrgent
                            ? "bg-[#fe2c55] text-white shadow-md shadow-[#fe2c55]/30 hover:bg-[#ff3b62]"
                            : isWarning
                              ? "bg-amber-500 text-zinc-950 hover:bg-amber-400"
                              : "bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
                        }`}
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Send</span>
                        <ExternalLink className="h-3 w-3 opacity-70" />
                      </button>
                    </div>
                  </div>

                  {/* Bottom 24h Progress Indicator */}
                  <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-zinc-800/80">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isUrgent
                          ? "bg-[#fe2c55]"
                          : isWarning
                            ? "bg-amber-400"
                            : "bg-emerald-400/80"
                      }`}
                      style={{
                        width: `${isUrgent ? 100 : status.progressPct}%`,
                        opacity: isUrgent ? 0.35 : 1,
                      }}
                    />
                  </div>
                </article>
              );
            })
          )}
        </main>

        {/* Footer Tip */}
        <footer className="mt-6 pt-4 border-t border-zinc-900 text-center text-[11px] text-zinc-500">
          Tap <span className="text-zinc-300">Send</span> → paste in TikTok DM →
          24h timer resets automatically.
        </footer>
      </div>

      {/* Floating Toast */}
      {toast && (
        <div className="fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-md px-4 pointer-events-none">
          <div className="pointer-events-auto flex items-center justify-between gap-2.5 rounded-2xl border border-zinc-700/80 bg-zinc-900/95 px-4 py-3 shadow-2xl backdrop-blur-md">
            <p className="text-xs font-medium text-zinc-100 leading-snug">
              {toast.text}
            </p>
            <div className="flex items-center gap-1.5 shrink-0">
              {toast.openUrl && (
                <a
                  href={toast.openUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#fe2c55] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#ff3b62] active:scale-95 transition"
                >
                  Open
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {toast.undoFriendId && (
                <button
                  type="button"
                  onClick={handleUndoSend}
                  className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1.5 text-xs font-semibold text-[#25f4ee] hover:bg-zinc-700 active:scale-95 transition"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  Undo
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <FriendFormModal
        isOpen={friendModalOpen}
        editingFriend={editingFriend}
        existingUsernames={friends.map((f) => f.username)}
        onClose={() => {
          setFriendModalOpen(false);
          setEditingFriend(null);
        }}
        onSave={handleSaveFriend}
        onResetTimer={handleResetTimer}
        onDelete={handleDeleteFriend}
      />

      <BackupModal
        isOpen={backupModalOpen}
        friends={friends}
        onClose={() => setBackupModalOpen(false)}
        onImport={handleImportBackup}
      />

      <InstallGuideModal
        isOpen={installModalOpen}
        isIOS={isIOS}
        canPromptInstall={canPromptInstall}
        onTriggerNativeInstall={handleTriggerNativeInstall}
        onClose={() => setInstallModalOpen(false)}
      />
    </div>
  );
}
