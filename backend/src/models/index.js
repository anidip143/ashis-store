import mongoose from "mongoose";
const { Schema, model } = mongoose;
const requiredText = { type: String, required: true, trim: true };
const nonnegative = {
  type: Number,
  required: true,
  min: 0,
  validate: Number.isSafeInteger,
};
const ref = (name) => ({
  type: Schema.Types.ObjectId,
  ref: name,
  required: true,
});
export const statuses = [
  "Pending",
  "Confirmed",
  "Packed",
  "Out for Delivery",
  "Delivered",
  "Cancelled",
];
export const User = model(
  "User",
  new Schema(
    {
      name: requiredText,
      email: { ...requiredText, lowercase: true, unique: true },
      passwordHash: {
        type: String,
        select: false,
        required() { return !this.googleSub; },
      },
      googleSub: { type: String, unique: true, sparse: true },
      role: {
        type: String,
        enum: ["customer", "admin", "rider"],
        default: "customer",
      },
      wishlist: [{ type: Schema.Types.ObjectId, ref: "Product" }],
    },
    {
      timestamps: true,
      toJSON: {
        transform(_doc, value) {
          value.googleConnected = Boolean(value.googleSub);
          delete value.googleSub;
          delete value.passwordHash;
          return value;
        },
      },
    },
  ),
);
export const GoogleChallenge = model(
  "GoogleChallenge",
  new Schema({
    _id: String,
    nonce: { type: String, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
  }),
);
export const Category = model(
  "Category",
  new Schema({ name: { ...requiredText, unique: true }, image: String }),
);
export const Product = model(
  "Product",
  new Schema(
    {
      name: requiredText,
      category: ref("Category"),
      description: requiredText,
      unit: requiredText,
      image: requiredText,
      mrp: nonnegative,
      price: nonnegative,
      stock: nonnegative,
    },
    { timestamps: true },
  ),
);
export const addressFields = {
  name: requiredText,
  mobile: { ...requiredText, match: /^[6-9]\d{9}$/ },
  line: requiredText,
  landmark: String,
  pin: { ...requiredText, match: /^\d{6}$/ },
};
export const Address = model(
  "Address",
  new Schema({ user: ref("User"), ...addressFields }),
);
export const Settings = model(
  "Settings",
  new Schema({
    _id: { type: String, default: "store" },
    name: { type: String, default: "Ashis's Store" },
    phone: { type: String, default: "" },
    email: { type: String, default: "" },
    location: { type: String, default: "" },
    instagram: { type: String, default: "" },
    facebook: { type: String, default: "" },
    pins: { type: [String], default: ["700001", "700002", "700003"] },
    deliveryFee: { ...nonnegative, default: 30 },
    freeAbove: { ...nonnegative, default: 499 },
    minimum: { ...nonnegative, default: 99 },
  }),
);
const orderSchema = new Schema(
  {
    user: ref("User"),
    requestId: requiredText,
    status: { type: String, enum: statuses, default: "Pending" },
    items: [
      {
        product: ref("Product"),
        name: String,
        image: String,
        unit: String,
        quantity: Number,
        price: Number,
        mrp: Number,
      },
    ],
    address: new Schema(addressFields, { _id: false }),
    dropoff: new Schema({ lat: Number, lng: Number }, { _id: false }),
    courier: { type: Schema.Types.ObjectId, ref: "User", index: true },
    position: new Schema(
      { lat: Number, lng: Number, at: Date },
      { _id: false },
    ),
    buyerPosition: {
      type: new Schema({ lat: Number, lng: Number, at: Date }, { _id: false }),
      select: false,
    },
    buyerSession: { type: String, select: false },
    subtotal: Number,
    discount: Number,
    delivery: Number,
    total: Number,
    method: { type: String, enum: ["COD", "Online"] },
    paid: { type: Boolean, default: false },
    gatewayOrder: String,
    paymentId: String,
  },
  { timestamps: true },
);
orderSchema.index({ user: 1, requestId: 1 }, { unique: true });
export const Order = model("Order", orderSchema);
export const storeSettings = () =>
  Settings.findByIdAndUpdate(
    "store",
    { $setOnInsert: { _id: "store" } },
    { upsert: true, new: true },
  );
