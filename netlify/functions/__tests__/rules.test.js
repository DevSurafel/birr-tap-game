const test = require("node:test");
const assert = require("node:assert/strict");
const { computeTapSync, currentEnergy, rateLimit, MAX_TAPS_PER_REQUEST } = require("../lib/rules");

const NOW = 1_766_000_000_000;
const user = (overrides = {}) => ({
  balance: 1000,
  tapBalance: 1000,
  energy: 500,
  battery: { level: 1, energy: 500 },
  timeRefill: { level: 1, duration: 10, step: 600 },
  tapValue: { level: 1, value: 1 },
  lastTapSyncAt: NOW - 5_000,
  ...overrides,
});

test("accepts a normal batch of taps", () => {
  const r = computeTapSync(user(), { taps: 40, now: NOW });
  assert.equal(r.acceptedTaps, 40);
  assert.equal(r.points, 40);
  assert.ok(r.energy < 500);
});

test("caps impossible tap rates (autoclickers)", () => {
  // 1 second since last sync: at most 20 taps/s + burst of 10.
  const r = computeTapSync(user({ lastTapSyncAt: NOW - 1_000 }), { taps: 500, now: NOW });
  assert.equal(r.acceptedTaps, 30);
  assert.equal(r.rejectedTaps, 470);
});

test("idle time does not bank unlimited taps", () => {
  assert.equal(rateLimit(user({ lastTapSyncAt: NOW - 3_600_000 }), NOW), 30 * 20 + 10);
});

test("taps are limited by energy and spend tapValue energy each", () => {
  const r = computeTapSync(user({ energy: 30, lastTapSyncAt: NOW - 1, tapValue: { value: 10 } }), { taps: 25, now: NOW });
  assert.equal(r.acceptedTaps, 3);
  assert.equal(r.points, 30);
  assert.ok(r.energy < 1);
});

test("energy refills over time up to the battery size", () => {
  // 10 minute full refill: 60 s refills 50 of 500 energy.
  assert.equal(Math.round(currentEnergy(user({ energy: 100, lastTapSyncAt: NOW - 60_000 }), NOW)), 150);
  assert.equal(currentEnergy(user({ energy: 490, lastTapSyncAt: NOW - 3_600_000 }), NOW), 500);
});

test("turbo multiplies points only while the server says turbo is active", () => {
  const active = computeTapSync(user({ turboUntil: NOW + 10_000 }), { taps: 10, turbo: true, now: NOW });
  assert.equal(active.turbo, true);
  assert.equal(active.points, 50);

  const forged = computeTapSync(user(), { taps: 10, turbo: true, now: NOW });
  assert.equal(forged.turbo, false);
  assert.equal(forged.points, 10);
});

test("rejects nonsense input safely", () => {
  assert.equal(computeTapSync(user(), { taps: -5, now: NOW }).acceptedTaps, 0);
  assert.equal(computeTapSync(user(), { taps: "abc", now: NOW }).acceptedTaps, 0);
  assert.ok(computeTapSync(user(), { taps: 1e9, now: NOW }).requestedTaps <= MAX_TAPS_PER_REQUEST);
  assert.equal(computeTapSync(user({ tapValue: { value: 1e6 } }), { taps: 1, now: NOW }).points, 50);
});
