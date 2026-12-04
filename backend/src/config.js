import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

dotenv.config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });
export function checkConfig() {
  if (!process.env.MONGODB_URI) throw Error("Set MONGODB_URI in the environment or backend/.env");
  if ((process.env.JWT_SECRET || "").length < 32)
    throw Error("JWT_SECRET must contain at least 32 characters");
}
export function onlineEnabled() {
  return Boolean(
    process.env.RAZORPAY_KEY_ID?.startsWith("rzp_test_") &&
      process.env.RAZORPAY_KEY_SECRET,
  );
}
