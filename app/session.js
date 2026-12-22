import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
export const ttl = 7 * 24 * 3600;
function sign(payload, env) {
  return createHmac(
    "sha256",
    env.SESSION_SECRET || env.SUPABASE_SERVICE_ROLE_KEY,
  )
    .update(JSON.stringify(["AuraCall-v1", env.APP_PASSWORD, payload]))
    .digest("hex");
}
export function issue(env, now = Date.now()) {
  const payload = now + ttl * 1000 + "." + randomBytes(16).toString("hex");
  return payload + "." + sign(payload, env);
}
export function verify(token, env, now = Date.now()) {
  if (!/^\d{13}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(token || "")) return false;
  const [until, nonce, sig] = token.split(".");
  return (
    +until > now &&
    timingSafeEqual(
      Buffer.from(sig),
      Buffer.from(sign(until + "." + nonce, env)),
    )
  );
}
