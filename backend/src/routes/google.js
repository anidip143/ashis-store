import { Router } from "express";
import { User } from "../models/index.js";
import { auth, fail } from "../middleware/security.js";
import { startGoogle, verifyGoogle } from "../services/google.js";
import { session } from "../services/session.js";

export const googleAuth = Router();
googleAuth.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
googleAuth.get("/", startGoogle);
googleAuth.post("/", async (req, res) => {
  const identity = await verifyGoogle(req, res);
  let user = await User.findOne({ googleSub: identity.sub });
  if (!user) {
    if (await User.exists({ email: identity.email }))
      fail(409, "This email already has an account. Sign in with your password, then connect Google in Your Profile.");
    try {
      user = await User.create({
        name: identity.name, email: identity.email, googleSub: identity.sub, role: "customer",
      });
    } catch (err) {
      if (err.code !== 11000) throw err;
      user = await User.findOne({ googleSub: identity.sub });
      if (!user) fail(409, "This email already has an account. Please sign in with your password.");
    }
  }
  res.json(session(user));
});
googleAuth.post("/link", auth, async (req, res) => {
  const identity = await verifyGoogle(req, res);
  if (identity.email !== req.user.email)
    fail(400, "Choose the Google account with the same email as your store account.");
  const user = await User.findOneAndUpdate(
    { _id: req.user.id, $or: [{ googleSub: { $exists: false } }, { googleSub: identity.sub }] },
    { $set: { googleSub: identity.sub } }, { new: true, runValidators: true },
  );
  if (!user) fail(409, "A different Google account is already connected.");
  res.json(session(user));
});
