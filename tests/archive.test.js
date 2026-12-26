import test from "node:test";
import process from "node:process";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {phoneRows,restoreWeb,seal,unseal,validateWeb} from "../src/utils/archive.js";
import {identify,compare} from "../src/utils/importLedger.js";

const password="sample-password-2026";
const row={date:"2025-02-14",name:"City Cafe",paise:25050,token:"A".repeat(43)+"=",category:"Food & dining"};
const ledger={expenses:[],incomes:[],userProfile:{},balance:0};

test("encrypted web archives survive restore and reject incorrect passwords or altered data",async()=>{
  const bytes=await seal(ledger,password);
  assert.deepEqual(await unseal(bytes,password),ledger);
  await assert.rejects(unseal(bytes,"different-password"));
  bytes[40]^=1;
  await assert.rejects(unseal(bytes,password));
  assert.throws(()=>validateWeb({ ...ledger,expenses:[row] }));
});

test("phone preview skips exclusions, rejects malformed data and blocks re-import",async()=>{
  const items=[row,{...row,token:"B".repeat(43)+"=",excluded:true}];
  const result=phoneRows(items,"INR");
  assert.equal(result.skipped.length,1);
  assert.equal(result.rows[0].amount,250.5);
  assert.equal(result.rows[0].category,"Food & Dining");
  assert.throws(()=>phoneRows(items,"USD"));
  assert.throws(()=>phoneRows([row,row],"INR"));
  assert.throws(()=>phoneRows([{...row,paise:-1}],"INR"));
  const rows=await identify(result.rows);
  assert.equal(compare(rows,{...ledger,expenses:rows})[0].status,"duplicate");
});

test("restore refuses to overwrite an existing ledger or paired browser",()=>{
  const store=new Map();
  globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
  restoreWeb({...ledger,balance:200});
  assert.throws(()=>restoreWeb(ledger));
  store.clear();
  store.set("planner.private.v1",JSON.stringify({data:ledger}));
  assert.throws(()=>restoreWeb(ledger));
});

test("Java archive opens in web importer",{skip:!process.env.PLANNER_SAMPLE},async()=>{
  const bytes=new Uint8Array(await readFile(process.env.PLANNER_SAMPLE));
  const result=phoneRows(await unseal(bytes,password),"INR");
  assert.equal(result.rows[0].amount,250.5);
});
