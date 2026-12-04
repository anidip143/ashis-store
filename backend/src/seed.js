import mongoose from "mongoose";
import bcrypt from "bcrypt";
import { checkConfig } from "./config.js";
import { User, Category, Product, storeSettings } from "./models/index.js";
import { categories, products, categoryImages } from "../../shared/catalog.js";
checkConfig();
await mongoose.connect(process.env.MONGODB_URI);
try {
  const groups = new Map();
  for (const name of categories) {
    const c = await Category.findOneAndUpdate(
      { name },
      { $setOnInsert: { image: categoryImages[name] } },
      { upsert: true, new: true },
    );
    groups.set(name, c._id);
  }
  for (const p of products)
    await Product.updateOne(
      { name: p.name },
      { $setOnInsert: { ...p, category: groups.get(p.category) } },
      { upsert: true, runValidators: true },
    );
  await storeSettings();
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (ADMIN_EMAIL || ADMIN_PASSWORD) {
    if (
      !ADMIN_EMAIL?.includes("@") ||
      !ADMIN_PASSWORD ||
      ADMIN_PASSWORD.length < 12 ||
      Buffer.byteLength(ADMIN_PASSWORD) > 72
    )
      throw Error("Set an admin email and a 12–72 byte password.");
    const existing = await User.findOne({ email: ADMIN_EMAIL.toLowerCase() });
    if (existing && existing.role !== "admin")
      throw Error("Admin email belongs to a customer. Choose another email.");
    if (!existing)
      await User.create({
        name: "Store Admin",
        email: ADMIN_EMAIL,
        passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 12),
        role: "admin",
      });
  }
  console.log(
    "Seeded " +
      products.length +
      " groceries and " +
      categories.length +
      " categories.",
  );
} finally {
  await mongoose.disconnect();
}
