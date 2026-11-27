"use client";

import React, { useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  MoreVertical,
  PlusSquare,
  RotateCcw,
  Share,
  Smartphone,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  DEFAULT_STREAK_MESSAGE,
  Friend,
  MESSAGE_PRESETS,
  copyTextToClipboard,
  isValidUsername,
  normalizeUsername,
  parseImportedBackup,
} from "@/app/lib/streaks";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface FriendFormModalProps {
  isOpen: boolean;
  editingFriend: Friend | null;
  existingUsernames: string[];
  onClose: () => void;
  onSave: (data: { username: string; message: string }) => void;
  onResetTimer?: (id: string) => void;
  onDelete?: (id: string) => void;
}

export function FriendFormModal(props: FriendFormModalProps) {
  if (!props.isOpen) return null;
  return <FriendFormModalContent {...props} />;
}

function FriendFormModalContent({
  editingFriend,
  existingUsernames,
  onClose,
  onSave,
  onResetTimer,
  onDelete,
}: FriendFormModalProps) {
  const [usernameInput, setUsernameInput] = useState(
    editingFriend ? editingFriend.username : ""
  );
  const [messageInput, setMessageInput] = useState(
    editingFriend
      ? editingFriend.message || DEFAULT_STREAK_MESSAGE
      : DEFAULT_STREAK_MESSAGE
  );
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeUsername(usernameInput);
    if (!clean) {
      setError("Enter a TikTok @username.");
      return;
    }
    if (!isValidUsername(clean)) {
      setError(
        "Use only letters, numbers, underscores, or periods (max 24 chars)."
      );
      return;
    }

    const isDuplicate = existingUsernames.some(
      (u) =>
        u.toLowerCase() === clean.toLowerCase() &&
        u.toLowerCase() !== editingFriend?.username.toLowerCase()
    );
    if (isDuplicate) {
      setError(`@${clean} is already in your streak list.`);
      return;
    }

    const finalMessage = messageInput.trim() || DEFAULT_STREAK_MESSAGE;
    onSave({ username: clean, message: finalMessage });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-zinc-900 border border-zinc-800 p-5 pb-8 sm:pb-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-zinc-700 sm:hidden" />
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-white">
            {editingFriend ? "Edit Friend" : "Add TikTok Friend"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-800 text-zinc-400 hover:text-white active:scale-95 transition"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="tiktok-username"
              className="block text-xs font-medium uppercase tracking-wider text-zinc-400 mb-1.5"
            >
              TikTok Username
            </label>
            <div className="relative flex items-center">
              <span className="absolute left-3.5 text-zinc-500 font-medium select-none">
                @
              </span>
              <input
                id="tiktok-username"
                type="text"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="username or profile link"
                value={usernameInput}
                onChange={(e) => {
                  setUsernameInput(e.target.value);
                  setError(null);
                }}
                className="w-full rounded-xl bg-zinc-950 border border-zinc-800 pl-8 pr-3.5 py-3 text-base text-white placeholder:text-zinc-600 focus:border-[#fe2c55] focus:outline-none"
                autoFocus
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="streak-message"
              className="block text-xs font-medium uppercase tracking-wider text-zinc-400 mb-1.5"
            >
              Daily Streak Message (auto-copied on Send)
            </label>
            <input
              id="streak-message"
              type="text"
              placeholder={DEFAULT_STREAK_MESSAGE}
              value={messageInput}
              onChange={(e) => setMessageInput(e.target.value)}
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-3 text-base text-white placeholder:text-zinc-600 focus:border-[#fe2c55] focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {MESSAGE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setMessageInput(preset)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border transition active:scale-95 ${
                    messageInput === preset
                      ? "border-[#fe2c55] bg-[#fe2c55]/15 text-white"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-[#fe2c55] font-semibold text-white shadow-lg shadow-[#fe2c55]/20 hover:bg-[#ff3b62] active:scale-[0.98] transition"
          >
            {editingFriend ? "Save Changes" : "Add Friend"}
          </button>
        </form>

        {editingFriend && (
          <div className="mt-4 pt-4 border-t border-zinc-800 flex flex-col gap-2">
            {editingFriend.lastSentAt !== null && onResetTimer && (
              <button
                type="button"
                onClick={() => {
                  onResetTimer(editingFriend.id);
                  onClose();
                }}
                className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 text-sm font-medium text-zinc-300 hover:bg-zinc-800 active:scale-[0.98] transition"
              >
                <RotateCcw className="h-4 w-4 text-amber-400" />
                Mark as Due Now (Reset 24h Timer)
              </button>
            )}

            {onDelete &&
              (!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 text-sm font-medium text-rose-400 hover:bg-rose-500/15 active:scale-[0.98] transition"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete @{editingFriend.username}
                </button>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="flex-1 min-h-[44px] rounded-xl bg-zinc-800 text-sm font-medium text-zinc-300 active:scale-95 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(editingFriend.id);
                      onClose();
                    }}
                    className="flex-1 min-h-[44px] rounded-xl bg-rose-600 text-sm font-semibold text-white active:scale-95 transition"
                  >
                    Confirm Delete
                  </button>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface BackupModalProps {
  isOpen: boolean;
  friends: Friend[];
  onClose: () => void;
  onImport: (imported: Friend[], mode: "replace" | "merge") => void;
}

export function BackupModal(props: BackupModalProps) {
  if (!props.isOpen) return null;
  return <BackupModalContent {...props} />;
}

function BackupModalContent({
  friends,
  onClose,
  onImport,
}: BackupModalProps) {
  const [pasteText, setPasteText] = useState("");
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const exportPayload = JSON.stringify(
    {
      app: "tiktok-streak-saver",
      version: 1,
      exportedAt: new Date().toISOString(),
      friends,
    },
    null,
    2
  );

  const handleDownloadJson = () => {
    const blob = new Blob([exportPayload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const dateStr = new Date().toISOString().slice(0, 10);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tiktok-streaks-${dateStr}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setFeedback({
      type: "success",
      text: `Downloaded backup with ${friends.length} friend${friends.length === 1 ? "" : "s"}.`,
    });
  };

  const handleCopyJson = async () => {
    const ok = await copyTextToClipboard(exportPayload);
    if (ok) {
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
      setFeedback({
        type: "success",
        text: "Backup JSON copied to clipboard.",
      });
    } else {
      setFeedback({
        type: "error",
        text: "Could not copy automatically. Use Download JSON instead.",
      });
    }
  };

  const processImportText = (raw: string) => {
    const result = parseImportedBackup(raw);
    if ("error" in result) {
      setFeedback({ type: "error", text: result.error });
      return;
    }
    onImport(result.friends, importMode);
    setFeedback({
      type: "success",
      text: `Restored ${result.friends.length} friend${result.friends.length === 1 ? "" : "s"} (${importMode}).`,
    });
    setPasteText("");
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        processImportText(reader.result);
      }
    };
    reader.onerror = () => {
      setFeedback({ type: "error", text: "Failed to read selected file." });
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-zinc-900 border border-zinc-800 p-5 pb-8 sm:pb-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-zinc-700 sm:hidden" />
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-lg font-semibold text-white">Backup & Restore</h2>
            <p className="text-xs text-zinc-400">
              Your streak list lives on this device. Export a JSON backup anytime.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-zinc-400 hover:text-white active:scale-95 transition"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 mt-4">
          {/* Export section */}
          <div className="rounded-2xl bg-zinc-950 border border-zinc-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-white">Export Backup</span>
              <span className="text-xs text-zinc-500">
                {friends.length} {friends.length === 1 ? "friend" : "friends"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleDownloadJson}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-zinc-800 px-3 text-sm font-medium text-white hover:bg-zinc-700 active:scale-95 transition"
              >
                <Download className="h-4 w-4 text-[#25f4ee]" />
                Download JSON
              </button>
              <button
                type="button"
                onClick={handleCopyJson}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-sm font-medium text-zinc-200 hover:bg-zinc-800 active:scale-95 transition"
              >
                {copiedJson ? (
                  <Check className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Copy className="h-4 w-4 text-zinc-400" />
                )}
                {copiedJson ? "Copied!" : "Copy JSON"}
              </button>
            </div>
          </div>

          {/* Import section */}
          <div className="rounded-2xl bg-zinc-950 border border-zinc-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-white">Restore Backup</span>
              <div className="inline-flex rounded-lg bg-zinc-900 p-0.5 border border-zinc-800">
                <button
                  type="button"
                  onClick={() => setImportMode("merge")}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition ${
                    importMode === "merge"
                      ? "bg-zinc-800 text-white"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  Merge
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode("replace")}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition ${
                    importMode === "replace"
                      ? "bg-[#fe2c55] text-white"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  Replace
                </button>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 bg-zinc-900/60 px-3 text-sm font-medium text-zinc-200 hover:border-zinc-500 active:scale-[0.98] transition"
            >
              <Upload className="h-4 w-4 text-[#fe2c55]" />
              Choose .json Backup File
            </button>

            <div className="space-y-2">
              <textarea
                rows={3}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="Or paste exported JSON here..."
                className="w-full rounded-xl bg-zinc-900 border border-zinc-800 p-3 text-xs font-mono text-zinc-200 placeholder:text-zinc-600 focus:border-[#fe2c55] focus:outline-none"
              />
              {pasteText.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => processImportText(pasteText)}
                  className="w-full min-h-[44px] rounded-xl bg-[#fe2c55] text-sm font-semibold text-white hover:bg-[#ff3b62] active:scale-[0.98] transition"
                >
                  Import Pasted JSON ({importMode === "merge" ? "Merge" : "Replace"})
                </button>
              )}
            </div>
          </div>

          {feedback && (
            <p
              className={`rounded-xl px-3.5 py-2.5 text-xs border ${
                feedback.type === "success"
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : "bg-rose-500/10 border-rose-500/30 text-rose-300"
              }`}
            >
              {feedback.text}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

interface InstallGuideModalProps {
  isOpen: boolean;
  isIOS: boolean;
  canPromptInstall: boolean;
  onTriggerNativeInstall: () => void;
  onClose: () => void;
}

export function InstallGuideModal(props: InstallGuideModalProps) {
  if (!props.isOpen) return null;
  return <InstallGuideModalContent {...props} />;
}

function InstallGuideModalContent({
  isIOS,
  canPromptInstall,
  onTriggerNativeInstall,
  onClose,
}: InstallGuideModalProps) {
  const [platform, setPlatform] = useState<"ios" | "android">(
    isIOS ? "ios" : "android"
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-zinc-900 border border-zinc-800 p-5 pb-8 sm:pb-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-zinc-700 sm:hidden" />
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#fe2c55]/15 text-[#fe2c55]">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">
                Add to Home Screen
              </h2>
              <p className="text-xs text-zinc-400">
                Use StreakSaver like a native app
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-800 text-zinc-400 hover:text-white active:scale-95 transition"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Platform Switcher */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-zinc-950 p-1 border border-zinc-800 mb-4">
          <button
            type="button"
            onClick={() => setPlatform("ios")}
            className={`min-h-[40px] rounded-lg text-sm font-medium transition ${
              platform === "ios"
                ? "bg-zinc-800 text-white"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            iPhone / iPad (Safari)
          </button>
          <button
            type="button"
            onClick={() => setPlatform("android")}
            className={`min-h-[40px] rounded-lg text-sm font-medium transition ${
              platform === "android"
                ? "bg-zinc-800 text-white"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Android (Chrome)
          </button>
        </div>

        {platform === "ios" ? (
          <ol className="space-y-3 text-sm text-zinc-200">
            <li className="flex items-start gap-3 rounded-2xl bg-zinc-950 border border-zinc-800 p-3.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#fe2c55]/20 text-xs font-bold text-[#fe2c55]">
                1
              </span>
              <div>
                <p className="font-medium text-white">Open this site in Safari</p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  iOS only allows Home Screen installation from Safari (not inside
                  TikTok or Instagram in-app browsers).
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3 rounded-2xl bg-zinc-950 border border-zinc-800 p-3.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#fe2c55]/20 text-xs font-bold text-[#fe2c55]">
                2
              </span>
              <div>
                <p className="font-medium text-white flex items-center gap-1.5">
                  Tap the Share button <Share className="h-4 w-4 text-[#25f4ee]" />
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Located at the bottom toolbar (or top right on iPad).
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3 rounded-2xl bg-zinc-950 border border-zinc-800 p-3.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#fe2c55]/20 text-xs font-bold text-[#fe2c55]">
                3
              </span>
              <div>
                <p className="font-medium text-white flex items-center gap-1.5">
                  Tap &ldquo;Add to Home Screen&rdquo;{" "}
                  <PlusSquare className="h-4 w-4 text-zinc-300" />
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Scroll down in the share sheet, tap Add to Home Screen, then tap
                  Add.
                </p>
              </div>
            </li>
          </ol>
        ) : (
          <div className="space-y-3 text-sm text-zinc-200">
            {canPromptInstall && (
              <button
                type="button"
                onClick={onTriggerNativeInstall}
                className="w-full min-h-[48px] rounded-xl bg-[#fe2c55] font-semibold text-white shadow-lg shadow-[#fe2c55]/20 hover:bg-[#ff3b62] active:scale-[0.98] transition"
              >
                Install StreakSaver App Now
              </button>
            )}
            <ol className="space-y-3">
              <li className="flex items-start gap-3 rounded-2xl bg-zinc-950 border border-zinc-800 p-3.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#fe2c55]/20 text-xs font-bold text-[#fe2c55]">
                  1
                </span>
                <div>
                  <p className="font-medium text-white">Open in Chrome</p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Make sure you aren&apos;t viewing this inside an in-app
                    browser.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3 rounded-2xl bg-zinc-950 border border-zinc-800 p-3.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#fe2c55]/20 text-xs font-bold text-[#fe2c55]">
                  2
                </span>
                <div>
                  <p className="font-medium text-white flex items-center gap-1.5">
                    Tap the menu icon <MoreVertical className="h-4 w-4 text-[#25f4ee]" />
                  </p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Top-right corner of Chrome.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3 rounded-2xl bg-zinc-950 border border-zinc-800 p-3.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#fe2c55]/20 text-xs font-bold text-[#fe2c55]">
                  3
                </span>
                <div>
                  <p className="font-medium text-white">
                    Tap &ldquo;Add to Home screen&rdquo; or &ldquo;Install app&rdquo;
                  </p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Confirm to place StreakSaver on your home screen.
                  </p>
                </div>
              </li>
            </ol>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full min-h-[44px] rounded-xl bg-zinc-800 text-sm font-medium text-zinc-200 hover:bg-zinc-700 active:scale-[0.98] transition"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
