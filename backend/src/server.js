import mongoose from "mongoose";
import { checkConfig } from "./config.js";
import { app } from "./app.js";
checkConfig();
await mongoose.connect(process.env.MONGODB_URI);
const server = app.listen(Number(process.env.PORT || 5000), "0.0.0.0", () =>
  console.log("Store API listening on port " + (process.env.PORT || 5000)),
);

// Let the host finish active requests before replacing the process.
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.once(signal, () => {
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  });
}
