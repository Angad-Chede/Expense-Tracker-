import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "node:process";
import { get, put, BlobPreconditionFailedError } from "@vercel/blob";

const path = "personal/ledger.json";
const encode = value => new TextEncoder().encode(value);
const sign = (value, hash) => createHmac("sha256", hash).update(value).digest("base64url");

export function issue(kind, hash, now = Date.now()) {
  const expires = kind === "invite" ? now + 120000 : 0;
  const payload = [kind, expires, randomBytes(24).toString("base64url")].join(".");
  return payload + "." + sign(payload, hash);
}

export function validToken(token, kind, hash, now = Date.now()) {
  if (typeof token !== "string" || !/^(invite|device)\.\d{1,13}\.[\w-]{32}\.[\w-]{43}$/.test(token)) return false;
  const [type, expires, id, signature] = token.split(".");
  if (type !== kind || (type === "invite" && Number(expires) <= now)) return false;
  return timingSafeEqual(encode(signature), encode(sign([type, expires, id].join("."), hash)));
}

export function authorized(header, hash) {
  if (!/^[a-f0-9]{64}$/.test(hash) || !header?.startsWith("Bearer ")) return false;
  if (validToken(header.slice(7), "device", hash)) return true;
  if (!/^Bearer [\w-]{43}$/.test(header)) return false;
  const digest = createHash("sha256").update(header.slice(7)).digest("hex");
  return timingSafeEqual(new TextEncoder().encode(digest), new TextEncoder().encode(hash));
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (!env.PLANNER_KEY_HASH || !env.BLOB_READ_WRITE_TOKEN) return res.status(503).end();
  try {
    if (req.method === "POST" && req.body?.action === "redeem") {
      const { invite } = req.body;
      if (!validToken(invite, "invite", env.PLANNER_KEY_HASH)) return res.status(410).end();
      // A create-only marker allows only one browser to redeem this signed invitation.
      const id = createHash("sha256").update(invite).digest("hex");
      await put("personal/used/" + id, "used", {
        access: "private", addRandomSuffix: false, allowOverwrite: false,
      });
      return res.json({ key: issue("device", env.PLANNER_KEY_HASH) });
    }
    if (!authorized(req.headers.authorization, env.PLANNER_KEY_HASH)) return res.status(401).end();
    if (req.method === "POST" && req.body?.action === "invite") {
      return res.json({ invite: issue("invite", env.PLANNER_KEY_HASH) });
    }
    if (req.method === "GET") {
      const file = await get(path, { access: "private", useCache: false });
      if (!file) return res.json({ version: null, data: null });
      const data = await new Response(file.stream).json();
      return res.json({ version: file.blob.etag, data });
    }
    if (req.method !== "PUT") return res.status(405).end();
    const { version, data } = req.body || {};
    if (!(version === null || (typeof version === "string" && version.length > 0 && version !== "*")) ||
        !data || !Array.isArray(data.expenses) || !Array.isArray(data.incomes) ||
        !Number.isFinite(data.balance) || !data.userProfile ||
        Object.keys(data).some(k => !["expenses","incomes","balance","userProfile"].includes(k)))
      return res.status(400).end();
    const body = JSON.stringify(data);
    if (new TextEncoder().encode(body).length > 2000000) return res.status(413).end();
    const result = await put(path, body, {
      access: "private", contentType: "application/json", addRandomSuffix: false,
      allowOverwrite: version !== null, ...(version ? { ifMatch: version } : {}),
    });
    return res.json({ version: result.etag });
  } catch (error) {
    if (error instanceof BlobPreconditionFailedError || /already exists/i.test(error.message))
      return res.status(409).end();
    return res.status(503).end();
  }
}
