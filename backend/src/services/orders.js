import mongoose from "mongoose";
import { Order, Product, storeSettings, statuses } from "../models/index.js";
import { fail } from "../middleware/security.js";
import { id, num, address, str, coordinates } from "../utils/validate.js";

export async function quote(body, session = null) {
  if (
    !Array.isArray(body.items) ||
    !body.items.length ||
    body.items.length > 100
  )
    fail(400, "Choose 1–100 products.");
  const quantities = new Map();
  for (const row of body.items) {
    const key = id(row?.product),
      quantity = num(row.quantity, "quantity", 999);
    if (!quantity || quantities.has(key))
      fail(400, "Use a single positive quantity for each product.");
    quantities.set(key, quantity);
  }
  const products = await Product.find({
    _id: { $in: [...quantities.keys()] },
  }).session(session);
  if (products.length !== quantities.size)
    fail(409, "A product is no longer available. Update your cart.");
  const items = products.map((p) => {
    const quantity = quantities.get(p.id);
    if (quantity > p.stock) fail(409, "Insufficient stock for " + p.name + ".");
    return {
      product: p._id,
      name: p.name,
      unit: p.unit,
      image: p.image,
      price: p.price,
      mrp: p.mrp,
      quantity,
    };
  });
  const settings = await storeSettings().session(session);
  if (!settings.pins.includes(str(body.pin, "delivery PIN")))
    fail(422, "We do not deliver to this PIN code yet.");
  const subtotal = items.reduce((s, i) => s + i.mrp * i.quantity, 0);
  const discount = items.reduce(
    (s, i) => s + (i.mrp - i.price) * i.quantity,
    0,
  );
  const amount = subtotal - discount;
  if (amount < settings.minimum)
    fail(422, "The minimum order is ₹" + settings.minimum + ".");
  const delivery = amount >= settings.freeAbove ? 0 : settings.deliveryFee;
  return { items, subtotal, discount, delivery, total: amount + delivery };
}
export async function place(user, body) {
  const requestId = str(body.requestId, "checkout reference", 100);
  const method = body.method || "COD";
  if (!["COD", "Online"].includes(method)) fail(400, "Invalid payment method.");
  const deliveryAddress = address(body.address || {});
  const dropoff = body.dropoff == null ? undefined : coordinates(body.dropoff);
  try {
    return await mongoose.connection.transaction(async (session) => {
      const prior = await Order.findOne({ user, requestId }).session(session);
      if (prior) return prior;
      const totals = await quote(
        { ...body, pin: deliveryAddress.pin },
        session,
      );
      if (
        body.expectedTotal !== undefined &&
        body.expectedTotal !== totals.total
      )
        fail(
          409,
          "Prices or delivery charges changed. Review your updated cart and try again.",
        );
      for (const item of totals.items) {
        const update = await Product.updateOne(
          { _id: item.product, stock: { $gte: item.quantity } },
          { $inc: { stock: -item.quantity } },
          { session },
        );
        if (!update.modifiedCount)
          fail(409, "Stock changed. Refresh your cart.");
      }
      const [order] = await Order.create(
        [
          {
            user,
            requestId,
            method,
            address: deliveryAddress,
            dropoff,
            ...totals,
          },
        ],
        { session },
      );
      return order;
    });
  } catch (err) {
    if (err.code === 11000) {
      const prior = await Order.findOne({ user, requestId });
      if (prior) return prior;
    }
    throw err;
  }
}
export async function changeStatus(orderId, status) {
  if (!statuses.includes(status)) fail(400, "Invalid order status.");
  return mongoose.connection.transaction(async (session) => {
    const o = await Order.findById(id(orderId)).session(session);
    if (!o) fail(404, "Order not found.");
    if (o.status === status) return o;
    if (["Cancelled", "Delivered"].includes(o.status))
      fail(409, "This order is closed.");
    if (
      status !== "Cancelled" &&
      statuses.indexOf(status) !== statuses.indexOf(o.status) + 1
    )
      fail(409, "Select the next order status.");
    if (o.method === "Online" && !o.paid && status !== "Cancelled")
      fail(409, "Payment confirmation is required.");
    if (o.method === "Online" && o.gatewayOrder && status === "Cancelled")
      fail(
        409,
        "Reconcile the test payment with the gateway before cancellation.",
      );
    if (status === "Cancelled") {
      for (const i of o.items)
        await Product.updateOne(
          { _id: i.product },
          { $inc: { stock: i.quantity } },
          { session },
        );
    }
    o.status = status;
    if (["Delivered", "Cancelled"].includes(status)) {
      o.position = undefined;
      await Order.updateOne({ _id: o._id }, { $unset: { buyerPosition: 1, buyerSession: 1 } }, { session });
    }
    return o.save({ session });
  });
}
