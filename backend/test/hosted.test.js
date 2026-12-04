import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

test("hosted startup seeds once and serves the storefront and authenticated API", { timeout: 60000 }, async () => {
  const database = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  const uri = database.getUri("hosted_test");
  const client = new mongoose.mongo.MongoClient(uri);
  let child;
  const portReservation = createServer();
  await new Promise(resolve => portReservation.listen(0, "127.0.0.1", resolve));
  const port = portReservation.address().port;
  await new Promise(resolve => portReservation.close(resolve));
  const origin = "http://127.0.0.1:" + port;
  const email = "hosted@example.test";
  const password = randomBytes(24).toString("hex");
  const env = {
    ...process.env,
    PORT: String(port), MONGODB_URI: uri,
    JWT_SECRET: randomBytes(48).toString("hex"),
    ADMIN_EMAIL: email, ADMIN_PASSWORD: password,
    RENDER: "true",
  };
  async function launch() {
    child = spawn(process.execPath, [fileURLToPath(new URL("../src/hosted.js", import.meta.url))], { env, stdio: "ignore" });
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) throw Error("Hosted startup failed with exit code " + child.exitCode);
      const health = await fetch(origin + "/api/health", { signal: AbortSignal.timeout(1000) }).catch(() => null);
      if (health?.ok) return;
      await delay(100);
    }
    throw Error("Hosted startup did not become healthy.");
  }
  async function stop() {
    if (!child || child.exitCode !== null) return;
    const exited = once(child, "exit");
    child.kill("SIGTERM");
    await exited;
  }
  try {
    await client.connect();
    await launch();
    if (existsSync(new URL("../../frontend/dist/index.html", import.meta.url))) {
      const home = await fetch(origin);
      assert.equal(home.status, 200);
      assert.match(await home.text(), /Ashis's Store/);
    }
    const login = await fetch(origin + "/api/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(login.status, 200);
    assert.equal((await login.json()).user.role, "admin");
    const db = client.db();
    assert.equal(await db.collection("products").countDocuments(), 36);
    await stop();
    await db.collection("products").deleteOne({ name: "Farm Fresh Tomatoes" });
    await launch();
    assert.equal(await db.collection("products").countDocuments(), 35);
    assert.equal(await db.collection("users").countDocuments({ role: "admin" }), 1);
    assert.ok(await db.collection("store_setup").findOne({ _id: "initial-catalogue" }));
  } finally {
    await stop();
    await client.close();
    await database.stop();
  }
});
