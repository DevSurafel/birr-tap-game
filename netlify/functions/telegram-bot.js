// Telegram bot webhook (POST /.netlify/functions/telegram-bot).
// Answers /start (and any other message) with a button that opens the Mini App,
// forwarding the referral payload so `?start=r<id>` deep links keep working.

const { Telegraf } = require("telegraf");

const WEB_APP_URL = process.env.WEB_APP_URL || "https://digital-birr.netlify.app/";
const COMMUNITY_URL = process.env.COMMUNITY_URL || "https://t.me/+p9ThUnIaaV0wYzZk";

// Escape characters that have a meaning in Telegram's legacy Markdown.
const escapeMarkdown = (text) => String(text).replace(/([_*`[])/g, "\\$1");

const welcomeMessage = (user) => {
  const name = user.username ? `@${user.username}` : user.first_name || "there";
  return (
    `Hey ${escapeMarkdown(name)}, welcome to [BIRR](${COMMUNITY_URL})!\n\n` +
    "Tap the coin, climb the leagues and invite friends to earn bonus points.\n\n" +
    "_BIRR points are in-game points only and have no monetary value._"
  );
};

const replyMarkup = (startPayload = "") => {
  const url = new URL(WEB_APP_URL);
  if (/^[A-Za-z0-9_-]{1,64}$/.test(startPayload)) url.searchParams.set("start", startPayload);
  return {
    reply_markup: {
      inline_keyboard: [
        [{ text: "Play now", web_app: { url: url.toString() } }],
        [{ text: "Join our community", url: COMMUNITY_URL }],
      ],
    },
  };
};

let bot = null;
function getBot() {
  if (bot) return bot;
  if (!process.env.TELEGRAM_BOT_TOKEN) throw new Error("Server is missing TELEGRAM_BOT_TOKEN");
  bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN);
  const greet = (ctx) =>
    ctx.replyWithMarkdown(welcomeMessage(ctx.message.from), {
      disable_web_page_preview: true,
      ...replyMarkup(ctx.startPayload),
    });
  bot.start(greet);
  bot.on("message", greet);
  return bot;
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  // Optional: set the same value as `secret_token` when registering the webhook.
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const header = event.headers && event.headers["x-telegram-bot-api-secret-token"];
  if (secret && header !== secret) {
    return { statusCode: 401, body: "Unauthorized" };
  }

  try {
    await getBot().handleUpdate(JSON.parse(event.body));
    return { statusCode: 200, body: "OK" };
  } catch (e) {
    console.error("telegram-bot handler failed:", e.message);
    // Return 200 so Telegram does not retry a bad update forever.
    return { statusCode: 200, body: "Ignored" };
  }
};

exports.welcomeMessage = welcomeMessage;
exports.replyMarkup = replyMarkup;
