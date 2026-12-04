import { Router } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import { User, Address, Product } from "../models/index.js";
import { auth, fail } from "../middleware/security.js";
import { str, id, address } from "../utils/validate.js";
export const account = Router();
function session(user) {
  return {
    token: jwt.sign({ sub: user.id }, process.env.JWT_SECRET, {
      expiresIn: "7d",
      algorithm: "HS256",
    }),
    user: {
      _id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      wishlist: user.wishlist,
    },
  };
}
account.use(
  "/auth",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 80,
    message: { message: "Too many attempts. Try again later." },
  }),
);
account.post("/auth/register", async (req, res) => {
  const name = str(req.body.name, "name"),
    email = str(req.body.email, "email").toLowerCase(),
    password = req.body.password;
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof password !== "string" ||
    password.length < 8 ||
    Buffer.byteLength(password) > 72
  )
    fail(400, "Enter a valid email and a password of 8–72 bytes.");
  const user = await User.create({
    name,
    email,
    passwordHash: await bcrypt.hash(password, 12),
  });
  res.status(201).json(session(user));
});
account.post("/auth/login", async (req, res) => {
  const user = await User.findOne({
    email: str(req.body.email, "email").toLowerCase(),
  }).select("+passwordHash");
  if (
    !user ||
    typeof req.body.password !== "string" ||
    !(await bcrypt.compare(req.body.password, user.passwordHash))
  )
    fail(401, "Incorrect email or password.");
  res.json(session(user));
});
account.get("/me", auth, (req, res) => res.json(req.user));
account.patch("/me", auth, async (req, res) => {
  req.user.name = str(req.body.name, "name");
  res.json(await req.user.save());
});
account.put("/me/wishlist/:id", auth, async (req, res) => {
  const product = id(req.params.id);
  if (typeof req.body.saved !== "boolean")
    fail(400, "Choose a wishlist state.");
  if (req.body.saved && !(await Product.exists({ _id: product })))
    fail(404, "Product unavailable.");
  res.json(
    await User.findByIdAndUpdate(
      req.user.id,
      req.body.saved
        ? { $addToSet: { wishlist: product } }
        : { $pull: { wishlist: product } },
      { new: true },
    ),
  );
});
account.get("/addresses", auth, async (req, res) =>
  res.json(await Address.find({ user: req.user.id })),
);
account.post("/addresses", auth, async (req, res) =>
  res
    .status(201)
    .json(await Address.create({ user: req.user.id, ...address(req.body) })),
);
account.put("/addresses/:id", auth, async (req, res) => {
  const a = await Address.findOneAndUpdate(
    { _id: id(req.params.id), user: req.user.id },
    address(req.body),
    { new: true, runValidators: true },
  );
  if (!a) fail(404, "Address not found.");
  res.json(a);
});
account.delete("/addresses/:id", auth, async (req, res) => {
  await Address.deleteOne({ _id: id(req.params.id), user: req.user.id });
  res.sendStatus(204);
});
