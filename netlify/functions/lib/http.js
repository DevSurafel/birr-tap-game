// Small helpers shared by the Netlify functions.

const json = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  body: JSON.stringify(body),
});

function parseJsonBody(event) {
  if (!event.body) return {};
  const raw = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
  if (raw.length > 8192) throw new Error("Body too large");
  return JSON.parse(raw);
}

// Telegram passes initData in a header so it never ends up in URLs or logs.
const getInitData = (event, body) =>
  (event.headers && (event.headers["x-telegram-init-data"] || event.headers["X-Telegram-Init-Data"])) ||
  (body && body.initData) ||
  "";

module.exports = { json, parseJsonBody, getInitData };
