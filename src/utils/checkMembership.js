// Asks the Netlify function (netlify/functions/check-membership.js) whether a
// Telegram user is a member of a chat. The bot token stays on the server.
export async function checkMembership(chatId, userId) {
  try {
    const params = new URLSearchParams({ chat_id: String(chatId), user_id: String(userId) });
    const response = await fetch(`/api/check-membership?${params.toString()}`);
    return await response.json();
  } catch (e) {
    console.error("Membership check failed:", e);
    return { ok: false };
  }
}
