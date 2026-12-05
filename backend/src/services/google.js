import { createHash, randomBytes } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import { GoogleChallenge } from "../models/index.js";
import { fail } from "../middleware/security.js";

export const googleClient = new OAuth2Client();
export const googleClientId = () => (process.env.GOOGLE_CLIENT_ID || "").trim();
const hash = (value) => createHash("sha256").update(value).digest("hex");
function cookieOptions(req) {
  return {
    httpOnly: true,
    secure: req.secure || process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
  };
}
function cookieName(req) {
  return cookieOptions(req).secure ? "__Host-store-google" : "store-google";
}

export async function startGoogle(req, res) {
  res.set("Cache-Control", "no-store");
  const clientId = googleClientId();
  if (!clientId) return res.json({ enabled: false });
  const browserSecret = randomBytes(32).toString("base64url");
  const nonce = randomBytes(32).toString("base64url");
  await GoogleChallenge.create({
    _id: hash(browserSecret),
    nonce,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });
  res.cookie(cookieName(req), browserSecret, {
    ...cookieOptions(req), maxAge: 10 * 60 * 1000,
  });
  res.json({ enabled: true, clientId, nonce });
}

// Bind each credential to this browser and consume its challenge exactly once.
// Google verifies the signature, audience, issuer and expiry through its library.
export async function verifyGoogle(req, res) {
  if (!googleClientId()) fail(400, "Google sign-in is not available yet. Please use email and password.");
  const credential = req.body.credential;
  if (typeof credential !== "string" || !credential || credential.length > 16384)
    fail(400, "A Google sign-in credential is required.");
  const name = cookieName(req);
  const browserSecret = (req.headers.cookie || "").split(";")
    .map(part => part.trim()).find(part => part.startsWith(name + "="))?.slice(name.length + 1);
  res.clearCookie(name, cookieOptions(req));
  if (!browserSecret || !/^[A-Za-z0-9_-]{43}$/.test(browserSecret))
    fail(401, "Google sign-in expired. Please try again.");
  const challenge = await GoogleChallenge.findOneAndDelete({
    _id: hash(browserSecret), expiresAt: { $gt: new Date() },
  });
  if (!challenge) fail(401, "Google sign-in expired. Please try again.");
  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: googleClientId() });
    payload = ticket.getPayload();
  } catch {
    fail(401, "Google could not verify this sign-in. Please try again.");
  }
  if (!payload || payload.nonce !== challenge.nonce ||
      typeof payload.sub !== "string" || !payload.sub || payload.sub.length > 255 ||
      payload.email_verified !== true || typeof payload.email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email) || payload.email.length > 254)
    fail(401, "Google could not verify this account. Please use a verified Google email.");
  return {
    sub: payload.sub,
    email: payload.email.toLowerCase(),
    name: (typeof payload.name === "string" && payload.name.trim()
      ? payload.name.trim() : payload.email.split("@")[0]).slice(0, 100),
  };
}
