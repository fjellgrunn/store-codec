import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  StoreCodec,
  MAX_BYTES,
  label,
  InvalidStorage,
  Conflict,
  Duplicate,
} from "@fjell/store-codec";

const read = (name) =>
  JSON.parse(
    readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url)),
  );
const { vectors, invalid } = read("wire");
const ledger = read("ledger");
const rows = read("ledger-items");
const codec = new StoreCodec(ledger, "lab_A-0");

test("wire format is stable for both included domains, including escaped ids and a deleted record", () => {
  for (const v of vectors) {
    const c = new StoreCodec(read(v.domain), v.scope);
    const p = c.pack(v.item);
    assert.deepEqual(p, {
      space: v.space,
      address: v.space + ":" + v.token,
      token: v.token,
      kind: v.item.key.kt,
      owner: v.owner,
      item: v.item,
      body: v.body,
    });
    assert.deepEqual(c.unpack(v.body, v.item.key), v.item);
    assert.equal(p.address, c.address(v.item.key));
  }
});

test("a parser accepting input does not suffice to load it", () => {
  for (const text of [...invalid, {}, null, "x".repeat(MAX_BYTES + 1)]) {
    assert.throws(() => codec.unpack(text), InvalidStorage);
  }
  assert.throws(
    () => codec.unpack(vectors[2].body, rows[3].key),
    InvalidStorage,
  );
  const other = new StoreCodec(ledger, "lab_a-0");
  assert.throws(() => other.unpack(vectors[2].body), InvalidStorage);
  const reordered = structuredClone(rows[2]);
  reordered.key.loc.reverse();
  assert.throws(() => codec.pack(reordered));
  assert.throws(() => codec.address({ ...rows[2].key, pk: "0" }));
  assert.throws(
    () => codec.pack({ ...rows[2], category: "ø".repeat(MAX_BYTES / 2) }),
    InvalidStorage,
  );
  assert.throws(() => codec.pack({ ...rows[2], extra: "x" }));
  assert.equal(
    codec.pack({ ...rows[2], key: { ...rows[2].key, pk: -0 } }).body,
    vectors[2].body,
  );
});

test("neither the domain nor a mutable input escapes as authoritative state", () => {
  const spec = structuredClone(ledger);
  const c = new StoreCodec(spec, "A");
  spec.items.entry.id = "string";
  const input = structuredClone(rows[2]);
  const packet = c.pack(input);
  input.key.pk = 21;
  packet.item.amountMinor = 0;
  assert.deepEqual(c.unpack(packet.body), rows[2]);
  assert.equal(c.space, "fjell:s1:Ledger:1:A");
});

test("distinct checked labels, group coordinates and bounded pages", () => {
  for (const scope of [
    "",
    "-",
    "a:b",
    "a.b",
    "é",
    " a",
    "a\n",
    "b".repeat(65),
    3,
    null,
  ]) {
    assert.throws(() => new StoreCodec(ledger, scope), InvalidStorage);
  }
  assert.equal(label("x".repeat(64)).length, 64);
  assert.equal(
    codec.group("entry", rows[1].key, 1000, 1000000),
    vectors[1].token,
  );
  assert.equal(codec.group("account", null), "");
  for (const [kind, owner] of [
    ["no", null],
    ["account", rows[0].key],
    ["entry", null],
    ["entry", rows[0].key],
    ["constructor", null],
  ]) {
    assert.throws(() => codec.group(kind, owner));
  }
  for (const [limit, offset] of [
    [0, 0],
    [1001, 0],
    [1, 1_000_001],
    [4, -1],
    [true, 0],
    [2, 1.5],
  ]) {
    assert.throws(
      () => codec.group("account", null, limit, offset),
      InvalidStorage,
    );
  }
});

test("the complete import checks parents and references, a single row checks only shape", () => {
  for (const name of ["ledger", "cup"]) {
    const c = new StoreCodec(read(name), "A");
    const all = read(name + "-items");
    assert.deepEqual(c.snapshot(all), all);
    assert.throws(() => c.snapshot([...all, all[0]]));
  }
  assert.throws(() => codec.snapshot(rows.slice(0, -1)));
  assert.throws(() => codec.snapshot([rows[2]]));
  codec.checkMetric("entry", "amountMinor");
  for (const [k, f] of [
    ["entry", "category"],
    ["entry", "amount"],
    ["entry", "toString"],
    ["other", "x"],
  ]) {
    assert.throws(() => codec.checkMetric(k, f), InvalidStorage);
  }
  const nullable = structuredClone(ledger);
  nullable.items.entry.fields.amountMinor.nullable = true;
  assert.throws(
    () => new StoreCodec(nullable, "s").checkMetric("entry", "amountMinor"),
    InvalidStorage,
  );
  assert.equal(new Conflict().name, "Conflict");
  assert.equal(new Duplicate().name, "Duplicate");
});
