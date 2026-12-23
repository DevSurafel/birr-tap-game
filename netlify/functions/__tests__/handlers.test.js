// End-to-end tests of the function handlers with an in-memory Firestore stub.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { signInitData, buildDataCheckString } = require("../lib/telegramAuth");

const TOKEN = "123456:TEST-ONLY-TOKEN";
process.env.TELEGRAM_BOT_TOKEN = TOKEN;

// Minimal stand-in for the Admin SDK: collection().doc() refs + runTransaction.
function fakeDb(initial) {
  const store = new Map(Object.entries(initial));
  const ref = (col, id) => ({ key: `${col}/${id}` });
  const db = {
    store,
    collection: (col) => ({ doc: (id) => ref(col, id) }),
    runTransaction: async (fn) =>
      fn({
        get: async (r) => ({ exists: store.has(r.key), data: () => ({ ...store.get(r.key) }) }),
        update: (r, data) => store.set(r.key, { ...store.get(r.key), ...data }),
        set: (r, data, opts) => store.set(r.key, opts && opts.merge ? { ...(store.get(r.key) || {}), ...data } : data),
      }),
  };
  return db;
}

function withDb(db) {
  const adminPath = path.join(__dirname, "../lib/firebaseAdmin.js");
  require.cache[adminPath] = { id: adminPath, filename: adminPath, loaded: true, exports: { getDb: () => db } };
  for (const name of ["sync-taps", "claim-task"]) delete require.cache[path.join(__dirname, `../${name}.js`)];
}

function initData(userId) {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    user: JSON.stringify({ id: userId, first_name: "Test" }),
  });
  params.set("hash", signInitData(buildDataCheckString(params), TOKEN));
  return params.toString();
}

const call = (handler, userId, body) =>
  handler({ httpMethod: "POST", headers: { "x-telegram-init-data": initData(userId) }, body: JSON.stringify(body) });

const newUser = () => ({
  balance: 100,
  tapBalance: 100,
  energy: 500,
  battery: { energy: 500 },
  timeRefill: { duration: 10 },
  tapValue: { value: 2 },
  lastTapSyncAt: Date.now() - 2000,
});

test("sync-taps credits accepted taps and trims impossible ones", async () => {
  const db = fakeDb({ "telegramUsers/7": newUser() });
  withDb(db);
  const { handler } = require("../sync-taps");

  const ok = JSON.parse((await call(handler, 7, { taps: 10 })).body);
  assert.equal(ok.acceptedTaps, 10);
  assert.equal(ok.balance, 120);
  assert.equal(db.store.get("telegramUsers/7").tapBalance, 120);

  const flood = JSON.parse((await call(handler, 7, { taps: 900 })).body);
  assert.ok(flood.acceptedTaps < 900);
  assert.ok(flood.rejectedTaps > 0);
});

test("sync-taps rejects unsigned requests and unknown users", async () => {
  withDb(fakeDb({}));
  const { handler } = require("../sync-taps");
  const unsigned = await handler({ httpMethod: "POST", headers: {}, body: JSON.stringify({ taps: 1 }) });
  assert.equal(unsigned.statusCode, 401);
  assert.equal((await call(handler, 8, { taps: 1 })).statusCode, 404);
});

test("claim-task pays once and refuses a second claim", async () => {
  const db = fakeDb({ "telegramUsers/9": newUser() });
  withDb(db);
  const originalFetch = global.fetch;
  global.fetch = async () => ({ json: async () => ({ ok: true, result: { status: "member" } }) });
  try {
    const { handler } = require("../claim-task");
    const first = await call(handler, 9, { taskId: "task_tele_1" });
    assert.equal(first.statusCode, 200);
    assert.equal(JSON.parse(first.body).balance, 100 + 50000);

    const second = await call(handler, 9, { taskId: "task_tele_1" });
    assert.equal(second.statusCode, 409);
    assert.equal(db.store.get("telegramUsers/9").balance, 100 + 50000);

    assert.equal((await call(handler, 9, { taskId: "nope" })).statusCode, 400);
  } finally {
    global.fetch = originalFetch;
  }
});

test("claim-task refuses non-members", async () => {
  withDb(fakeDb({ "telegramUsers/10": newUser() }));
  const originalFetch = global.fetch;
  global.fetch = async () => ({ json: async () => ({ ok: true, result: { status: "left" } }) });
  try {
    const { handler } = require("../claim-task");
    assert.equal((await call(handler, 10, { taskId: "task_geek" })).statusCode, 403);
  } finally {
    global.fetch = originalFetch;
  }
});
