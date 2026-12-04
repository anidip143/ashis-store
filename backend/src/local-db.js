import { MongoMemoryReplSet } from "mongodb-memory-server";
import { mkdirSync, existsSync, readFileSync } from "node:fs";
import mongoose from "mongoose";
import { fileURLToPath } from "node:url";
import "./config.js";
const serve = process.argv.includes("--serve");
const origin = "http://127.0.0.1:" + (process.env.PORT || 5000);

// A second launcher must not open the running store's database directory.
if (serve) {
  const home = await fetch(origin, { signal: AbortSignal.timeout(3000) }).catch(
    (error) => {
      if (error.cause?.code === "ECONNREFUSED") return null;
      throw error;
    },
  );
  if (home) {
    if (home.ok && (await home.text()).includes("<title>Ashis's Store")) {
      const response = await fetch(origin + "/api/products", {
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok && Array.isArray(await response.json())) {
        console.log("Store already running. Open " + origin);
        process.exit(0);
      }
    }
    throw Error("The local HTTP port is occupied. Check the existing server at " + origin);
  }
}
const dbPath = fileURLToPath(
  new URL(
    serve ? "../../.local-db/store/" : "../../.local-db/",
    import.meta.url,
  ),
);
mkdirSync(dbPath, { recursive: true });
// MongoDB persists its replica member address between launches.
const savedPort = new URL("../../.local-db/store-port", import.meta.url);
const port = serve ? (existsSync(savedPort) ? Number(readFileSync(savedPort,"utf8").trim()) : 27018) : 27017;
const db = await MongoMemoryReplSet.create({
  instanceOpts: [{ port, dbPath }],
  replSet: { name: "rs0", storageEngine: "wiredTiger" },
});
console.log("Local MongoDB ready at " + db.getUri("ashis_store"));
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, async () => {
    await db.stop({ doCleanup: false });
    process.exit();
  });
if (serve) {
  process.env.MONGODB_URI = db.getUri("ashis_store");
  await mongoose.connect(process.env.MONGODB_URI);
  const markers = mongoose.connection.collection("local_setup");
  const initialized = await markers.findOne({ _id: "sample-catalogue" });
  await mongoose.disconnect();
  if (!initialized) {
    await import("./seed.js");
    await mongoose.connect(process.env.MONGODB_URI);
    await mongoose.connection
      .collection("local_setup")
      .updateOne(
        { _id: "sample-catalogue" },
        { $set: { ready: true } },
        { upsert: true },
      );
    await mongoose.disconnect();
  }
  await import("./server.js");
  const [home, response] = await Promise.all([
    fetch(origin),
    fetch(origin + "/api/products"),
  ]);
  if (!home.ok || !response.ok) throw Error("Store startup check failed");
  console.log(
    "Store available at " +
      origin +
      " with " +
      (await response.json()).length +
      " products.",
  );
}
