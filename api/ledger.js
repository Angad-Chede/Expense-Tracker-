import { createHash, timingSafeEqual } from "node:crypto";
import { env } from "node:process";
import { get, put, BlobPreconditionFailedError } from "@vercel/blob";

const path = "personal/ledger.json";
export function authorized(header, hash) {
  if (!/^[a-f0-9]{64}$/.test(hash) || !/^Bearer [\w-]{43}$/.test(header)) return false;
  const digest = createHash("sha256").update(header.slice(7)).digest("hex");
  return timingSafeEqual(new TextEncoder().encode(digest), new TextEncoder().encode(hash));
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (!env.PLANNER_KEY_HASH || !env.BLOB_READ_WRITE_TOKEN) return res.status(503).end();
  if (!authorized(req.headers.authorization, env.PLANNER_KEY_HASH)) return res.status(401).end();
  try {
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
