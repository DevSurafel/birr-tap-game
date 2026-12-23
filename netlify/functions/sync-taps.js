// POST /api/sync-taps   { taps: number, turbo?: boolean }
// Header: X-Telegram-Init-Data: <window.Telegram.WebApp.initData>
//
// Server-validated tap sync. The client reports how many taps happened, never a
// balance. The server verifies the Telegram signature, then applies the
// rate limit and energy rules from lib/rules.js inside a Firestore transaction.

const { verifyInitData } = require("./lib/telegramAuth");
const { computeTapSync } = require("./lib/rules");
const { getDb } = require("./lib/firebaseAdmin");
const { json, parseJsonBody, getInitData } = require("./lib/http");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { ok: false, error: "Method Not Allowed" });

  let body;
  try {
    body = parseJsonBody(event);
  } catch (e) {
    return json(400, { ok: false, error: "Invalid JSON body" });
  }

  const auth = verifyInitData(getInitData(event, body), process.env.TELEGRAM_BOT_TOKEN);
  if (!auth.ok) return json(401, { ok: false, error: auth.error });

  const taps = Number(body.taps);
  if (!Number.isInteger(taps) || taps < 1) return json(400, { ok: false, error: "taps must be a positive integer" });

  try {
    const db = getDb();
    const userRef = db.collection("telegramUsers").doc(String(auth.user.id));
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists) return null;
      const user = snap.data();
      const sync = computeTapSync(user, { taps, turbo: Boolean(body.turbo), now: Date.now() });
      const balance = (Number(user.balance) || 0) + sync.points;
      const tapBalance = (Number(user.tapBalance) || 0) + sync.points;
      tx.update(userRef, { balance, tapBalance, energy: sync.energy, lastTapSyncAt: sync.lastTapSyncAt });
      return { ...sync, balance, tapBalance };
    });

    if (!result) return json(404, { ok: false, error: "User not found" });
    return json(200, { ok: true, ...result });
  } catch (e) {
    console.error("sync-taps failed:", e.message);
    return json(500, { ok: false, error: "Could not sync taps" });
  }
};
