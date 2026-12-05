import jwt from "jsonwebtoken";

export function session(user) {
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
      googleConnected: Boolean(user.googleSub),
    },
  };
}
