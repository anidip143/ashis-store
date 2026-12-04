import mongoose from "mongoose";
import { checkConfig } from "./config.js";

// The hosted database persists independently of the web service filesystem.
checkConfig();
await mongoose.connect(process.env.MONGODB_URI);
const initialized = await mongoose.connection
  .collection("store_setup")
  .findOne({ _id: "initial-catalogue" });
await mongoose.disconnect();

if (!initialized) {
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
    throw Error("Set ADMIN_EMAIL and ADMIN_PASSWORD for the first hosted startup.");
  }
  await import("./seed.js");
  await mongoose.connect(process.env.MONGODB_URI);
  await mongoose.connection.collection("store_setup").updateOne(
    { _id: "initial-catalogue" },
    { $set: { completedAt: new Date() } },
    { upsert: true },
  );
  await mongoose.disconnect();
}

await import("./server.js");
