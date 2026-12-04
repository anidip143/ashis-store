import { Router } from "express";
import bcrypt from "bcrypt";
import { randomUUID } from "node:crypto";
import { Order, User } from "../models/index.js";
import { auth, admin, fail } from "../middleware/security.js";
import { coordinates, id, str } from "../utils/validate.js";

export const deliveries = Router();
deliveries.use(auth, (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
const open = { $nin: ["Delivered", "Cancelled"] };
const fields = "address dropoff courier position status";
function driver(req, res, next) {
  if (!["rider", "admin"].includes(req.user.role))
    fail(403, "Delivery account required.");
  next();
}
deliveries.get("/staff", admin, async (req, res) => {
  res.json(
    await User.find({ role: "rider" }).select("name email").sort({ name: 1 }),
  );
});
deliveries.post("/staff", admin, async (req, res) => {
  const name = str(req.body.name, "staff name"),
    email = str(req.body.email, "email").toLowerCase(),
    password = req.body.password;
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof password !== "string" ||
    password.length < 12 ||
    Buffer.byteLength(password) > 72
  )
    fail(
      400,
      "Enter a valid email and a password of 12 characters or more (maximum 72 bytes).",
    );
  const user = await User.create({
    name,
    email,
    passwordHash: await bcrypt.hash(password, 12),
    role: "rider",
  });
  res.status(201).json({ _id: user.id, name, email });
});
deliveries.get("/mine", driver, async (req, res) => {
  res.json(
    await Order.find({ courier: req.user.id, status: open })
      .select(fields)
      .sort({ createdAt: 1 }),
  );
});
deliveries.put("/:id/assignment", admin, async (req, res) => {
  const courier = id(req.body.courier);
  if (
    courier !== req.user.id &&
    !(await User.exists({ _id: courier, role: "rider" }))
  )
    fail(400, "Choose yourself or a delivery staff member.");
  const result = await Order.updateOne(
    { _id: id(req.params.id), status: open, courier: { $ne: courier } },
    { $set: { courier }, $unset: { position: 1 } },
  );
  if (
    !result.matchedCount &&
    !(await Order.exists({ _id: req.params.id, status: open, courier }))
  )
    fail(409, "Only open orders can be assigned.");
  res.sendStatus(204);
});
deliveries.get("/:id", async (req, res) => {
  const filter = { _id: id(req.params.id) };
  if (req.user.role !== "admin") {
    if (req.user.role === "rider") {
      filter.courier = req.user.id;
      filter.status = open;
    } else filter.user = req.user.id;
  }
  const order = await Order.findOne(filter).select(
    req.user.role === "rider" ? fields : fields + " buyerPosition",
  );
  if (!order) fail(404, "Delivery unavailable.");
  res.json(order);
});
deliveries.post("/:id/start", driver, async (req, res) => {
  const o = await Order.findOneAndUpdate(
    {
      _id: id(req.params.id),
      courier: req.user.id,
      status: { $in: ["Packed", "Out for Delivery"] },
      $or: [{ method: "COD" }, { paid: true }],
    },
    { $set: { status: "Out for Delivery" } },
    { new: true },
  ).select(fields);
  if (!o) fail(409, "This order must be packed and assigned to you.");
  res.json(o);
});
function reading(body) {
  const point = coordinates(body);
  const at = new Date(body.at);
  if (
    !Number.isFinite(at.getTime()) ||
    Math.abs(Date.now() - at.getTime()) > 120000
  )
    fail(400, "Please get a fresh GPS reading.");
  return { ...point, at };
}
function buyerFilter(req) {
  return { _id: id(req.params.id), user: req.user.id, status: "Out for Delivery" };
}
deliveries.post("/:id/buyer-sharing", async (req, res) => {
  const session = randomUUID();
  const result = await Order.updateOne(buyerFilter(req), {
    $set: { buyerSession: session }, $unset: { buyerPosition: 1 },
  });
  if (!result.matchedCount) fail(409, "Your order must be out for delivery to share location.");
  res.json({ session });
});
deliveries.put("/:id/buyer-position", async (req, res) => {
  const point = reading(req.body);
  const filter = { ...buyerFilter(req), buyerSession: str(req.body.session, "sharing session") };
  const result = await Order.updateOne({
    ...filter, $or: [{ "buyerPosition.at": { $lt: point.at } }, { buyerPosition: { $exists: false } }],
  }, { $set: { buyerPosition: point } });
  if (!result.matchedCount && !await Order.exists(filter)) fail(409, "Your location sharing has ended.");
  res.sendStatus(204);
});
deliveries.delete("/:id/buyer-sharing", async (req, res) => {
  await Order.updateOne(buyerFilter(req), { $unset: { buyerSession: 1, buyerPosition: 1 } });
  res.sendStatus(204);
});
deliveries.put("/:id/position", driver, async (req, res) => {
  const point = reading(req.body);
  const { at } = point;
  const filter = {
    _id: id(req.params.id),
    courier: req.user.id,
    status: "Out for Delivery",
  };
  const result = await Order.updateOne(
    {
      ...filter,
      $or: [
        { "position.at": { $lt: at } },
        { "position.at": { $exists: false } },
      ],
    },
    { $set: { position: { ...point, at } } },
  );
  if (!result.matchedCount && !(await Order.exists(filter)))
    fail(409, "Location sharing has ended for this delivery.");
  res.sendStatus(204);
});
deliveries.post("/:id/finish", driver, async (req, res) => {
  const o = await Order.findOneAndUpdate(
    {
      _id: id(req.params.id),
      courier: req.user.id,
      status: "Out for Delivery",
    },
    { $set: { status: "Delivered" }, $unset: { position: 1, buyerPosition: 1, buyerSession: 1 } },
  );
  if (!o) fail(409, "This delivery is no longer active.");
  res.sendStatus(204);
});
