export interface Friend {
  id: string;
  username: string;
  message: string;
  lastSentAt: number | null;
  createdAt: number;
}

export const STREAK_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours
export const EXPIRING_SOON_MS = 4 * 60 * 60 * 1000; // 4 hours
export const STORAGE_KEY = "tiktok_streak_saver_friends_v1";
export const DEFAULT_STREAK_MESSAGE = "🔥";

export const MESSAGE_PRESETS = ["🔥", "streak 🔥", "gm 🔥", "don't lose it 🔥"];

/**
 * Normalizes a TikTok handle or profile URL into a clean lowercase-safe username without `@`.
 */
export function normalizeUsername(input: string): string {
  let value = input.trim();

  // Support pasting full TikTok URLs like https://www.tiktok.com/@username
  const urlMatch = value.match(/tiktok\.com\/@([A-Za-z0-9._]+)/i);
  if (urlMatch && urlMatch[1]) {
    value = urlMatch[1];
  }

  return value.replace(/^@+/, "").replace(/\s+/g, "");
}

/**
 * Validates TikTok username characters (letters, numbers, underscores, periods; 2-24 chars).
 */
export function isValidUsername(username: string): boolean {
  return /^[A-Za-z0-9._]{1,24}$/.test(username);
}

export interface StreakStatus {
  isSafe: boolean;
  isExpiringSoon: boolean;
  isNeverSent: boolean;
  remainingMs: number;
  overdueMs: number;
  label: string;
  progressPct: number;
}

export function formatDurationCompact(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalMinutes = Math.floor(clamped / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  if (minutes > 0) {
    return `${minutes}m`;
  }
  return "< 1m";
}

export function getStreakStatus(friend: Friend, now: number): StreakStatus {
  if (friend.lastSentAt === null || !Number.isFinite(friend.lastSentAt)) {
    return {
      isSafe: false,
      isExpiringSoon: false,
      isNeverSent: true,
      remainingMs: 0,
      overdueMs: Number.MAX_SAFE_INTEGER,
      label: "Not sent yet",
      progressPct: 0,
    };
  }

  const expiresAt = friend.lastSentAt + STREAK_WINDOW_MS;
  const remainingMs = expiresAt - now;

  if (remainingMs <= 0) {
    const overdueMs = Math.abs(remainingMs);
    return {
      isSafe: false,
      isExpiringSoon: false,
      isNeverSent: false,
      remainingMs: 0,
      overdueMs,
      label: `Expired ${formatDurationCompact(overdueMs)} ago`,
      progressPct: 0,
    };
  }

  const isExpiringSoon = remainingMs <= EXPIRING_SOON_MS;
  const progressPct = Math.min(
    100,
    Math.max(2, Math.round((remainingMs / STREAK_WINDOW_MS) * 100))
  );

  return {
    isSafe: true,
    isExpiringSoon,
    isNeverSent: false,
    remainingMs,
    overdueMs: 0,
    label: `${formatDurationCompact(remainingMs)} left`,
    progressPct,
  };
}

/**
 * Sorts due/expired friends first, then safe friends ordered by shortest remaining time.
 */
export function sortFriendsByUrgency(friends: Friend[], now: number): Friend[] {
  return [...friends].sort((a, b) => {
    const sa = getStreakStatus(a, now);
    const sb = getStreakStatus(b, now);

    if (!sa.isSafe && sb.isSafe) return -1;
    if (sa.isSafe && !sb.isSafe) return 1;

    if (!sa.isSafe && !sb.isSafe) {
      // Never sent goes right at the top, then longest overdue
      if (sa.isNeverSent && !sb.isNeverSent) return -1;
      if (!sa.isNeverSent && sb.isNeverSent) return 1;
      if (sb.overdueMs !== sa.overdueMs) return sb.overdueMs - sa.overdueMs;
      return a.username.localeCompare(b.username);
    }

    // Both safe: soonest to expire first
    if (sa.remainingMs !== sb.remainingMs) {
      return sa.remainingMs - sb.remainingMs;
    }
    return a.username.localeCompare(b.username);
  });
}

function fallbackCopySync(text: string): boolean {
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Copies text to clipboard synchronously initiating Clipboard API (if secure)
 * or falling back synchronously to execCommand before any tab switch blurs focus.
 */
export function copyTextToClipboard(text: string): Promise<boolean> {
  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof window !== "undefined" &&
    window.isSecureContext
  ) {
    try {
      return navigator.clipboard
        .writeText(text)
        .then(() => true)
        .catch(() => fallbackCopySync(text));
    } catch {
      return Promise.resolve(fallbackCopySync(text));
    }
  }

  return Promise.resolve(fallbackCopySync(text));
}

export function createFriendId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

const EMPTY_FRIENDS: Friend[] = [];
const friendListeners = new Set<() => void>();
let cachedRawFriends: string | null | undefined = undefined;
let cachedParsedFriends: Friend[] = EMPTY_FRIENDS;

export function getFriendsServerSnapshot(): Friend[] {
  return EMPTY_FRIENDS;
}

export function getFriendsSnapshot(): Friend[] {
  if (typeof window === "undefined") return EMPTY_FRIENDS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRawFriends) {
      return cachedParsedFriends;
    }
    cachedRawFriends = raw;
    if (!raw) {
      cachedParsedFriends = EMPTY_FRIENDS;
      return cachedParsedFriends;
    }
    const parsed: unknown = JSON.parse(raw);
    cachedParsedFriends = Array.isArray(parsed) ? (parsed as Friend[]) : EMPTY_FRIENDS;
    return cachedParsedFriends;
  } catch {
    return EMPTY_FRIENDS;
  }
}

export function subscribeFriends(listener: () => void): () => void {
  friendListeners.add(listener);
  const handleStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY || e.key === null) {
      cachedRawFriends = undefined;
      listener();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }
  return () => {
    friendListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

export function writeFriendsStore(
  updater: Friend[] | ((prev: Friend[]) => Friend[])
): void {
  const prev = getFriendsSnapshot();
  const next = typeof updater === "function" ? updater(prev) : updater;
  try {
    const raw = JSON.stringify(next);
    localStorage.setItem(STORAGE_KEY, raw);
    cachedRawFriends = raw;
    cachedParsedFriends = next;
  } catch {
    cachedParsedFriends = next;
  }
  for (const listener of friendListeners) {
    listener();
  }
}

export function parseImportedBackup(
  rawText: string
): { friends: Friend[] } | { error: string } {
  try {
    const parsed: unknown = JSON.parse(rawText);
    const list = Array.isArray(parsed)
      ? parsed
      : parsed &&
          typeof parsed === "object" &&
          "friends" in parsed &&
          Array.isArray((parsed as { friends: unknown }).friends)
        ? (parsed as { friends: unknown[] }).friends
        : null;

    if (!list) {
      return {
        error: "Invalid backup format. Expected a JSON array or { friends: [...] }.",
      };
    }

    const sanitized: Friend[] = [];
    const seenUsernames = new Set<string>();

    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      const rawUsername = typeof record.username === "string" ? record.username : "";
      const username = normalizeUsername(rawUsername);
      if (!username || !isValidUsername(username)) continue;

      const key = username.toLowerCase();
      if (seenUsernames.has(key)) continue;
      seenUsernames.add(key);

      const message =
        typeof record.message === "string" && record.message.trim().length > 0
          ? record.message
          : DEFAULT_STREAK_MESSAGE;

      const lastSentAt =
        typeof record.lastSentAt === "number" && Number.isFinite(record.lastSentAt)
          ? record.lastSentAt
          : null;

      const createdAt =
        typeof record.createdAt === "number" && Number.isFinite(record.createdAt)
          ? record.createdAt
          : Date.now();

      const id =
        typeof record.id === "string" && record.id.trim().length > 0
          ? record.id
          : createFriendId();

      sanitized.push({
        id,
        username,
        message,
        lastSentAt,
        createdAt,
      });
    }

    if (list.length > 0 && sanitized.length === 0) {
      return { error: "No valid TikTok friend entries were found in that JSON." };
    }

    return { friends: sanitized };
  } catch {
    return { error: "Could not parse JSON. Check the file or pasted text." };
  }
}
