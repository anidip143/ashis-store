import { Router } from "express";
import Razorpay from "razorpay";
import { createHmac, timingSafeEqual } from "node:crypto";
import { auth, fail } from "../middleware/security.js";
import { Order } from "../models/index.js";
import { onlineEnabled } from "../config.js";
import { place, quote } from "../services/orders.js";
import { id, str } from "../utils/validate.js";
export const orders = Router();
orders.use(auth);
orders.get("/", async (req, res) =>
  res.json(await Order.find({ user: req.user.id }).sort({ createdAt: -1 })),
);
orders.post("/quote", async (req, res) => res.json(await quote(req.body)));
orders.post("/", async (req, res) => {
  if (req.body.method === "Online" && !onlineEnabled())
    fail(400, "Online payments are unavailable.");
  res.status(201).json(await place(req.user.id, req.body));
});
const gateway = () =>
  new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
orders.post("/:id/payment", async (req, res) => {
  if (!onlineEnabled()) fail(400, "Online payments are unavailable.");
  const order = await Order.findOne({
    _id: id(req.params.id),
    user: req.user.id,
    method: "Online",
    paid: false,
    status: "Pending",
  });
  if (!order) fail(404, "No pending payment for this order.");
  if (!order.gatewayOrder) {
    const remote = await gateway().orders.create({
      amount: order.total * 100,
      currency: "INR",
      receipt: order.id,
    });
    const updated = await Order.findOneAndUpdate(
      { _id: order.id, gatewayOrder: null, status: "Pending" },
      { $set: { gatewayOrder: remote.id } },
      { new: true },
    );
    order.gatewayOrder =
      updated?.gatewayOrder || (await Order.findById(order.id))?.gatewayOrder;
    if (!order.gatewayOrder) fail(409, "Order is closed.");
  }
  res.json({
    key: process.env.RAZORPAY_KEY_ID,
    order_id: order.gatewayOrder,
    amount: order.total * 100,
    currency: "INR",
  });
});
orders.post("/:id/verify", async (req, res) => {
  if (!onlineEnabled()) fail(400, "Online payments are unavailable.");
  const o = await Order.findOne({
    _id: id(req.params.id),
    user: req.user.id,
    method: "Online",
    status: { $ne: "Cancelled" },
  });
  if (!o?.gatewayOrder) fail(404, "Payment order not found.");
  const payment = str(req.body.razorpay_payment_id, "payment ID");
  const expected = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(o.gatewayOrder + "|" + payment)
    .digest("hex");
  const signature = str(req.body.razorpay_signature, "signature");
  if (
    !/^[a-f0-9]{64}$/.test(signature) ||
    !timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
  )
    fail(400, "Payment signature mismatch.");
  const receipt = await gateway().payments.fetch(payment);
  if (
    receipt.status !== "captured" ||
    receipt.order_id !== o.gatewayOrder ||
    Number(receipt.amount) !== o.total * 100 ||
    receipt.currency !== "INR"
  )
    fail(409, "Payment has not been captured.");
  o.paid = true;
  o.paymentId = payment;
  await o.save();
  res.json(o);
});
