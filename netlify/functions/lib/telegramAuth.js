// Verifies Telegram Mini App `initData` on the server.
// https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
//
// The client sends window.Telegram.WebApp.initData (a query string). We rebuild
// the data-check-string, sign it with a key derived from the bot token and
// compare it to the `hash` Telegram added. Only then is the user id trusted.

const crypto = require("crypto");

const DEFAULT_MAX_AGE_SECONDS = 24 * 60 * 60;

function buildDataCheckString(params) {
  return [...params.entries()]
    .filter(([key]) => key !== "hash")
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
}

function signInitData(dataCheckString, botToken) {
  const secretKey = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
  return crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
}

/**
 * @returns {{ ok: true, user: object, authDate: number } | { ok: false, error: string }}
 */
function verifyInitData(initData, botToken, { now = Date.now(), maxAgeSeconds = DEFAULT_MAX_AGE_SECONDS } = {}) {
  if (!botToken) return { ok: false, error: "Server is missing TELEGRAM_BOT_TOKEN" };
  if (typeof initData !== "string" || initData.length === 0 || initData.length > 4096) {
    return { ok: false, error: "Missing initData" };
  }

  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash || !/^[a-f0-9]{64}$/.test(hash)) return { ok: false, error: "Missing hash" };

  const expected = signInitData(buildDataCheckString(params), botToken);
  const valid = crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(hash, "hex"));
  if (!valid) return { ok: false, error: "Invalid signature" };

  const authDate = Number(params.get("auth_date"));
  if (!Number.isFinite(authDate) || now / 1000 - authDate > maxAgeSeconds) {
    return { ok: false, error: "initData expired" };
  }

  let user;
  try {
    user = JSON.parse(params.get("user") || "null");
  } catch (e) {
    return { ok: false, error: "Malformed user" };
  }
  if (!user || !Number.isSafeInteger(user.id)) return { ok: false, error: "Missing user" };

  return { ok: true, user, authDate };
}

module.exports = { verifyInitData, signInitData, buildDataCheckString };
