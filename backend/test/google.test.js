import { test, before, after, mock } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import request from "supertest";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { app } from "../src/app.js";
import { googleClient } from "../src/services/google.js";
import { User, GoogleChallenge } from "../src/models/index.js";

const clientId = "test-client.apps.googleusercontent.com";
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
let database;
before(async () => {
  process.env.GOOGLE_CLIENT_ID = clientId;
  process.env.JWT_SECRET = randomBytes(48).toString("hex");
  process.env.NODE_ENV = "test";
  database = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  await mongoose.connect(database.getUri("google_auth_test"));
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  // Replace only Google's network certificate lookup. Real RSA, issuer, audience
  // and timestamp verification still runs in the official Google library.
  mock.method(googleClient, "getFederatedSignonCertsAsync", async () => ({
    certs: { test: publicKey.export({ type: "spki", format: "pem" }) }, format: "PEM",
  }));
});
after(async () => {
  mock.restoreAll();
  await mongoose.disconnect();
  await database?.stop();
});
async function challenge() {
  const res = await request(app).get("/api/auth/google").expect(200);
  return { nonce: res.body.nonce, cookie: res.headers["set-cookie"][0].split(";")[0] };
}
function credential(nonce, overrides = {}, key = privateKey) {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign({
    iss: "https://accounts.google.com", aud: clientId, iat: now, exp: now + 300,
    sub: "google-customer-1", email: "google-buyer@example.test", email_verified: true,
    name: "Google Buyer", nonce, ...overrides,
  }, key, { algorithm: "RS256", keyid: "test" });
}
function login(c, overrides = {}, extra = {}) {
  return request(app).post("/api/auth/google").set("Cookie", c.cookie)
    .send({ credential: credential(c.nonce, overrides), ...extra });
}

test("Google remains optional and does not expose secrets in configuration", async () => {
  delete process.env.GOOGLE_CLIENT_ID;
  const disabled = await request(app).get("/api/auth/google").expect(200);
  assert.deepEqual(disabled.body, { enabled: false });
  assert.equal(disabled.headers["set-cookie"], undefined);
  await request(app).post("/api/auth/google").send({ credential: "invalid" }).expect(400);
  process.env.GOOGLE_CLIENT_ID = clientId;
  const enabled = await request(app).get("/api/auth/google").expect(200);
  assert.deepEqual(Object.keys(enabled.body).sort(), ["clientId", "enabled", "nonce"]);
  assert.equal(enabled.headers["cache-control"], "no-store");
  assert.match(enabled.headers["set-cookie"][0], /HttpOnly; SameSite=Strict/);
  assert.match(enabled.headers["content-security-policy"], /https:\/\/accounts.google.com\/gsi\/client/);
  assert.equal(enabled.headers["cross-origin-opener-policy"], "same-origin-allow-popups");
  process.env.NODE_ENV = "production";
  const secure = await request(app).get("/api/auth/google").expect(200);
  assert.match(secure.headers["set-cookie"][0], /^__Host-store-google=/);
  assert.match(secure.headers["set-cookie"][0], /Secure/);
  process.env.NODE_ENV = "test";
});

test("verified Google signup creates a customer, preserves identity on return and hides provider identifiers", async () => {
  const c = await challenge();
  const first = await login(c, {}, { role: "admin", email: "injected@example.test" }).expect(200);
  assert.equal(first.body.user.role, "customer");
  assert.equal(first.body.user.email, "google-buyer@example.test");
  assert.equal(first.body.user.googleConnected, true);
  const record = await User.findById(first.body.user._id).select("+passwordHash");
  assert.equal(record.passwordHash, undefined);
  const second = await login(await challenge(), { email: "changed@example.test" }).expect(200);
  assert.equal(second.body.user._id, first.body.user._id);
  assert.equal(await User.countDocuments({ googleSub: "google-customer-1" }), 1);
  const me = await request(app).get("/api/me").auth(first.body.token, { type: "bearer" }).expect(200);
  assert.equal(me.body.googleSub, undefined);
  assert.equal(me.body.passwordHash, undefined);
  assert.equal(me.body.googleConnected, true);
  await request(app).get("/api/admin/overview").auth(first.body.token, { type: "bearer" }).expect(403);
  await request(app).post("/api/auth/login")
    .send({ email: record.email, password: "anything" }).expect(401);
});

test("credentials require the initiating browser, expire, and cannot be replayed", async () => {
  const c = await challenge();
  await request(app).post("/api/auth/google").send({ credential: credential(c.nonce) }).expect(401);
  const other = await challenge();
  await request(app).post("/api/auth/google").set("Cookie", other.cookie)
    .send({ credential: credential(c.nonce) }).expect(401);
  await login(c).expect(200);
  await login(c).expect(401);
  const expired = await challenge();
  await GoogleChallenge.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  await login(expired).expect(401);
});

test("incorrect audience, issuer, signature, expiry, verification or nonce are rejected", async () => {
  for (const bad of [
    { aud: "another-client" }, { iss: "https://attacker.example" },
    { iat: Math.floor(Date.now() / 1000) - 7200, exp: Math.floor(Date.now() / 1000) - 3600 },
    { email_verified: false }, { nonce: "wrong-nonce" }, { email: "invalid" }, { sub: "" },
  ]) await login(await challenge(), bad).expect(401);
  const wrongKey = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
  const c = await challenge();
  await request(app).post("/api/auth/google").set("Cookie", c.cookie)
    .send({ credential: credential(c.nonce, {}, wrongKey) }).expect(401);
  await request(app).post("/api/auth/google").send({ credential: { email: "fake" } }).expect(400);
});

test("existing accounts require authenticated linking, preserve password and role, and reject another email", async () => {
  const details = { name: "Existing Owner", email: "owner@example.test", password: "owner-password-test" };
  const registered = await request(app).post("/api/auth/register").send(details).expect(201);
  await User.updateOne({ _id: registered.body.user._id }, { $set: { role: "admin" } });
  const claims = { sub: "google-owner", email: details.email };
  await login(await challenge(), claims).expect(409);
  assert.equal((await User.findById(registered.body.user._id)).googleSub, undefined);
  const c = await challenge();
  await request(app).post("/api/auth/google/link").set("Cookie", c.cookie)
    .send({ credential: credential(c.nonce, claims) }).expect(401);
  await request(app).post("/api/auth/google/link").auth(registered.body.token, { type: "bearer" })
    .set("Cookie", c.cookie).send({ credential: credential(c.nonce) }).expect(400);
  const valid = await challenge();
  const connected = await request(app).post("/api/auth/google/link")
    .auth(registered.body.token, { type: "bearer" }).set("Cookie", valid.cookie)
    .send({ credential: credential(valid.nonce, claims) }).expect(200);
  assert.equal(connected.body.user.role, "admin");
  assert.equal(connected.body.user.googleConnected, true);
  const viaGoogle = await login(await challenge(), claims).expect(200);
  assert.equal(viaGoogle.body.user._id, registered.body.user._id);
  await request(app).get("/api/admin/overview").auth(viaGoogle.body.token, { type: "bearer" }).expect(200);
  await request(app).post("/api/auth/login").send(details).expect(200);
  const replacement = await challenge();
  await request(app).post("/api/auth/google/link").auth(registered.body.token, { type: "bearer" })
    .set("Cookie", replacement.cookie)
    .send({ credential: credential(replacement.nonce, { ...claims, sub: "different-subject" }) }).expect(409);
});

test("concurrent Google registration keeps exactly one account", async () => {
  const [a, b] = await Promise.all([challenge(), challenge()]);
  const claims = { sub: "google-race", email: "race@example.test" };
  const results = await Promise.all([login(a, claims), login(b, claims)]);
  assert.deepEqual(results.map(result => result.status), [200, 200]);
  assert.equal(results[0].body.user._id, results[1].body.user._id);
  assert.equal(await User.countDocuments({ email: claims.email }), 1);
});
