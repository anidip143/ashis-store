import mongoose from "mongoose";
import { checkConfig } from "./config.js";
import { app } from "./app.js";
checkConfig();
await mongoose.connect(process.env.MONGODB_URI);
app.listen(Number(process.env.PORT || 5000), () =>
  console.log("Store API listening on port " + (process.env.PORT || 5000)),
);
