// POST /api/claim-task   { taskId: string }
// Header: X-Telegram-Init-Data: <window.Telegram.WebApp.initData>
//
// Verifies the Telegram signature, checks chat membership with the Bot API on
// the server, and pays the reward exactly once (Firestore transaction on
// userTasks/<userId>_<taskId>). Rewards come from src/config/socialTasks.json,
// the same file the UI renders, so the client cannot choose the amount.

const { verifyInitData } = require("./lib/telegramAuth");
const { getDb } = require("./lib/firebaseAdmin");
const { json, parseJsonBody, getInitData } = require("./lib/http");
const TASKS = require("../../src/config/socialTasks.json");

const MEMBER_STATUSES = new Set(["member", "administrator", "creator"]);

async function isChatMember(chatId, userId, token) {
  const url = `https://api.telegram.org/bot${token}/getChatMember?chat_id=${encodeURIComponent(chatId)}&user_id=${userId}`;
  const res = await fetch(url);
  const data = await res.json();
  return Boolean(data.ok && MEMBER_STATUSES.has(data.result.status));
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { ok: false, error: "Method Not Allowed" });

  let body;
  try {
    body = parseJsonBody(event);
  } catch (e) {
    return json(400, { ok: false, error: "Invalid JSON body" });
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const auth = verifyInitData(getInitData(event, body), token);
  if (!auth.ok) return json(401, { ok: false, error: auth.error });

  const task = TASKS.find((t) => t.id === body.taskId);
  if (!task) return json(400, { ok: false, error: "Unknown task" });

  const userId = String(auth.user.id);
  try {
    if (task.chatId && !(await isChatMember(task.chatId, userId, token))) {
      return json(403, { ok: false, error: "Not a member yet" });
    }

    const db = getDb();
    const userRef = db.collection("telegramUsers").doc(userId);
    const taskRef = db.collection("userTasks").doc(`${userId}_${task.id}`);

    const balance = await db.runTransaction(async (tx) => {
      const [userSnap, taskSnap] = await Promise.all([tx.get(userRef), tx.get(taskRef)]);
      if (!userSnap.exists) throw Object.assign(new Error("User not found"), { status: 404 });
      if (taskSnap.exists && taskSnap.data().completed) {
        throw Object.assign(new Error("Task already claimed"), { status: 409 });
      }
      const newBalance = (Number(userSnap.data().balance) || 0) + task.reward;
      tx.set(taskRef, { userId, taskId: task.id, completed: true, claimedAt: Date.now() }, { merge: true });
      tx.update(userRef, { balance: newBalance });
      return newBalance;
    });

    return json(200, { ok: true, reward: task.reward, balance });
  } catch (e) {
    if (e.status) return json(e.status, { ok: false, error: e.message });
    console.error("claim-task failed:", e.message);
    return json(500, { ok: false, error: "Could not claim task" });
  }
};
