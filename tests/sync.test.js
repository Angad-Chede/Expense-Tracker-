import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { authorized, issue, validToken } from "../api/ledger.js";

test("invites expire after two minutes and cannot access records directly", () => {
  const hash = "a".repeat(64);
  const now = Date.now();
  const invite = issue("invite", hash, now);
  assert.ok(validToken(invite, "invite", hash, now + 119999));
  assert.ok(!validToken(invite, "invite", hash, now + 120000));
  assert.ok(!validToken(invite, "invite", "b".repeat(64)));
  assert.ok(!authorized("Bearer " + invite, hash));
  const device = issue("device", hash);
  assert.ok(authorized("Bearer " + device, hash));
  assert.ok(!authorized("Bearer " + device, "b".repeat(64)));
  assert.ok(!validToken(device, "invite", hash));
});
import { connect, disconnect, paired, snapshot, synchronize, write } from "../src/utils/storage.js";
import { readLedger, updateEntry } from "../src/utils/planner.js";

test("the private endpoint requires the correct bearer key", () => {
  const key = "A".repeat(43);
  const hash = createHash("sha256").update(key).digest("hex");
  assert.ok(authorized("Bearer " + key, hash));
  assert.ok(!authorized("Bearer " + "B".repeat(43), hash));
  assert.ok(!authorized(undefined, hash));
  assert.ok(!authorized("Bearer " + key, undefined));
});

function device() {
  const map = new Map();
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
  };
}

test("two devices sync without sending login details, losing offline changes or overwriting local data", async t => {
  const phone = device(), desktop = device();
  globalThis.localStorage = desktop;
  globalThis.window = Object.assign(new EventTarget(), { confirm: () => true });
  let remote = { version: null, data: null };
  const server = t.mock.method(globalThis, "fetch", async (_, options) => {
    if (options.method === "GET") return Response.json(remote);
    const body = JSON.parse(options.body);
    assert.equal(body.version, remote.version);
    assert.doesNotMatch(options.body, /password|users|secret/);
    remote = { version: String(Number(remote.version) + 1), data: body.data };
    return Response.json({ version: remote.version });
  });
  desktop.setItem("users", '[{"password":"secret"}]');
  write({ balance: 100 });
  await connect("secret");
  await synchronize();
  globalThis.localStorage = phone;
  write({ balance: 25 });
  await connect("secret");
  assert.equal(snapshot().balance, 100);
  updateEntry(null, { income: true, name: "Pay", date: "2026-12-23", amount: 35 });
  server.mock.mockImplementationOnce(async () => { throw Error("offline"); });
  await assert.rejects(synchronize, /offline/i);
  assert.ok(paired().dirty);
  await synchronize();
  globalThis.localStorage = desktop;
  await synchronize();
  assert.equal(readLedger(new Date()).balance, 135);
  write({ userProfile: { monthlyBudget: 50 } });
  await synchronize();
  globalThis.localStorage = phone;
  write({ balance: 200 });
  assert.equal(await synchronize(), "Conflict");
  assert.equal(snapshot().balance, 200);
  assert.equal(remote.data.balance, 135);
  await synchronize("remote");
  assert.equal(snapshot().userProfile.monthlyBudget, 50);
  disconnect();
  assert.equal(snapshot().balance, 25);
});
