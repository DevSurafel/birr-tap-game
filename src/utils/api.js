// Client for the server-validated endpoints in netlify/functions.
// Enabled with REACT_APP_SERVER_VALIDATION=true (see README). When disabled the
// game falls back to writing progress straight to Firestore.

export const SERVER_VALIDATION = process.env.REACT_APP_SERVER_VALIDATION === "true";

const initData = () => (window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData) || "";

async function post(path, payload) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Telegram-Init-Data": initData() },
    body: JSON.stringify(payload),
  });
  let data;
  try {
    data = await response.json();
  } catch (e) {
    data = { ok: false, error: `HTTP ${response.status}` };
  }
  return { status: response.status, ...data };
}

/** Reports a batch of taps. Resolves to { ok, acceptedTaps, balance, tapBalance, energy, ... }. */
export const syncTaps = (taps, turbo = false) => post("/api/sync-taps", { taps, turbo });

/** Claims a social task. The server checks membership and pays the reward once. */
export const claimTask = (taskId) => post("/api/claim-task", { taskId });
