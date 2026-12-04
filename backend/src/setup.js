import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
const file = new URL("../.env", import.meta.url);
if (existsSync(file)) {
  console.log("backend/.env already exists. Existing settings preserved.");
} else {
  const example = readFileSync(
    new URL("../.env.example", import.meta.url),
    "utf8",
  );
  const config = example
    .replace(/^JWT_SECRET=$/m, "JWT_SECRET=" + randomBytes(48).toString("hex"))
    .replace(/^ADMIN_EMAIL=$/m, "ADMIN_EMAIL=admin@ashis-store.example")
    .replace(
      /^ADMIN_PASSWORD=$/m,
      "ADMIN_PASSWORD=" + randomBytes(24).toString("base64url"),
    );
  writeFileSync(file, config, { flag: "wx", mode: 0o600 });
  console.log(
    "Created backend/.env with a private JWT secret and development admin login.",
  );
}
