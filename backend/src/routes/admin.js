import { Router } from "express";
import { auth, admin as authorize, fail } from "../middleware/security.js";
import { Order, User, Product, Category, Settings } from "../models/index.js";
import { saveProduct } from "../controllers/catalog.js";
import { changeStatus } from "../services/orders.js";
import { id, str, num, photo } from "../utils/validate.js";
export const admin = Router();
admin.use(auth, authorize);
admin.get("/overview", async (req, res) => {
  const [products, customers, orders, revenue] = await Promise.all([
    Product.countDocuments(),
    User.countDocuments({ role: "customer" }),
    Order.countDocuments(),
    Order.aggregate([
      { $match: { status: "Delivered" } },
      { $group: { _id: null, value: { $sum: "$total" } } },
    ]),
  ]);
  res.json({ products, customers, orders, revenue: revenue[0]?.value || 0 });
});
admin.get("/customers", async (req, res) =>
  res.json(
    await User.find({ role: "customer" })
      .select("name email createdAt")
      .sort({ createdAt: -1 }),
  ),
);
admin.get("/orders", async (req, res) =>
  res.json(
    await Order.find().populate("user", "name email").sort({ createdAt: -1 }),
  ),
);
admin.patch("/orders/:id", async (req, res) =>
  res.json(await changeStatus(req.params.id, req.body.status)),
);
admin.post("/products", saveProduct);
admin.put("/products/:id", saveProduct);
admin.delete("/products/:id", async (req, res) => {
  if (
    await Order.exists({
      "items.product": id(req.params.id),
      status: { $nin: ["Cancelled", "Delivered"] },
    })
  )
    fail(
      409,
      "An active order includes this product. Set its stock to zero instead.",
    );
  await Product.findByIdAndDelete(req.params.id);
  res.sendStatus(204);
});
admin.post("/categories", async (req, res) =>
  res
    .status(201)
    .json(
      await Category.create({
        name: str(req.body.name, "category"),
        image: photo(req.body.image),
      }),
    ),
);
admin.put("/categories/:id", async (req, res) => {
  const category = await Category.findByIdAndUpdate(
    id(req.params.id),
    { name: str(req.body.name, "category"), image: photo(req.body.image) },
    { new: true },
  );
  if (!category) fail(404, "Category not found.");
  res.json(category);
});
admin.delete("/categories/:id", async (req, res) => {
  if (await Product.exists({ category: id(req.params.id) }))
    fail(409, "Move products out of this category first.");
  await Category.findByIdAndDelete(req.params.id);
  res.sendStatus(204);
});
admin.put("/settings", async (req, res) => {
  const b = req.body;
  if (
    !Array.isArray(b.pins) ||
    !b.pins.length ||
    b.pins.some((p) => typeof p !== "string" || !/^\d{6}$/.test(p))
  )
    fail(400, "Enter six-digit serviceable PIN codes.");
  const data = {
    name: str(b.name, "store name"),
    pins: [...new Set(b.pins)],
    minimum: num(b.minimum, "minimum"),
    deliveryFee: num(b.deliveryFee, "delivery charge"),
    freeAbove: num(b.freeAbove, "threshold"),
  };
  for (const key of ["email", "phone", "location", "instagram", "facebook"])
    data[key] = b[key] ? str(b[key], key, 500) : "";
  for (const key of ["instagram", "facebook"])
    if (data[key] && !/^https:\/\//.test(data[key]))
      fail(400, "Social links must use HTTPS.");
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email))
    fail(400, "Invalid contact email.");
  res.json(
    await Settings.findByIdAndUpdate("store", data, {
      upsert: true,
      new: true,
      runValidators: true,
    }),
  );
});
