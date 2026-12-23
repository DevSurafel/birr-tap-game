const test = require("node:test");
const assert = require("node:assert/strict");
const { verifyInitData, signInitData, buildDataCheckString } = require("../lib/telegramAuth");

const TOKEN = "123456:TEST-ONLY-TOKEN";
const NOW = 1_766_000_000_000;

function makeInitData(fields, token = TOKEN) {
  const params = new URLSearchParams(fields);
  params.set("hash", signInitData(buildDataCheckString(params), token));
  return params.toString();
}

const fields = () => ({
  auth_date: String(Math.floor(NOW / 1000) - 60),
  query_id: "AAE-test",
  user: JSON.stringify({ id: 42, first_name: "Abebe", username: "abebe" }),
});

test("accepts correctly signed initData", () => {
  const result = verifyInitData(makeInitData(fields()), TOKEN, { now: NOW });
  assert.equal(result.ok, true);
  assert.equal(result.user.id, 42);
});

test("rejects data signed with another bot token", () => {
  const result = verifyInitData(makeInitData(fields(), "999:OTHER"), TOKEN, { now: NOW });
  assert.deepEqual(result, { ok: false, error: "Invalid signature" });
});

test("rejects tampered user ids", () => {
  const tampered = makeInitData(fields()).replace("%22id%22%3A42", "%22id%22%3A43");
  assert.equal(verifyInitData(tampered, TOKEN, { now: NOW }).error, "Invalid signature");
});

test("rejects expired initData", () => {
  const old = { ...fields(), auth_date: String(Math.floor(NOW / 1000) - 3 * 86400) };
  assert.equal(verifyInitData(makeInitData(old), TOKEN, { now: NOW }).error, "initData expired");
});

test("rejects missing input and missing server token", () => {
  assert.equal(verifyInitData("", TOKEN).ok, false);
  assert.equal(verifyInitData("a=b", TOKEN).error, "Missing hash");
  assert.equal(verifyInitData(makeInitData(fields()), "").ok, false);
});
