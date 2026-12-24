import test from "node:test";
import assert from "node:assert/strict";
import { draftFromLink, matchingPayment, paymentEntry } from "../src/utils/payment.js";

const notification = {
  id: "10101010-aaaa-3333-bbbb-000000000000", source: "PhonePe",
  name: "Lunch", income: false, time: Date.parse("2025-02-28T19:00:00Z"), paise: 12345,
};
const decode = changes => draftFromLink("#draft=" + encodeURIComponent(JSON.stringify({
  ...notification, ...changes,
})));

test("draft dates use Indian time, and invalid or malformed links are rejected", () => {
  assert.equal(decode().date, "2025-03-01");
  assert.equal(decode().amount, 123.45);
  assert.equal(decode({source: "Google Pay"}).source, "Google Pay");
  for (const bad of [{source:"Browser"}, {income:"false"}, {paise:0}, {paise:1.1},
    {id:"abc"}, {time: Date.now() + 3600000}]) assert.equal(decode(bad), null);
  assert.equal(draftFromLink("#draft=%"), null);
});

test("approved corrections remain associated with the draft and similar payments get flagged", () => {
  const draft = decode();
  const form = new FormData();
  for (const [key,value] of Object.entries({
    type:"income", category:"Refund", name:"Cafe", date:draft.date, amount:"150",
  })) form.set(key,value);
  const saved = paymentEntry(form,draft);
  assert.equal(saved.paymentApp, "PhonePe");
  assert.equal(saved.amount, 150);
  assert.ok(saved.income);
  assert.equal(matchingPayment([saved],draft),"saved");
  assert.equal(matchingPayment([{...draft}],draft),"possible");
  assert.equal(matchingPayment([{...draft,income:true}],draft),"new");
});
