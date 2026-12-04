import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { User } from "../models/index.js";
export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
export async function auth(req, res, next) {
  let payload;
  try {
    payload = jwt.verify(
      (req.headers.authorization || "").replace(/^Bearer /, ""),
      process.env.JWT_SECRET,
      { algorithms: ["HS256"] },
    );
  } catch {
    fail(401, "Please sign in to continue.");
  }
  req.user = await User.findById(payload.sub);
  if (!req.user) fail(401, "Please sign in again.");
  next();
}
export function admin(req, res, next) {
  if (req.user.role !== "admin") fail(403, "Administrator access required.");
  next();
}
export function errors(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.code === 11000)
    return res.status(409).json({ message: "This record already exists." });
  if (
    err instanceof mongoose.Error.ValidationError ||
    err instanceof mongoose.Error.CastError
  )
    return res
      .status(400)
      .json({ message: "Please check the supplied values." });
  const status = err.status || 500;
  if (status >= 500) console.error(err.message);
  res
    .status(status)
    .json({
      message:
        status >= 500
          ? "The store could not complete this request. Please try again."
          : err.message,
    });
}
