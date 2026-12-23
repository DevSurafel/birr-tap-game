// Server-side game rules (anti-cheat). Pure functions, no I/O, unit tested in
// netlify/functions/lib/rules.test.js.

const MAX_TAPS_PER_SECOND = 20; // a fast human manages ~10-15 taps per second
const BURST_ALLOWANCE = 10; // small slack for network jitter
const MAX_RATE_WINDOW_MS = 30 * 1000; // idle time does not bank unlimited taps
const FIRST_SYNC_WINDOW_MS = 10 * 1000;
const MAX_TAPS_PER_REQUEST = 1000;
const TURBO_MULTIPLIER = 5;
const TURBO_GRACE_MS = 3 * 1000;

const clampInt = (value, min, max, fallback) => {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

const toMillis = (value) => {
  if (!value) return 0;
  if (typeof value === "number") return value;
  if (typeof value.toMillis === "function") return value.toMillis(); // Firestore Timestamp
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : 0;
};

/** Energy the player has right now, including what refilled since the last sync. */
function currentEnergy(user, now) {
  const maxEnergy = clampInt(user.battery && user.battery.energy, 1, 1_000_000, 500);
  const durationMin = Number(user.timeRefill && user.timeRefill.duration) || 10;
  const last = toMillis(user.lastTapSyncAt);
  const stored = Number(user.energy);
  if (!last || !Number.isFinite(stored)) return maxEnergy;
  const elapsed = Math.max(0, now - last);
  const refillPerMs = maxEnergy / (durationMin * 60 * 1000);
  return Math.min(maxEnergy, Math.max(0, stored) + elapsed * refillPerMs);
}

/** How many taps can plausibly have happened since the last accepted sync. */
function rateLimit(user, now) {
  const last = toMillis(user.lastTapSyncAt);
  const windowMs = last ? Math.min(Math.max(0, now - last), MAX_RATE_WINDOW_MS) : FIRST_SYNC_WINDOW_MS;
  return Math.floor((windowMs / 1000) * MAX_TAPS_PER_SECOND) + BURST_ALLOWANCE;
}

/**
 * Decides how many of the reported taps to accept and what they are worth.
 * @param {object} user Firestore user document
 * @param {{ taps: number, turbo?: boolean, now: number }} request
 */
function computeTapSync(user, { taps, turbo = false, now }) {
  const requested = clampInt(taps, 0, MAX_TAPS_PER_REQUEST, 0);
  const tapValue = clampInt(user.tapValue && user.tapValue.value, 1, 50, 1);
  const turboActive = Boolean(turbo) && toMillis(user.turboUntil) + TURBO_GRACE_MS >= now;
  const energy = currentEnergy(user, now);

  let accepted = Math.min(requested, rateLimit(user, now));
  if (!turboActive) {
    accepted = Math.min(accepted, Math.floor(energy / tapValue));
  }

  const points = accepted * tapValue * (turboActive ? TURBO_MULTIPLIER : 1);
  const newEnergy = turboActive ? energy : energy - accepted * tapValue;

  return {
    requestedTaps: requested,
    acceptedTaps: accepted,
    rejectedTaps: requested - accepted,
    points,
    turbo: turboActive,
    energy: Math.round(newEnergy * 100) / 100,
    lastTapSyncAt: now,
  };
}

module.exports = {
  computeTapSync,
  currentEnergy,
  rateLimit,
  MAX_TAPS_PER_SECOND,
  BURST_ALLOWANCE,
  MAX_TAPS_PER_REQUEST,
  TURBO_MULTIPLIER,
};
