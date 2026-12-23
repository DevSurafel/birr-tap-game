// Lazily initialises the Firebase Admin SDK from the FIREBASE_SERVICE_ACCOUNT
// environment variable (the service-account JSON, raw or base64 encoded).
// Admin writes bypass Firestore security rules, so only server code uses it.

let cached = null;

function parseServiceAccount(raw) {
  if (!raw) throw new Error("Server is missing FIREBASE_SERVICE_ACCOUNT");
  const text = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
  const account = JSON.parse(text);
  if (account.private_key) account.private_key = account.private_key.replace(/\\n/g, "\n");
  return account;
}

function getDb() {
  if (cached) return cached;
  // Required lazily so unit tests of the pure helpers do not need the SDK.
  const { initializeApp, cert, getApps } = require("firebase-admin/app");
  const { getFirestore } = require("firebase-admin/firestore");
  if (!getApps().length) {
    initializeApp({ credential: cert(parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT)) });
  }
  cached = getFirestore();
  return cached;
}

module.exports = { getDb, parseServiceAccount };
