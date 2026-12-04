import { isObjectIdOrHexString } from "mongoose";
import { fail } from "../middleware/security.js";
export function str(v, label, max = 200) {
  if (typeof v !== "string" || !v.trim() || v.trim().length > max)
    fail(400, "Enter a valid " + label + ".");
  return v.trim();
}
export function num(v, label, max = 1000000) {
  if (!Number.isSafeInteger(v) || v < 0 || v > max)
    fail(400, "Enter a valid " + label + ".");
  return v;
}
export function id(v) {
  if (typeof v !== "string" || !isObjectIdOrHexString(v))
    fail(400, "Invalid record ID.");
  return v;
}
export function address(b) {
  const a = {
    name: str(b.name, "full name"),
    line: str(b.line, "delivery address", 500),
    mobile: str(b.mobile, "mobile number"),
    pin: str(b.pin, "PIN code"),
    landmark: b.landmark ? str(b.landmark, "landmark") : "",
  };
  if (!/^[6-9]\d{9}$/.test(a.mobile) || !/^\d{6}$/.test(a.pin))
    fail(400, "Check your mobile number and six-digit PIN.");
  return a;
}
export function photo(v) {
  const url = str(v, "image URL", 2000);
  if (!/^\/images\/[\w.-]+$/.test(url) && !/^https:\/\/[^\s]+$/i.test(url))
    fail(400, "Use a local store image or HTTPS image URL.");
  return url;
}
export function coordinates(point) {
  if (
    !Number.isFinite(point?.lat) ||
    Math.abs(point.lat) > 90 ||
    !Number.isFinite(point?.lng) ||
    Math.abs(point.lng) > 180
  )
    fail(400, "Choose a valid map position.");
  return { lat: point.lat, lng: point.lng };
}
