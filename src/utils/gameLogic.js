// Pure game rules shared by the UI. Nothing in here touches React, Firebase or
// the Telegram SDK, so every function can be unit tested in isolation.

// League thresholds are based on lifetime tap balance (points earned by tapping).
export const LEVELS = [
  { id: 1, name: "Iron", minTapBalance: 0, imgUrl: "/iron.webp" },
  { id: 2, name: "Bronze", minTapBalance: 1_000, imgUrl: "/bronze.webp" },
  { id: 3, name: "Silver", minTapBalance: 50_000, imgUrl: "/silver.webp" },
  { id: 4, name: "Gold", minTapBalance: 500_000, imgUrl: "/gold.webp" },
  { id: 5, name: "Platinum", minTapBalance: 1_000_000, imgUrl: "/platinum.webp" },
  { id: 6, name: "Diamond", minTapBalance: 2_500_000, imgUrl: "/diamond.webp" },
  { id: 7, name: "Master", minTapBalance: 5_000_000, imgUrl: "/master.webp" },
  { id: 8, name: "Grandmaster", minTapBalance: 10_000_000, imgUrl: "/grandmaster.webp" },
  { id: 9, name: "Challenger", minTapBalance: 25_000_000, imgUrl: "/challenger.webp" },
];

/** Returns the league ({ id, name, imgUrl }) for a lifetime tap balance. */
export function getLevelForTapBalance(tapBalance) {
  const value = Number.isFinite(tapBalance) ? tapBalance : 0;
  let current = LEVELS[0];
  for (const level of LEVELS) {
    if (value >= level.minTapBalance) current = level;
  }
  const { id, name, imgUrl } = current;
  return { id, name, imgUrl };
}

/** Progress (0-100) toward the next league; 100 at the top league. */
export function getLevelProgress(tapBalance) {
  const level = getLevelForTapBalance(tapBalance);
  const next = LEVELS.find((l) => l.id === level.id + 1);
  if (!next) return 100;
  const start = LEVELS.find((l) => l.id === level.id).minTapBalance;
  const pct = ((tapBalance - start) / (next.minTapBalance - start)) * 100;
  return Math.max(0, Math.min(100, pct));
}

const groupThousands = (n) =>
  Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");

/** "12 345" below one million, "1.235 M" above. Locale independent. */
export function formatNumber(num) {
  const n = Number(num);
  if (!Number.isFinite(n)) return "0";
  if (Math.abs(n) < 1_000_000) return (n < 0 ? "-" : "") + groupThousands(Math.abs(n));
  return `${(n / 1_000_000).toFixed(3)} M`;
}

/** Short form for lists: 950, 12.3K, 4.5M. */
export function formatCompact(num) {
  const n = Number(num);
  if (!Number.isFinite(n) || n === 0) return "0";
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return Math.floor(n).toString();
}

/**
 * Works out how much energy refilled while the app was closed.
 * maxEnergy refills fully in durationMinutes, in `steps` equal increments.
 */
export function restoreEnergy({ storedEnergy, lastRefillTime, now, maxEnergy, durationMinutes, steps }) {
  const stored = Number(storedEnergy);
  const last = Number(lastRefillTime);
  if (!Number.isFinite(maxEnergy) || maxEnergy <= 0) return 0;
  if (!Number.isFinite(stored) || stored < 0) return maxEnergy;
  if (!Number.isFinite(last) || last <= 0 || !steps || !durationMinutes) {
    return Math.min(stored, maxEnergy);
  }
  const stepMs = (durationMinutes * 60 * 1000) / steps;
  const elapsedSteps = Math.max(0, Math.floor((now - last) / stepMs));
  const perStep = maxEnergy / steps;
  return Math.min(stored + elapsedSteps * perStep, maxEnergy);
}

/** True when both dates fall on the same UTC calendar day (daily boosters reset at 00:00 UTC). */
export function isSameUtcDay(a, b) {
  if (!a || !b) return false;
  const da = a instanceof Date ? a : new Date(a);
  const db = b instanceof Date ? b : new Date(b);
  if (Number.isNaN(da.getTime()) || Number.isNaN(db.getTime())) return false;
  return da.toISOString().slice(0, 10) === db.toISOString().slice(0, 10);
}

/** Time left until the next 00:00 UTC, when daily boosters reset. */
export function timeUntilUtcMidnight(now = new Date()) {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const diff = Math.max(0, next - now.getTime());
  return {
    hours: Math.floor(diff / 3_600_000),
    minutes: Math.floor((diff % 3_600_000) / 60_000),
    seconds: Math.floor((diff % 60_000) / 1000),
  };
}

/**
 * Client-side anti-autoclicker: allows at most `maxPerSecond` taps inside any
 * sliding one second window. Returns a function `(now) => boolean`.
 * The server applies its own, stricter check (netlify/functions/lib/rules.js).
 */
export function createTapLimiter(maxPerSecond = 15) {
  let stamps = [];
  return (now = Date.now()) => {
    stamps = stamps.filter((t) => now - t < 1000);
    if (stamps.length >= maxPerSecond) return false;
    stamps.push(now);
    return true;
  };
}

/** Referral bonus: 10% of what invited friends have earned, rounded down. */
export function calculateReferralBonus(referrals) {
  if (!Array.isArray(referrals)) return 0;
  const total = referrals.reduce((acc, r) => acc + (Number(r && r.balance) || 0), 0);
  return Math.floor(total * 0.1);
}

/** Stable avatar colour for a name, so the leaderboard does not flicker on re-render. */
export function avatarColor(name = "") {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return `hsl(${hash % 360}, 55%, 45%)`;
}

/** Two-letter initials for the leaderboard avatar. */
export function initials(name) {
  const clean = (name || "").replace(/^@/, "").trim();
  return clean ? clean.substring(0, 2).toUpperCase() : "??";
}

/** Reads the referrer id from a `?start=r12345` deep link. Returns null if absent. */
export function parseReferrerId(search) {
  const value = new URLSearchParams(search || "").get("start");
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  return digits.length > 0 && digits.length <= 20 ? digits : null;
}
