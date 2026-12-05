import express from "express";
import mongoose from "mongoose";
import helmet from "helmet";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { account } from "./routes/account.js";
import { orders } from "./routes/orders.js";
import { admin } from "./routes/admin.js";
import { deliveries } from "./routes/deliveries.js";
import { Category, Product, storeSettings } from "./models/index.js";
import { products } from "./controllers/catalog.js";
import { errors, fail } from "./middleware/security.js";
import { onlineEnabled } from "./config.js";
import { id } from "./utils/validate.js";
export const app = express();
if (process.env.RENDER === "true") app.set("trust proxy", 1);
app.use(
  helmet({
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    contentSecurityPolicy: {
      directives: {
        "img-src": ["'self'", "https:", "data:"],
        "script-src": ["'self'", "https://checkout.razorpay.com", "https://accounts.google.com/gsi/client"],
        "frame-src": ["'self'", "https://*.razorpay.com", "https://accounts.google.com/gsi/"],
        "connect-src": ["'self'", "https://*.razorpay.com", "https://accounts.google.com/gsi/"],
        "style-src": ["'self'", "'unsafe-inline'", "https://accounts.google.com/gsi/style"],
        "upgrade-insecure-requests": null,
      },
    },
  }),
);
app.use(express.json({ limit: "64kb" }));
app.use((req, res, next) => {
  req.body ??= {};
  next();
});
app.get("/api/health", (req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.set("Cache-Control", "no-store");
  res.status(ready ? 200 : 503).json({ status: ready ? "ready" : "unavailable" });
});
app.get("/api/products", products);
app.get("/api/products/:id", async (req, res) => {
  const p = await Product.findById(id(req.params.id)).populate("category");
  if (!p) fail(404, "Product not found.");
  res.json(p);
});
app.get("/api/categories", async (req, res) =>
  res.json(await Category.find().sort({ _id: 1 })),
);
app.get("/api/settings", async (req, res) =>
  res.json({ ...(await storeSettings()).toObject(), online: onlineEnabled() }),
);
app.get("/api/serviceability/:pin", async (req, res) =>
  res.json({
    available: (await storeSettings()).pins.includes(req.params.pin),
  }),
);
app.use("/api", account);
app.use("/api/orders", orders);
app.use("/api/admin", admin);
app.use("/api/deliveries", deliveries);
app.use("/api", (req, res) =>
  res.status(404).json({ message: "API route not found." }),
);
const dist = fileURLToPath(new URL("../../frontend/dist/", import.meta.url));
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get("/{*path}", (req, res) => res.sendFile("index.html", { root: dist }));
}
app.use(errors);
