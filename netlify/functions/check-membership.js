// Serverless membership check for task verification.
// The Telegram bot token is read from the environment and never shipped to the browser.
//
// GET /api/check-membership?chat_id=<chat>&user_id=<telegram user id>
// Responds with { ok, result: { status } } (same shape the client already expects).

// Only these chats can be queried, so the function is not an open proxy to the Bot API.
const ALLOWED_CHATS = (process.env.TELEGRAM_ALLOWED_CHAT_IDS ||
  "-1001379581154,-1001379581156,-1001379581159,-1002317598425")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const json = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  body: JSON.stringify(body),
});

exports.handler = async (event) => {
  if (event.httpMethod !== "GET") {
    return json(405, { ok: false, error: "Method Not Allowed" });
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    return json(500, { ok: false, error: "Server is missing TELEGRAM_BOT_TOKEN" });
  }

  const { chat_id: chatId, user_id: userId } = event.queryStringParameters || {};
  if (!chatId || !ALLOWED_CHATS.includes(chatId)) {
    return json(400, { ok: false, error: "Unknown chat_id" });
  }
  if (!userId || !/^\d{1,20}$/.test(userId)) {
    return json(400, { ok: false, error: "Invalid user_id" });
  }

  try {
    const url = `https://api.telegram.org/bot${token}/getChatMember?chat_id=${encodeURIComponent(chatId)}&user_id=${userId}`;
    const res = await fetch(url);
    const data = await res.json();
    if (!data.ok) {
      return json(200, { ok: false, error: data.description || "Telegram API error" });
    }
    return json(200, { ok: true, result: { status: data.result.status } });
  } catch (e) {
    console.error("check-membership failed:", e.message);
    return json(502, { ok: false, error: "Could not reach Telegram" });
  }
};
