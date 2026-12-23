import {
  LEVELS,
  avatarColor,
  calculateReferralBonus,
  createTapLimiter,
  formatCompact,
  formatNumber,
  getLevelForTapBalance,
  getLevelProgress,
  initials,
  isSameUtcDay,
  parseReferrerId,
  restoreEnergy,
  timeUntilUtcMidnight,
} from "./gameLogic";

describe("getLevelForTapBalance", () => {
  it("starts everyone in Iron", () => {
    expect(getLevelForTapBalance(0).name).toBe("Iron");
    expect(getLevelForTapBalance(999).name).toBe("Iron");
  });

  it("promotes exactly at each threshold", () => {
    for (const level of LEVELS) {
      expect(getLevelForTapBalance(level.minTapBalance).id).toBe(level.id);
    }
  });

  it("caps at Challenger and handles bad input", () => {
    expect(getLevelForTapBalance(1e12).name).toBe("Challenger");
    expect(getLevelForTapBalance(undefined).name).toBe("Iron");
    expect(getLevelForTapBalance(NaN).name).toBe("Iron");
  });

  it("uses the correct Diamond image path", () => {
    expect(getLevelForTapBalance(2_500_000).imgUrl).toBe("/diamond.webp");
  });
});

describe("getLevelProgress", () => {
  it("is 50% halfway through Bronze", () => {
    expect(getLevelProgress(1_000 + (50_000 - 1_000) / 2)).toBeCloseTo(50);
  });
  it("is 100% at the top league", () => {
    expect(getLevelProgress(30_000_000)).toBe(100);
  });
});

describe("formatNumber / formatCompact", () => {
  it("groups thousands with spaces", () => {
    expect(formatNumber(0)).toBe("0");
    expect(formatNumber(12345)).toBe("12 345");
    expect(formatNumber(999999)).toBe("999 999");
  });
  it("switches to millions", () => {
    expect(formatNumber(1_234_567)).toBe("1.235 M");
  });
  it("never prints NaN", () => {
    expect(formatNumber(undefined)).toBe("0");
    expect(formatCompact(null)).toBe("0");
  });
  it("compacts for lists", () => {
    expect(formatCompact(950)).toBe("950");
    expect(formatCompact(12_300)).toBe("12.3K");
    expect(formatCompact(4_500_000)).toBe("4.5M");
  });
});

describe("restoreEnergy", () => {
  const base = { maxEnergy: 500, durationMinutes: 10, steps: 600 };

  it("adds one step of energy per elapsed step", () => {
    // 600 steps over 10 minutes = one step per second, 500/600 energy per step.
    const result = restoreEnergy({ ...base, storedEnergy: 100, lastRefillTime: 1_000, now: 61_000 });
    expect(result).toBeCloseTo(100 + 60 * (500 / 600));
  });

  it("never exceeds the battery size", () => {
    const result = restoreEnergy({ ...base, storedEnergy: 400, lastRefillTime: 1, now: 1e9 });
    expect(result).toBe(500);
  });

  it("falls back to a full battery on corrupt storage", () => {
    expect(restoreEnergy({ ...base, storedEnergy: "abc", lastRefillTime: 1, now: 2 })).toBe(500);
  });

  it("ignores clocks that went backwards", () => {
    expect(restoreEnergy({ ...base, storedEnergy: 10, lastRefillTime: 5_000, now: 1_000 })).toBe(10);
  });
});

describe("daily reset helpers", () => {
  it("compares UTC calendar days", () => {
    expect(isSameUtcDay("2026-12-23T00:00:01Z", "2026-12-23T23:59:59Z")).toBe(true);
    expect(isSameUtcDay("2026-12-23T23:59:59Z", "2026-12-24T00:00:00Z")).toBe(false);
    expect(isSameUtcDay(null, new Date())).toBe(false);
  });

  it("counts down to UTC midnight", () => {
    expect(timeUntilUtcMidnight(new Date("2026-12-23T22:30:15Z"))).toEqual({ hours: 1, minutes: 29, seconds: 45 });
  });
});

describe("createTapLimiter", () => {
  it("allows up to N taps per second and then blocks", () => {
    const allow = createTapLimiter(3);
    expect([allow(0), allow(10), allow(20), allow(30)]).toEqual([true, true, true, false]);
  });

  it("frees capacity once the window slides", () => {
    const allow = createTapLimiter(2);
    allow(0);
    allow(100);
    expect(allow(500)).toBe(false);
    expect(allow(1001)).toBe(true);
  });
});

describe("referrals and leaderboard helpers", () => {
  it("gives 10% of friends' balances, rounded down", () => {
    expect(calculateReferralBonus([{ balance: 1005 }, { balance: 20 }, {}])).toBe(102);
    expect(calculateReferralBonus(undefined)).toBe(0);
  });

  it("builds stable colours and initials", () => {
    expect(avatarColor("surafel")).toBe(avatarColor("surafel"));
    expect(initials("@birr_fan")).toBe("BI");
    expect(initials("")).toBe("??");
  });

  it("parses referral deep links", () => {
    expect(parseReferrerId("?start=r123456")).toBe("123456");
    expect(parseReferrerId("?start=")).toBe(null);
    expect(parseReferrerId("")).toBe(null);
  });
});
